// 예산 계산과 입력 규칙
// 사용률·남은 금액·상태 계산, 금액 검사, 지출 기록과 세부 항목 예산, 영수증을 읽은 답 검사와 판단(제안·질문·보류), 저장된 목록과 지난 예산안 검사, CSV 만들기, CSV 파일 이름 검사를 맡는다.
// 화면(HTML)과 분리해 두어서, 계산이 맞는지 test.html로 따로 확인할 수 있다.
// 잘못된 입력이 들어오면 계산하지 않고 null을 돌려준다.

// 금액 규칙
// - 예산, 새로 입력하는 지출: 1원 이상의 정수
// - 행사의 총 지출: 0원 이상의 정수 (새 행사는 아직 지출이 없으므로)

// 입력값이 올바른 금액인지 검사한다.
// 결과는 { amount: 금액, error: 잘못된 이유 } 모양이다.
// 올바르면 error가 null, 잘못되면 amount가 null이다.
// minimum은 허용하는 가장 작은 금액이다. 적지 않으면 1원.
// 예: "800,000원" → { amount: 800000, error: null }
//     "0"        → { amount: null, error: "1원 이상 입력해 주세요." }
function checkAmount(value, minimum) {
  if (minimum === undefined) {
    minimum = 1;
  }

  let number;
  if (typeof value === "number") {
    number = value;
  } else if (typeof value === "string") {
    // 쉼표, 공백, 끝의 "원"을 지운다
    const cleaned = value.replace(/,/g, "").replace(/\s/g, "").replace(/원$/, "");
    if (cleaned === "") {
      return { amount: null, error: "금액을 입력해 주세요." };
    }
    // 숫자(앞에 - 와 중간에 . 하나까지)만 허용한다. "1e3", "0x10" 같은 것도 막는다
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return { amount: null, error: "숫자만 입력해 주세요." };
    }
    number = Number(cleaned);
  } else if (value === null || value === undefined) {
    return { amount: null, error: "금액을 입력해 주세요." };
  } else {
    return { amount: null, error: "숫자만 입력해 주세요." };
  }

  if (!Number.isFinite(number)) {
    return { amount: null, error: "숫자만 입력해 주세요." };
  }
  if (!Number.isInteger(number)) {
    return { amount: null, error: "원 단위 정수로 입력해 주세요." };
  }
  if (number < minimum) {
    return { amount: null, error: minimum + "원 이상 입력해 주세요." };
  }
  return { amount: number, error: null };
}

// 입력값을 금액으로 바꾼다. 잘못된 값이면 null. 규칙은 checkAmount와 같다.
// 예: 800000 → 800000, "800,000" → 800000, "800,000원" → 800000
function parseAmount(value, minimum) {
  return checkAmount(value, minimum).amount;
}

// 사용률(%). 반올림하지 않은 값을 돌려준다. 화면에 보여줄 때는 formatRate를 쓴다.
function calcUsageRate(budget, spent) {
  const b = parseAmount(budget);
  const s = parseAmount(spent, 0);
  if (b === null || s === null) {
    return null;
  }
  return (s / b) * 100;
}

// 남은 금액. 초과했으면 음수가 된다.
function calcRemaining(budget, spent) {
  const b = parseAmount(budget);
  const s = parseAmount(spent, 0);
  if (b === null || s === null) {
    return null;
  }
  return b - s;
}

// 사용률 막대의 길이(%). 0~100 사이로 자른다. 초과해도 막대가 칸 밖으로 넘치지 않게 100에서 멈춘다.
// 반올림하지 않은 값을 돌려준다. 예: 예산 500,000원에 지출 560,000원(112%) → 100
function calcBarWidth(budget, spent) {
  const rate = calcUsageRate(budget, spent);
  if (rate === null) {
    return null;
  }
  return Math.min(rate, 100);
}

// 쓴 돈이 예산보다 많으면 true. 정확히 100%는 초과가 아니다.
function isOverBudget(budget, spent) {
  const b = parseAmount(budget);
  const s = parseAmount(spent, 0);
  if (b === null || s === null) {
    return null;
  }
  return s > b;
}

