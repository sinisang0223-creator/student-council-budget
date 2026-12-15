# server.py 테스트. 가짜 OpenRouter를 이 컴퓨터 안에 띄워서, 키와 인터넷 없이 실패 상황까지 확인한다
# 실행: python3 test_server.py

import contextlib
import http.client
import io
import json
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

import server

GOOD = {"readable": True, "store": "네모문구", "date": "2026-09-18",
        "items": [{"name": "가위", "amount": 7470}], "total": 7470}
IMAGE = "data:image/png;base64,AAAA"
TEST_KEY = "test-key-not-real"


class FakeOpenRouter(BaseHTTPRequestHandler):
    plan = []      # 부를 때마다 앞에서부터 하나씩 꺼내 쓰는 답: (상태 코드, 글자) 또는 "slow" / "drip"
    calls = []     # 어떤 모델이 불렸는지 기록

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FakeOpenRouter.calls.append(body["model"])
        step = FakeOpenRouter.plan.pop(0)
        if step == "slow":
            time.sleep(1.2)
            return
        if step == "drip":
            self.send_response(200)
            self.end_headers()
            with contextlib.suppress(OSError):
                for _ in range(12):
                    self.wfile.write(b" ")
                    self.wfile.flush()
                    time.sleep(0.1)
            return
        code, text = step
        data = text if code != 200 else json.dumps({"choices": [{"message": {"content": text}}]})
        self.send_response(code)
        self.end_headers()
        self.wfile.write(data.encode("utf-8"))

    def log_message(self, *args):
        pass


def start(handler):
    running = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=running.serve_forever, daemon=True).start()
    return running


