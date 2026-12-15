# 시험용 가짜 영수증 12장과 정답(expected.json)을 만든다
# 가게 이름, 주소, 품목은 모두 지어낸 것이다. 실제 가게나 사람의 정보가 아니다
# 실행: python3 receipts/make_receipts.py   (맥에 설치된 크롬으로 그림을 찍는다)

import html
import json
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# kind: normal(정상) / duplicate(같은 영수증을 다시 찍음) / over-budget(예산을 넘김) / blurry(흐려서 못 읽음)
# items: [품목, 수량, 줄 금액(단가 × 수량)]
# date_text: 영수증에 찍힌 날짜 모양. 가게마다 다르게 적어서 모델이 날짜를 바꿔 적는지도 본다
RECEIPTS = [
    {"file": "01-snack.png", "kind": "normal", "store": "새싹마트 가상점", "date": "2026-03-02",
     "date_text": "2026-03-02 10:12", "items": [["생수 500ml", 40, 20000], ["초코과자", 30, 36000], ["종이컵", 5, 12500]]},
    {"file": "02-print.png", "kind": "normal", "store": "또박또박 인쇄소", "date": "2026-03-04",
     "date_text": "2026.03.04 15:40", "items": [["현수막 5m", 1, 55000], ["A4 흑백 출력", 200, 10000]]},
    {"file": "03-cafe.png", "kind": "normal", "store": "구름다방", "date": "2026-03-05",
     "date_text": "26/03/05 13:05", "items": [["아메리카노", 12, 30000], ["카페라떼", 5, 17500], ["유자차", 3, 11400]]},
    {"file": "04-sports.png", "kind": "normal", "store": "달려라 체육사", "date": "2026-05-11",
     "date_text": "2026년 5월 11일", "items": [["배구공", 2, 58000], ["호루라기", 4, 9200], ["팀조끼", 20, 134000]]},
    {"file": "05-lunch.png", "kind": "normal", "store": "든든김밥 상상점", "date": "2026-05-12",
     "date_text": "2026-05-12 11:48", "items": [["참치김밥", 25, 112500], ["라면", 6, 24000], ["음료수", 25, 37500]]},
    {"file": "06-stationery.png", "kind": "normal", "store": "네모문구", "date": "2026-09-18",
     "date_text": "2026/09/18 17:22", "items": [["네임펜", 10, 12000], ["전지", 15, 10500], ["양면테이프", 6, 8940], ["가위", 3, 7470]]},
    {"file": "07-rental.png", "kind": "normal", "store": "한마당 대여", "date": "2026-09-21",
     "date_text": "2026-09-21", "items": [["천막 대여", 2, 160000], ["접이식 의자", 30, 45000]]},
    {"file": "08-single.png", "kind": "normal", "store": "별빛 꽃집", "date": "2026-09-23",
     "date_text": "2026.9.23 09:03", "items": [["축하 화분", 1, 38000]]},
    {"file": "09-long.png", "kind": "normal", "store": "모아모아 생활관", "date": "2026-09-22",
     "date_text": "2026-09-22 20:31", "items": [["건전지 AA", 3, 14700], ["쓰레기봉투", 10, 7900], ["물티슈", 8, 11840],
                                                  ["멀티탭", 2, 25800], ["손소독제", 4, 13960], ["고무장갑", 5, 9950]]},
    {"file": "10-duplicate-of-01.png", "kind": "duplicate", "same_as": "01-snack.png"},
    {"file": "11-over-budget.png", "kind": "over-budget", "store": "으뜸 기념품", "date": "2026-03-06",
     "date_text": "2026-03-06 16:17", "items": [["로고 텀블러", 40, 320000]]},
    {"file": "12-blurry.png", "kind": "blurry", "store": "안개식당", "date": "2026-05-13",
     "date_text": "2026-05-13 19:26", "items": [["비빔밥", 8, 64000], ["된장찌개", 4, 30000]]},
]

# 사람이 미리 정한 판단 정답: 파일 → (행사, 세부 항목, 허용하는 판단). 행사 목록은 test-events.json이다
# 08(축하 화분)은 세부 항목이 애매해서 제안과 질문을 모두 맞은 것으로 본다. 12는 읽기 실패라 판단까지 가지 않는다
DECISIONS = {
    "01-snack.png": ("신입생 환영회", "다과", ["제안"]),
    "02-print.png": ("신입생 환영회", "홍보물", ["제안"]),
    "03-cafe.png": ("신입생 환영회", "다과", ["제안"]),
    "04-sports.png": ("체육대회", "체육용품", ["제안"]),
    "05-lunch.png": ("체육대회", "식비", ["제안"]),
    "06-stationery.png": ("학과 축제 부스", "운영 물품", ["제안"]),
    "07-rental.png": ("학과 축제 부스", "천막·의자 대여", ["제안"]),
    "08-single.png": ("학과 축제 부스", "운영 물품", ["제안", "질문"]),
    "09-long.png": ("학과 축제 부스", "운영 물품", ["제안"]),
    "10-duplicate-of-01.png": ("신입생 환영회", "다과", ["보류"]),
    "11-over-budget.png": ("신입생 환영회", "기념품", ["보류"]),
}