// 상태 판단. 반올림한 사용률이 아니라 지출과 예산을 직접 비교한다.
// 지출 < 예산이면 "정상", 지출 = 예산이면 "주의", 지출 > 예산이면 "초과"
// 예: 예산 1,000,000원에 지출 999,600원(99.96%)은 "정상"
function getStatus(budget, spent) {
  const b = parseAmount(budget);
  const s = parseAmount(spent, 0);
  if (b === null || s === null) {
    return null;
  }
  if (s < b) {
    return "정상";
  }
  if (s === b) {
    return "주의";
  }
  return "초과";
}

// 지금까지의 지출에 새로 입력한 지출을 더한다 (누적).
// 결과는 { spent: 더한 뒤 총 지출, error: 잘못된 이유 } 모양이다.
// 새로 입력하는 지출은 1원 이상이어야 한다. 잘못되면 spent는 null.
// 예: addSpending(700000, "100,000") → { spent: 800000, error: null }
function addSpending(currentSpent, input) {
  const current = parseAmount(currentSpent, 0);
  if (current === null) {
    return { spent: null, error: "지금까지의 지출 금액이 올바르지 않습니다." };
  }
  const result = checkAmount(input);
  if (result.error !== null) {
    return { spent: null, error: result.error };
  }
  return { spent: current + result.amount, error: null };
}

// 지출 기록 목록의 금액을 모두 더한다. 기록이 없으면 0. 잘못된 금액이 하나라도 있으면 null
// 예: [{ amount: 30000, addedAt: "2026-03-02 10:00" }, { amount: 5000, addedAt: "" }] → 35000
function sumExpenses(expenses) {
  let total = 0;
  for (const expense of expenses) {
    const amount = parseAmount(expense.amount);
    if (amount === null) {
      return null;
    }
    total += amount;
  }
  return total;
}

// 지출 기록 하나를 복사한다. 아는 값만 옮겨 담고 나머지는 버린다
// store(가게), date(영수증 날짜), item(세부 항목)은 영수증에서 온 지출에만 있다. 없거나 비었으면 넣지 않는다
function copyExpense(expense) {
  const copied = { amount: expense.amount, addedAt: expense.addedAt };
  for (const key of ["store", "date", "item"]) {
    if (typeof expense[key] === "string" && expense[key] !== "") {
      copied[key] = expense[key];
    }
  }
  return copied;
}

// 지출 기록 목록 맨 뒤에 새 지출을 넣은 새 목록을 돌려준다. 원래 목록은 바꾸지 않는다
// 결과는 { expenses: 새 목록, spent: 새 총 지출, error: 잘못된 이유 } 모양이다. 금액 검사는 addSpending과 같다
// 예: addExpense([], "30,000", "2026-03-02 10:00")
//   → { expenses: [{ amount: 30000, addedAt: "2026-03-02 10:00" }], spent: 30000, error: null }
// 영수증에서 온 지출이면 details에 { store: 가게, date: 영수증 날짜, item: 세부 항목 이름 }을 함께 넣는다
function addExpense(expenses, input, addedAt, details) {
  const result = addSpending(sumExpenses(expenses), input);
  if (result.error !== null) {
    return { expenses: null, spent: null, error: result.error };
  }
  const added = copyExpense(Object.assign({}, details, { amount: checkAmount(input).amount, addedAt: addedAt }));
  return { expenses: expenses.concat([added]), spent: result.spent, error: null };
}

// 목록에서 index번째(0부터) 하나만 뺀 새 목록을 돌려준다. 원래 목록은 바꾸지 않는다
// 그 자리에 아무것도 없으면 똑같은 내용의 목록을 돌려준다. 지출 되돌리기와 세부 항목 삭제가 같이 쓴다
// 예: removeAt(["가", "나", "다"], 1) → ["가", "다"]
function removeAt(list, index) {
  return list.filter(function (item, i) {
    return i !== index;
  });
}

