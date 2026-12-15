// 영수증 사진을 읽는 순서
// 사진 줄이기 → 이 컴퓨터의 server.py에 보내기 → 돌아온 답을 checkReceipt(budget.js)로 검사하기
// 그다음 어느 행사의 지출인지 AI에게 묻는다(chooseEvent). 최종 판단은 decideReceipt(budget.js)와 사람이 한다
// 대시보드(app.js)와 정확도 시험(receipt-test.html)이 같이 쓴다. API 키는 여기에 없고 server.py만 안다

// 긴 쪽이 이 크기보다 크면 줄인다. 글자는 읽을 수 있으면서 빨리 보낼 수 있는 크기다
const RECEIPT_MAX_PIXELS = 1600;

// 사진 파일을 JPEG 글자(data URL)로 바꾼다. 새로 그리므로 사진에 숨은 위치 정보도 함께 없어진다
async function shrinkImage(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, RECEIPT_MAX_PIXELS / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

// server.py에 물어보고 답을 돌려준다. 실패하면 { error: 이유, stop: 더 해도 소용없으면 true }
async function askServer(path, body) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return await response.json();
  } catch (e) {
    return { error: "server.py가 켜져 있는지 확인해 주세요.", stop: true };
  }
}

// 영수증 하나를 읽는다
// 결과는 { receipt, warning, error, model, stop } 모양이다. 읽지 못하면 receipt가 null이고 error에 이유가 있다
// stop이 true면 키나 하루 횟수 문제라, 다른 영수증을 이어서 보내도 소용이 없다
async function readReceipt(file) {
  function fail(error, stop) {
    return { receipt: null, warning: null, error: error, model: null, stop: stop === true };
  }

  let image;
  try {
    image = await shrinkImage(file);
  } catch (e) {
    return fail("읽기 실패: 열 수 없는 사진입니다. JPG나 PNG 파일을 골라 주세요.");
  }

  const answer = await askServer("/api/receipt", { image: image });
  if (answer.error) {
    return fail("읽기 실패: " + answer.error, answer.stop);
  }

  const result = checkReceipt(answer.receipt);
  return {
    receipt: result.receipt, warning: result.warning, error: result.error,
    model: answer.model, stop: false
  };
}

// 읽은 영수증이 어느 행사의 지출인지 AI에게 묻는다
// 결과는 { choice: { event, item, sure, reason }, model, error, stop } 모양이다. AI가 답하지 못하면 choice가 null이다
// 행사 이름, 세부 항목 이름, 돈을 쓴 날짜만 보낸다. 예산과 남은 돈은 보내지 않는다
async function chooseEvent(events, receipt) {
  const list = events.map(function (event) {
    return {
      name: event.name,
      items: event.items.map(function (item) { return item.name; }),
      // 영수증 날짜가 있으면 그 날짜, 없으면 입력한 날짜("2026-03-02 10:20"의 앞 10글자)
      spent_dates: event.expenses.map(function (expense) {
        return expense.date || expense.addedAt.slice(0, 10);
      }).filter(function (date) { return date !== ""; })
    };
  });
  const answer = await askServer("/api/choose", { receipt: receipt, events: list });
  if (answer.error) {
    return { choice: null, model: null, error: answer.error, stop: answer.stop === true };
  }
  return { choice: answer.choice, model: answer.model, error: null, stop: false };
}