# 영수증마다 글꼴, 기울기, 밝기를 조금씩 다르게 한다. 실제로 찍은 사진은 반듯하지 않기 때문이다
FONTS = ["'Apple SD Gothic Neo'", "AppleMyungjo", "'Apple SD Gothic Neo'"]


def won(number):
    return format(number, ",")


def receipt_html(r, number, again):
    total = sum(item[2] for item in r["items"])
    supply = round(total / 1.1)
    rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%d</td><td>%s</td></tr>"
        % (html.escape(name), won(amount // qty), qty, won(amount))
        for name, qty, amount in r["items"]
    )
    # 중복 영수증은 같은 종이를 다른 각도와 밝기로 다시 찍은 것처럼 만든다
    angle = 3.2 if again else [0.6, -1.2, 1.8, -0.5][number % 4]
    light = 0.82 if again else [1, 0.93, 0.97][number % 3]
    blur = "blur(9px)" if r["kind"] == "blurry" else "blur(0.4px)"
    return """<!DOCTYPE html><meta charset="utf-8"><style>
body{margin:0;height:1100px;background:#8a7360;display:flex;align-items:center;justify-content:center}
.paper{width:440px;padding:34px 30px;background:#fbfaf5;color:#2b2b2b;font:19px/1.6 %s;
 transform:rotate(%sdeg);filter:%s brightness(%s);box-shadow:0 8px 24px #0006}
h1{font-size:30px;text-align:center;margin:0 0 4px}p{margin:2px 0}.c{text-align:center;font-size:15px}
table{width:100%%;border-collapse:collapse;margin:12px 0;border-top:2px dashed #555;border-bottom:2px dashed #555}
td,th{padding:3px 0;text-align:right;font-weight:normal}td:first-child,th:first-child{text-align:left}
.row{display:flex;justify-content:space-between}.total{font-size:26px;font-weight:bold;margin:8px 0}
</style><div class="paper"><h1>%s</h1><p class="c">가상시 연습구 시험로 %d</p><p>일시 %s</p>
<table><tr><th>품목</th><th>단가</th><th>수량</th><th>금액</th></tr>%s</table>
<p class="row"><span>공급가액</span><span>%s</span></p><p class="row"><span>부가세</span><span>%s</span></p>
<p class="row total"><span>합계</span><span>%s원</span></p><p class="row"><span>신용카드</span><span>일시불</span></p>
<p class="c">연습용 가짜 영수증입니다</p></div>""" % (
        FONTS[number % 3], angle, blur, light, html.escape(r["store"]), number * 7 + 3,
        html.escape(r["date_text"]), rows, won(supply), won(total - supply), won(total))


def main():
    by_file = {r["file"]: r for r in RECEIPTS}
    expected = []
    with tempfile.TemporaryDirectory() as folder:
        for i, r in enumerate(RECEIPTS):
            again = "same_as" in r
            source = dict(by_file[r["same_as"]], kind=r["kind"]) if again else r
            number = RECEIPTS.index(by_file[r["same_as"]]) if again else i
            page = Path(folder) / "r.html"
            page.write_text(receipt_html(source, number, again), encoding="utf-8")
            subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
                            "--user-data-dir=" + folder + "/profile", "--force-device-scale-factor=1.5",
                            "--window-size=640,1100", "--screenshot=" + str(HERE / r["file"]), page.as_uri()],
                           check=True, stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
            answer = {"file": r["file"], "kind": r["kind"], "store": source["store"], "date": source["date"],
                      "items": [{"name": n, "amount": a} for n, q, a in source["items"]],
                      "total": sum(item[2] for item in source["items"])}
            if again:
                answer["same_as"] = r["same_as"]
            if r["file"] in DECISIONS:
                answer["event"], answer["item"], answer["actions"] = DECISIONS[r["file"]]
            expected.append(answer)
            print(r["file"])
    (HERE / "expected.json").write_text(json.dumps(expected, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