// 세부 항목 예산의 합계를 행사 예산과 비교한다. 잘못된 금액이 있으면 null
// 결과는 { total: 세부 합계, difference: 행사 예산 - 세부 합계, isMismatch: 다르면 true } 모양이다
// 세부 항목을 하나도 쓰지 않는 행사는 경고할 것이 없으므로 isMismatch가 false다
// 예: 예산 800,000원에 세부 항목 500,000원 + 200,000원 → { total: 700000, difference: 100000, isMismatch: true }
function compareItems(budget, items) {
  const b = parseAmount(budget);
  if (b === null) {
    return null;
  }
  let total = 0;
  for (const item of items) {
    const amount = parseAmount(item.budget);
    if (amount === null) {
      return null;
    }
    total += amount;
  }
  return { total: total, difference: b - total, isMismatch: items.length > 0 && total !== b };
}

// 행사 목록에 같은 이름의 행사가 이미 있으면 true. 앞뒤 공백은 무시하고 비교한다.
// 한 행사 안의 세부 항목 이름이 겹치는지 볼 때도 쓴다.
// 예: "  체육대회 "는 "체육대회"와 같은 이름으로 본다. "체육 대회"(가운데 공백)는 다른 이름이다.
function hasEventName(events, name) {
  const target = String(name).trim();
  for (const event of events) {
    if (String(event.name).trim() === target) {
      return true;
    }
  }
  return false;
}

// 저장된 세부 항목 목록을 검사한다. 없으면(예전 저장 내용) 빈 목록, 규칙에 맞지 않으면 null
// 규칙: 이름은 비어 있지 않고 한 행사 안에서 겹치지 않음, 예산은 1원 이상
function readItems(list) {
  if (list === undefined) {
    return [];
  }
  if (!Array.isArray(list)) {
    return null;
  }
  const items = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) {
      return null;
    }
    if (typeof item.name !== "string" || item.name.trim() === "" || hasEventName(items, item.name)) {
      return null;
    }
    const budget = parseAmount(item.budget);
    if (budget === null) {
      return null;
    }
    items.push({ name: item.name.trim(), budget: budget });
  }
  return items;
}

// 저장된 지출 기록을 검사한다. 규칙에 맞지 않으면 null
// 예전에는 총 지출(spent)만 저장하고 하나하나의 기록이 없었다. 그때 내용이면 총 지출을 기록 한 줄로 바꾼다
// 언제 쓴 돈인지 알 수 없으므로 addedAt(입력 시각)은 빈 글자로 둔다
// 예: readExpenses(undefined, 667200) → [{ amount: 667200, addedAt: "" }]
//     readExpenses(undefined, 0)      → []
function readExpenses(list, spent) {
  if (list === undefined) {
    return spent === 0 ? [] : [{ amount: spent, addedAt: "" }];
  }
  if (!Array.isArray(list)) {
    return null;
  }
  const expenses = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) {
      return null;
    }
    const amount = parseAmount(item.amount);
    if (amount === null) {
      return null;
    }
    expenses.push(copyExpense(Object.assign({}, item, {
      amount: amount,
      addedAt: typeof item.addedAt === "string" ? item.addedAt : ""
    })));
  }
  return expenses;
}

// 브라우저에 저장해 둔 글자(JSON)를 행사 목록으로 되돌린다.
// 저장된 것이 없거나, 하나라도 규칙에 맞지 않으면 null (화면에서는 예시 행사로 시작한다)
// 규칙: 행사명은 비어 있지 않고 겹치지 않음, 예산은 1원 이상, 지출은 0원 이상의 정수
//       세부 항목과 지출 기록은 readItems, readExpenses의 규칙을 따른다
// 세부 항목(items)과 지출 기록(expenses)이 없는 예전 저장 내용도 읽어서 새 모양으로 바꾼다
// 예: '[{"name":"체육대회","budget":1200000,"spent":5000}]'
//   → [{ name: "체육대회", budget: 1200000, spent: 5000, items: [], expenses: [{ amount: 5000, addedAt: "" }] }]
//     '[{"name":"","budget":1000,"spent":0}]'           → null
function parseSavedEvents(text) {
  if (typeof text !== "string") {
    return null;
  }
  let list;
  try {
    list = JSON.parse(text);
  } catch (e) {
    // JSON 모양이 깨진 글자
    return null;
  }
  if (!Array.isArray(list)) {
    return null;
  }

  const events = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) {
      return null;
    }
    if (typeof item.name !== "string" || item.name.trim() === "") {
      return null;
    }
    if (hasEventName(events, item.name)) {
      return null;
    }
    const budget = parseAmount(item.budget);
    const spent = parseAmount(item.spent, 0);
    if (budget === null || spent === null) {
      return null;
    }
    const items = readItems(item.items);
    const expenses = readExpenses(item.expenses, spent);
    if (items === null || expenses === null) {
      return null;
    }
    // 필요한 것만 옮겨 담는다. 다른 값이 섞여 있어도 버린다
    // 총 지출은 저장된 숫자 대신 기록을 다시 더해서, 둘이 어긋나지 않게 한다
    events.push({
      name: item.name.trim(),
      budget: budget,
      spent: sumExpenses(expenses),
      items: items,
      expenses: expenses
    });
  }
  return events;
}