class ServerTest(unittest.TestCase):
    def setUp(self):
        fake, app = start(FakeOpenRouter), start(server.Handler)
        self.port = app.server_port
        for running in (fake, app):
            self.addCleanup(running.server_close)
            self.addCleanup(running.shutdown)
        self.log = io.StringIO()
        for patch in (mock.patch.object(server, "API_URL", "http://127.0.0.1:%d/" % fake.server_port),
                      mock.patch.object(server, "read_key", lambda: TEST_KEY),
                      mock.patch.object(server, "TIMEOUT_SECONDS", 0.5),
                      mock.patch.object(server, "RETRY_WAIT_SECONDS", 0),
                      mock.patch.object(server.Handler, "log_message", lambda *a: None),
                      contextlib.redirect_stdout(self.log)):
            patch.__enter__()
            self.addCleanup(patch.__exit__, None, None, None)
        FakeOpenRouter.plan, FakeOpenRouter.calls = [], []

    def request(self, method, path, body=None, **headers):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        self.addCleanup(connection.close)
        send = {"Host": "localhost:%d" % self.port}
        if body is not None:
            send["Content-Type"] = "application/json"
        send.update({name.replace("_", "-"): value for name, value in headers.items()})
        connection.request(method, path, body, send)
        response = connection.getresponse()
        return response.status, response.read().decode("utf-8")

    def read(self, *plan):
        FakeOpenRouter.plan = list(plan)
        code, text = self.request("POST", "/api/receipt", json.dumps({"image": IMAGE}))
        self.assertNotIn(TEST_KEY, text + self.log.getvalue(), "키가 답이나 기록에 나오면 안 된다")
        return code, json.loads(text)

    def test_첫_모델이_읽으면_그대로_돌려준다(self):
        code, answer = self.read((200, json.dumps(GOOD)))
        self.assertEqual((code, answer), (200, {"model": server.MODELS[0], "receipt": GOOD}))

    def test_설명이나_코드_표시로_감싼_답도_읽는다(self):
        code, answer = self.read((200, "결과입니다.\n```json\n" + json.dumps(GOOD) + "\n```"))
        self.assertEqual(answer["receipt"], GOOD)

    def test_흐리다는_답은_다른_모델에_다시_묻지_않는다(self):
        code, answer = self.read((200, '{"readable": false}'))
        self.assertEqual((code, len(FakeOpenRouter.calls)), (200, 1))

    def test_느린_모델은_끊고_다음_모델로_간다(self):
        for slow in ("slow", "drip"):
            code, answer = self.read(slow, (200, json.dumps(GOOD)))
            self.assertEqual((code, answer["model"]), (200, server.MODELS[1]))

    def test_오류와_이상한_답은_다음_모델로_간다(self):
        for bad in ((429, "busy"), (500, ""), (200, "모르겠어요"), (200, "[1]"), (200, '{"store": "가게"}')):
            code, answer = self.read(bad, (200, json.dumps(GOOD)))
            self.assertEqual((code, answer["model"]), (200, server.MODELS[1]), bad)

    def test_모두_실패하면_첫_모델을_한_번_더_부르고_멈춘다(self):
        code, answer = self.read(*[(500, "")] * 4)
        self.assertEqual(code, 502)
        self.assertEqual(FakeOpenRouter.calls, server.MODELS + server.MODELS[:1])

    def test_키가_틀리거나_하루_횟수를_다_쓰면_바로_멈춘다(self):
        for stop in ((401, "bad key"), (429, "Rate limit exceeded: free-models-per-day")):
            FakeOpenRouter.calls = []
            code, answer = self.read(stop)
            self.assertEqual((code, answer["stop"], len(FakeOpenRouter.calls)), (503, True, 1))

    def choose(self, *plan, **body):
        FakeOpenRouter.plan = list(plan)
        sent = {"receipt": GOOD, "events": [{"name": "체육대회", "items": ["상품"], "spent_dates": []}]}
        sent.update(body)
        code, text = self.request("POST", "/api/choose", json.dumps(sent))
        return code, json.loads(text)

    def test_행사_고르기는_AI의_답을_그대로_돌려준다(self):
        choice = {"event": "체육대회", "item": "상품", "sure": True, "reason": "공"}
        self.assertEqual(self.choose((200, json.dumps(choice))),
                         (200, {"model": server.MODELS[0], "choice": choice}))

    def test_고른_행사가_없다는_답도_다시_묻지_않는다(self):
        code, answer = self.choose((200, '{"event": null, "item": null, "sure": false}'))
        self.assertEqual((code, len(FakeOpenRouter.calls)), (200, 1))

    def test_행사_칸이_없는_답은_다음_모델로_간다(self):
        code, answer = self.choose((200, '{"sure": true}'), (200, '{"event": "체육대회"}'))
        self.assertEqual((code, answer["model"]), (200, server.MODELS[1]))

    def test_행사_목록이_없거나_너무_길면_막는다(self):
        for bad in ({"events": []}, {"events": "체육대회"}, {"receipt": None}, {"events": ["가" * 60000]}):
            self.assertEqual(self.choose(**bad)[0], 400)
        self.assertEqual(FakeOpenRouter.calls, [])

    def test_무료_모델만_쓴다(self):
        self.assertTrue(all(model.endswith(":free") for model in server.MODELS))

    def test_화면_파일은_보이고_키_파일은_보이지_않는다(self):
        self.assertEqual(self.request("GET", "/")[0], 200)
        for path in ("/.env", "/server.py", "/receipts/../.env", "/%2eenv", "//.env", "/.git/config"):
            self.assertEqual(self.request("GET", path)[0], 404, path)

    def test_다른_웹사이트가_보낸_요청은_막는다(self):
        body = json.dumps({"image": IMAGE})
        for headers in ({"Origin": "https://example.com"}, {"Origin": "null"}, {"Host": "example.com"},
                        {"Content_Type": "text/plain"}):
            self.assertEqual(self.request("POST", "/api/receipt", body, **headers)[0], 403, headers)
        self.assertEqual(FakeOpenRouter.calls, [])

    def test_사진이_아니거나_너무_크면_막는다(self):
        for body in ("abc", "[]", "{}", '{"image": 1}', '{"image": "https://example.com/a.png"}'):
            self.assertEqual(self.request("POST", "/api/receipt", body)[0], 400, body)
        self.assertEqual(self.request("POST", "/api/receipt", "{}", Content_Length="99999999")[0], 413)


if __name__ == "__main__":
    unittest.main()