// "2026-03-02" 모양이고 실제로 있는 날짜면 true. 예: "2026-02-30" → false, "2026.03.02" → false
function isRealDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  // 2월 30일처럼 없는 날짜를 넣으면 다른 날짜로 넘어가거나 잘못된 날짜가 되므로, 다시 글자로 바꿔 비교한다
  const date = new Date(text + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// 모델이 영수증을 읽은 답을 검사한다. 모델의 답은 틀릴 수 있으므로 그대로 믿지 않는다
// 결과는 { receipt: 읽은 내용, warning: 확인할 점, error: 읽기 실패 이유 } 모양이다
// - 가게 이름, 날짜, 품목, 합계 중 하나라도 없거나 규칙에 맞지 않으면 receipt는 null이고 error에 이유가 있다
// - 품목을 더한 값이 합계와 다르면 내용은 돌려주되 warning을 붙인다 (할인 때문일 수도, 잘못 읽은 것일 수도 있다)
// 예: { readable: true, store: "네모문구", date: "2026-09-18", items: [{ name: "가위", amount: 7470 }], total: 7470 }
function checkReceipt(raw) {
  function fail(reason) {
    return { receipt: null, warning: null, error: "읽기 실패: " + reason };
  }
  if (typeof raw !== "object" || raw === null || raw.readable === false) {
    return fail("글자를 알아볼 수 없습니다. 더 선명한 사진으로 다시 해 주세요.");
  }
  if (typeof raw.store !== "string" || raw.store.trim() === "") {
    return fail("가게 이름을 읽지 못했습니다.");
  }
  if (!isRealDate(raw.date)) {
    return fail("날짜를 읽지 못했습니다.");
  }
  const total = parseAmount(raw.total);
  if (total === null) {
    return fail("합계를 읽지 못했습니다.");
  }
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    return fail("품목을 읽지 못했습니다.");
  }
  const items = [];
  let sum = 0;
  for (const item of raw.items) {
    const amount = item === null || typeof item !== "object" ? null : parseAmount(item.amount);
    if (amount === null || typeof item.name !== "string" || item.name.trim() === "") {
      return fail("품목을 읽지 못했습니다.");
    }
    items.push({ name: item.name.trim(), amount: amount });
    sum += amount;
  }
  return {
    receipt: { store: raw.store.trim(), date: raw.date, items: items, total: total },
    warning: sum === total ? null
      : "품목을 더하면 " + formatWon(sum) + "인데 합계는 " + formatWon(total) + "입니다. 영수증과 비교해 주세요.",
    error: null
  };
}

// 행사 목록에서 이름이 같은 행사를 찾는다. 없으면 null. 세부 항목 목록에서 항목을 찾을 때도 쓴다
function findByName(list, name) {
  for (const one of list) {
    if (one.name === name) {
      return one;
    }
  }
  return null;
}

// 이 영수증이 이미 지출에 들어가 있는지 찾는다. 있으면 { event, expense }, 없으면 null
// 날짜와 합계가 모두 같으면 같은 영수증일 수 있다고 본다. 가게 이름은 AI가 한 글자씩 다르게 읽을 수 있어서 비교하지 않는다
// 손으로 금액만 넣은 지출에는 영수증 날짜가 없으므로 찾지 못한다
function findDuplicate(events, receipt) {
  for (const event of events) {
    for (const expense of event.expenses) {
      if (expense.date === receipt.date && expense.amount === receipt.total) {
        return { event: event, expense: expense };
      }
    }
  }
  return null;
}

// 세부 항목 하나에 지금까지 쓴 돈. 영수증으로 넣어 항목이 정해진 지출만 센다
function sumItemSpent(event, itemName) {
  return sumExpenses(event.expenses.filter(function (expense) {
    return expense.item === itemName;
  }));
}

// 이 영수증을 넣으면 예산을 넘는지 본다. 넘는 이유를 글자 목록으로 돌려준다. 넘지 않으면 빈 목록
// 넘는지는 isOverBudget과 같은 규칙이다 (정확히 100%는 초과가 아니다)
function findOverBudget(event, item, receipt) {
  const reasons = [];
  const spent = event.spent + receipt.total;
  if (isOverBudget(event.budget, spent)) {
    reasons.push("넣으면 " + event.name + " 예산을 " + formatWon(spent - event.budget) + " 넘습니다.");
  }
  if (item !== null) {
    const itemSpent = sumItemSpent(event, item.name) + receipt.total;
    if (isOverBudget(item.budget, itemSpent)) {
      reasons.push("넣으면 세부 항목 " + item.name + " 예산을 " + formatWon(itemSpent - item.budget) + " 넘습니다.");
    }
  }
  return reasons;
}

// 영수증을 어떻게 할지 정한다. AI가 고른 행사(choice)는 참고만 하고, 중복과 예산 초과는 여기서 직접 계산한다
// choice는 { event: 행사 이름, item: 세부 항목 이름 또는 null, sure: 확실하면 true } 모양이다
// 결과는 { action, event, item, reasons } 모양이다. action은 셋 중 하나다
// - "보류": 중복이거나 예산을 넘는다
// - "질문": 어느 행사나 세부 항목인지 확실하지 않다. 사람이 골라야 한다
// - "제안": 문제가 없다. 그래도 사람이 승인해야 지출에 들어간다
// 목록에 없는 행사나 항목 이름을 AI가 지어내면 고르지 않은 것으로 본다
function decideReceipt(events, receipt, choice) {
  const event = choice === null ? null : findByName(events, choice.event);
  const item = event === null ? null : findByName(event.items, choice.item);
  const result = {
    action: "제안",
    event: event === null ? null : event.name,
    item: item === null ? null : item.name,
    reasons: []
  };

  const duplicate = findDuplicate(events, receipt);
  if (duplicate !== null) {
    result.reasons.push("날짜와 합계가 같은 지출이 이미 있습니다: " + duplicate.event.name
      + (duplicate.expense.store ? " · " + duplicate.expense.store : "") + " · " + formatWon(duplicate.expense.amount));
  }
  if (event !== null) {
    result.reasons = result.reasons.concat(findOverBudget(event, item, receipt));
  }
  if (result.reasons.length > 0) {
    result.action = "보류";
    return result;
  }

  if (event === null) {
    result.reasons.push("어느 행사의 지출인지 확실하지 않습니다.");
  } else if (item === null && event.items.length > 0) {
    result.reasons.push("어느 세부 항목인지 확실하지 않습니다.");
  } else if (choice.sure !== true) {
    result.reasons.push("AI가 확신하지 못했습니다. 행사와 세부 항목이 맞는지 봐 주세요.");
  }
  if (result.reasons.length > 0) {
    result.action = "질문";
  }
  return result;
}

// 지난 예산안은 최근 것부터 이 개수까지만 보관한다
const HISTORY_LIMIT = 10;

// 지난 예산안 목록 맨 앞에 지금 예산안을 넣은 새 목록을 돌려준다. 원래 목록은 바꾸지 않는다
// 지금 예산안은 복사해서 넣는다. 나중에 지금 목록을 비워도 보관한 내용은 그대로 남는다
// 10개가 넘으면 가장 오래된 것(맨 뒤)부터 버린다
// 예: addHistory([], [{ name: "체육대회", budget: 1000, spent: 0 }], "2026-11-01 14:30")
//   → [{ savedAt: "2026-11-01 14:30", events: [{ name: "체육대회", budget: 1000, spent: 0, items: [], expenses: [] }] }]
function addHistory(history, events, savedAt) {
  const copied = events.map(function (event) {
    return {
      name: event.name,
      budget: event.budget,
      spent: event.spent,
      // 세부 항목과 지출 기록도 하나씩 복사한다. 목록만 넘기면 지금 예산안과 같은 상자를 쓰게 된다
      items: (event.items || []).map(function (item) {
        return { name: item.name, budget: item.budget };
      }),
      expenses: (event.expenses || []).map(copyExpense)
    };
  });
  return [{ savedAt: savedAt, events: copied }].concat(history).slice(0, HISTORY_LIMIT);
}

// 브라우저에 저장해 둔 글자(JSON)를 지난 예산안 목록으로 되돌린다
// 저장된 것이 없거나 모양이 깨졌으면 빈 목록. 지난 예산안 하나가 깨졌으면 그것만 빼고 나머지는 살린다
// 행사 검사는 parseSavedEvents와 같은 규칙을 쓴다
function parseSavedHistory(text) {
  if (typeof text !== "string") {
    return [];
  }
  let list;
  try {
    list = JSON.parse(text);
  } catch (e) {
    return [];
  }
  if (!Array.isArray(list)) {
    return [];
  }

  const history = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    if (typeof item.savedAt !== "string" || item.savedAt.trim() === "") {
      continue;
    }
    const events = parseSavedEvents(JSON.stringify(item.events));
    if (events === null) {
      continue;
    }
    history.push({ savedAt: item.savedAt, events: events });
  }
  return history.slice(0, HISTORY_LIMIT);
}

// 행사 목록의 총 예산과 총 지출을 더한다.
// 목록 예: [{ name: "체육대회", budget: 1200000, spent: 1200000 }, ...]
// 잘못된 금액이 하나라도 있으면 null (화면에서는 입력할 때 checkAmount로 미리 막는다)
function calcTotals(events) {
  let totalBudget = 0;
  let totalSpent = 0;
  for (const event of events) {
    const b = parseAmount(event.budget);
    const s = parseAmount(event.spent, 0);
    if (b === null || s === null) {
      return null;
    }
    totalBudget += b;
    totalSpent += s;
  }
  return { budget: totalBudget, spent: totalSpent };
}

// 상태별 행사 개수를 센다. 상태 판단은 getStatus와 같다.
// 잘못된 금액이 하나라도 있으면 null
// 예: 예시 행사 3개 → { "정상": 1, "주의": 1, "초과": 1 }
function countStatuses(events) {
  const counts = { "정상": 0, "주의": 0, "초과": 0 };
  for (const event of events) {
    const status = getStatus(event.budget, event.spent);
    if (status === null) {
      return null;
    }
    counts[status] += 1;
  }
  return counts;
}

// CSV 칸 하나에 넣을 글자를 안전하게 바꾼다. 행사명처럼 사용자가 쓴 글자에만 쓴다.
// - =, +, -, @로 시작하면 엑셀이 계산식으로 읽으므로 앞에 '를 붙여 글자로만 보이게 한다
// - 쉼표, 따옴표, 줄바꿈이 있으면 칸이 밀리지 않게 따옴표로 감싸고, 안의 따옴표는 두 번 쓴다
// 예: "MT, 1박 2일" → "\"MT, 1박 2일\"", "=1+1" → "'=1+1"
function escapeCsvCell(text) {
  let cell = String(text);
  if (/^[=+\-@\t\r]/.test(cell)) {
    cell = "'" + cell;
  }
  if (/[",\r\n]/.test(cell)) {
    cell = '"' + cell.replace(/"/g, '""') + '"';
  }
  return cell;
}

// 행사 목록을 CSV 글자로 바꾼다. 엑셀이나 구글 시트에서 열 수 있다.
// 칸 순서는 화면 표와 같다: 행사명, 예산, 지출, 남은 금액, 사용률, 상태
// 금액은 엑셀에서 계산할 수 있게 숫자만 적는다(쉼표, "원" 없음). 맨 아래에 합계 줄을 넣는다.
// 잘못된 금액이 하나라도 있으면 null
// 예: [{ name: "체육대회", budget: 1200000, spent: 1200000 }]
//   → "행사명,예산,지출,남은 금액,사용률,상태\r\n체육대회,1200000,1200000,0,100.0%,주의\r\n합계,1200000,1200000,0,100.0%,"
function makeCsv(events) {
  const totals = calcTotals(events);
  if (totals === null) {
    return null;
  }

  const lines = ["행사명,예산,지출,남은 금액,사용률,상태"];
  for (const event of events) {
    const budget = parseAmount(event.budget);
    const spent = parseAmount(event.spent, 0);
    lines.push([
      escapeCsvCell(event.name),
      budget,
      spent,
      calcRemaining(budget, spent),
      formatRate(calcUsageRate(budget, spent)),
      getStatus(budget, spent)
    ].join(","));
  }
  // 합계 줄은 화면의 요약 카드와 같은 값이다. 요약 카드처럼 상태 칸은 비워 둔다
  lines.push([
    "합계",
    totals.budget,
    totals.spent,
    calcRemaining(totals.budget, totals.spent),
    formatRate(calcUsageRate(totals.budget, totals.spent)),
    ""
  ].join(","));
  // 줄바꿈은 엑셀이 잘 읽는 \r\n을 쓴다
  return lines.join("\r\n");
}

// 파일 이름에 쓸 수 없는 글자. 윈도우와 맥에서 파일 이름에 넣으면 저장이 안 되거나 폴더로 읽힌다
const BAD_FILE_NAME_CHARS = ["/", "\\", ":", "*", "?", '"', "<", ">", "|"];

// 사용자가 입력한 파일 이름을 검사한다. 쓸 수 있으면 null, 아니면 이유 문구
// 예: "2학기/결산" → "파일 이름에 쓸 수 없는 글자가 있습니다: /"
function checkFileName(text) {
  const found = BAD_FILE_NAME_CHARS.filter(function (char) {
    return String(text).includes(char);
  });
  if (found.length > 0) {
    return "파일 이름에 쓸 수 없는 글자가 있습니다: " + found.join(" ");
  }
  return null;
}

// 입력한 파일 이름을 내려받을 CSV 파일 이름으로 만든다. 끝에 .csv를 붙인다
// 앞뒤 공백은 지우고, 이미 .csv로 끝나면(대문자 포함) 또 붙이지 않는다
// 비어 있으면 기본 이름(defaultName)을 쓴다. 쓸 수 없는 글자 검사는 checkFileName이 먼저 한다
// 예: "2학기 결산" → "2학기 결산.csv", "결산.CSV" → "결산.CSV", "" → defaultName + ".csv"
function makeCsvFileName(text, defaultName) {
  let name = String(text).trim();
  if (name.replace(/\.csv$/i, "").trim() === "") {
    name = defaultName;
  }
  if (!/\.csv$/i.test(name)) {
    name = name + ".csv";
  }
  return name;
}

// 금액을 화면용 글자로 바꾼다. 예: 800000 → "800,000원", -50000 → "-50,000원"
function formatWon(amount) {
  if (typeof amount !== "number" || !Number.isInteger(amount)) {
    return "";
  }
  return amount.toLocaleString("ko-KR") + "원";
}

// 사용률을 화면용 글자로 바꾼다. 소수 첫째 자리까지 표시. 예: 83.36 → "83.4%"
// 100% 미만은 반올림해도 최대 99.9%까지만 보인다. 예: 99.96 → "99.9%"
// 100% 초과는 반올림해도 최소 100.1%로 보인다. 예: 100.04 → "100.1%"
// (반올림으로 "100.0%"가 되면 상태가 "주의"인 것처럼 헷갈리기 때문)
function formatRate(rate) {
  if (typeof rate !== "number" || !Number.isFinite(rate)) {
    return "";
  }
  let text = rate.toFixed(1);
  if (rate < 100 && text === "100.0") {
    text = "99.9";
  }
  if (rate > 100 && text === "100.0") {
    text = "100.1";
  }
  return text + "%";
}
