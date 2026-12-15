// 화면 채우기와 버튼 동작
// 화면 그리기, 행사 추가·지출 입력·지출 되돌리기·세부 항목·행사 삭제 처리, 브라우저 저장과 불러오기, CSV 내려받기를 맡는다.
// 계산과 검사는 budget.js 함수에 맡기고, 여기서는 그 결과를 화면에 넣기만 한다.

// 가짜 예시 데이터 (실제 행사·사람 정보 아님). 저장된 목록이 없을 때 보여 준다
const sampleEvents = [
  {
    name: "신입생 환영회", budget: 800000, spent: 667200,
    items: [
      { name: "대관료", budget: 350000 },
      { name: "다과", budget: 250000 },
      { name: "기념품", budget: 200000 }
    ],
    expenses: [
      { amount: 450000, addedAt: "2026-03-02 10:20" },
      { amount: 217200, addedAt: "2026-03-04 18:05" }
    ]
  },
  {
    name: "체육대회", budget: 1200000, spent: 1200000,
    // 합계가 1,100,000원이라 행사 예산과 다르다. "합계 다름" 경고를 보여 주는 예시다
    items: [
      { name: "운동장 대여", budget: 500000 },
      { name: "상품", budget: 400000 },
      { name: "음료", budget: 200000 }
    ],
    expenses: [
      { amount: 700000, addedAt: "2026-05-11 09:30" },
      { amount: 500000, addedAt: "2026-05-13 14:10" }
    ]
  },
  {
    name: "학과 축제 부스", budget: 500000, spent: 560000,
    items: [],
    expenses: [
      { amount: 380000, addedAt: "2026-09-21 11:00" },
      { amount: 180000, addedAt: "2026-09-23 16:45" }
    ]
  }
];

// 브라우저 저장 공간(localStorage)에서 행사 목록을 찾을 때 쓰는 이름표
const STORAGE_KEY = "student-council-budget-events";

// 저장해 둔 행사 목록을 불러온다
// 저장된 것이 없거나, 읽기가 막혔거나, 내용이 깨졌으면 예시 행사로 시작한다
function loadEvents() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    // 시크릿 모드처럼 읽기가 막힌 브라우저. 아래에서 예시 행사를 쓴다
  }
  const loaded = parseSavedEvents(saved);
  if (loaded === null) {
    return sampleEvents;
  }
  return loaded;
}

const events = loadEvents();

// 지난 예산안("새로 시작하기" 전의 목록)을 저장하는 이름표. 지금 예산안과 이름표가 달라 섞이지 않는다
const HISTORY_KEY = "student-council-budget-history";

// 저장해 둔 지난 예산안을 불러온다. 없거나 읽기가 막혔거나 깨졌으면 빈 목록
function loadHistory() {
  let saved = null;
  try {
    saved = localStorage.getItem(HISTORY_KEY);
  } catch (e) {
    // 시크릿 모드처럼 읽기가 막힌 브라우저. 빈 목록으로 시작한다
  }
  return parseSavedHistory(saved);
}

// 지난 예산안은 "새로 시작하기"를 누를 때만 늘어나므로 let으로 두고 새 목록으로 바꿔 넣는다
let pastBudgets = loadHistory();

// 지난 예산안 목록을 브라우저에 저장한다. 막히면 행사 저장과 같은 문구를 보여 준다
function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(pastBudgets));
  } catch (e) {
    document.getElementById("save-error").textContent = "저장되지 않았습니다.";
  }
}

// 행사 목록 전체를 글자(JSON)로 바꿔 브라우저에 저장한다
// 시크릿 모드처럼 저장이 막힌 브라우저에서는 오류가 나므로, 화면은 그대로 두고 문구만 보여 준다
function saveEvents() {
  const saveError = document.getElementById("save-error");
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    saveError.textContent = "";
  } catch (e) {
    saveError.textContent = "저장되지 않았습니다.";
  }
}

// 상태 글자에 맞는 색깔 스타일 이름 (style.css)
const statusClass = {
  "정상": "status-ok",
  "주의": "status-warn",
  "초과": "status-over"
};

// 상태 글자 앞에 붙이는 기호. 색을 구분하기 어려운 사람도 상태를 알 수 있게 한다
const statusIcon = {
  "정상": "✓",
  "주의": "!",
  "초과": "▲"
};

// 사용률 막대의 색과 길이를 정한다. 표의 막대와 요약 카드의 큰 막대가 같이 쓴다
// baseClass는 막대 모양 스타일 이름이고, 여기에 상태 색 스타일 이름을 붙인다
function fillMeter(meter, budget, spent, baseClass) {
  const status = getStatus(budget, spent);
  const width = calcBarWidth(budget, spent);
  // 행사가 하나도 없으면 상태와 길이를 정할 수 없으므로 빈 막대로 둔다
  meter.className = status === null ? baseClass : baseClass + " " + statusClass[status];
  meter.firstChild.style.width = (width === null ? 0 : width) + "%";
}

// 사용률 칸: [막대] 83.4% 모양으로 만든다
// 막대 색은 상태를 따르고, 숫자 글자는 그대로 검은 글자로 둔다
function makeRateCell(budget, spent) {
  const meter = document.createElement("span");
  // 막대는 옆의 숫자와 같은 내용이라 화면 읽기 프로그램은 건너뛰게 한다
  meter.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.className = "meter-fill";
  meter.appendChild(fill);
  fillMeter(meter, budget, spent, "meter");

  const rateText = document.createElement("span");
  rateText.className = "rate-text";
  rateText.textContent = formatRate(calcUsageRate(budget, spent));

  const wrap = document.createElement("span");
  wrap.className = "rate";
  wrap.appendChild(meter);
  wrap.appendChild(rateText);

  const td = document.createElement("td");
  td.className = "num";
  td.appendChild(wrap);
  return td;
}

// 표의 칸 하나를 만든다. textContent를 써서 글자가 그대로 보이게 한다
function makeCell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) {
    td.className = className;
  }
  return td;
}

// "✓ 정상"처럼 기호와 색이 붙은 상태 칸을 만든다. 행사별 표와 지난 예산안 표가 같이 쓴다
function makeStatusCell(status) {
  const badge = document.createElement("span");
  badge.className = "status " + statusClass[status];
  badge.textContent = statusIcon[status] + " " + status;
  const td = document.createElement("td");
  td.appendChild(badge);
  return td;
}

// 행사마다 지출 금액 칸을 기억해 둔다. 다시 그린 뒤 커서를 돌려놓을 때 쓴다
// Map은 "행사 → 그 행사의 금액 칸"처럼 짝을 지어 저장하는 상자다
let spendInputs = new Map();

// 행사마다 "펼치기" 버튼도 기억해 둔다. 되돌리기 뒤에 커서를 돌려놓을 때 쓴다
let toggleButtons = new Map();

// 지금 펼쳐 둔 행사들. 표를 다시 그려도 펼친 상태가 유지되게 한다
// Set은 같은 것을 두 번 넣지 않는 상자다. 저장하지 않으므로 새로고침하면 모두 접힌다
const openEvents = new Set();

// 행사마다 세부 항목 이름 칸을 기억해 둔다. 항목을 연달아 넣기 편하게 커서를 돌려놓을 때 쓴다
let itemNameInputs = new Map();

// 행사 목록으로 표를 채운다
function renderEvents() {
  const tbody = document.getElementById("event-rows");
  // 다시 그릴 때 같은 행이 두 번 들어가지 않도록 먼저 비운다
  tbody.textContent = "";
  spendInputs = new Map();
  toggleButtons = new Map();
  itemNameInputs = new Map();

  if (events.length === 0) {
    renderEmptyRow(tbody);
    return;
  }

  for (const event of events) {
    const remaining = calcRemaining(event.budget, event.spent);
    const status = getStatus(event.budget, event.spent);

    const tr = document.createElement("tr");
    tr.appendChild(makeNameCell(event));
    tr.appendChild(makeCell(formatWon(event.budget), "num"));
    tr.appendChild(makeCell(formatWon(event.spent), "num"));
    tr.appendChild(makeCell(formatWon(remaining), isOverBudget(event.budget, event.spent) ? "num negative" : "num"));
    tr.appendChild(makeRateCell(event.budget, event.spent));
    tr.appendChild(makeStatusCell(status));
    tr.appendChild(makeSpendCell(event, tr));

    tbody.appendChild(tr);
    if (openEvents.has(event)) {
      tbody.appendChild(makeDetailRow(event));
    }
  }
}

// 행사명 칸을 만든다. 행사명을 누르면 바로 아래에 자세한 내용이 펼쳐지고, 다시 누르면 접힌다
function makeNameCell(event) {
  const isOpen = openEvents.has(event);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "toggle-button";
  button.textContent = (isOpen ? "▾ " : "▸ ") + event.name;
  // 화면 읽기 프로그램에 펼쳐졌는지 접혔는지 알려 준다
  button.setAttribute("aria-expanded", String(isOpen));
  button.addEventListener("click", function () {
    if (openEvents.has(event)) {
      openEvents.delete(event);
    } else {
      openEvents.add(event);
    }
    renderEvents();
    toggleButtons.get(event).focus();
  });
  toggleButtons.set(event, button);

  const td = document.createElement("td");
  td.appendChild(button);
  // 접어 둔 상태에서도 알 수 있게, 세부 합계가 행사 예산과 다르면 행사명 아래에 표시한다
  if (compareItems(event.budget, event.items).isMismatch) {
    const badge = document.createElement("span");
    badge.className = "mismatch-badge";
    badge.textContent = "⚠ 세부 합계 다름";
    td.appendChild(badge);
  }
  return td;
}

// 펼친 행사 바로 아래에 붙는 넓은 한 줄
function makeDetailRow(event) {
  const detail = document.createElement("div");
  detail.className = "detail";
  detail.append(makeItemList(event), makeExpenseList(event));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "danger-button small-button";
  deleteButton.textContent = "행사 삭제";
  deleteButton.setAttribute("aria-label", event.name + " 행사 삭제");
  deleteButton.addEventListener("click", function () {
    handleDeleteEvent(event);
  });
  // 자주 쓰지 않는 버튼이라 펼친 칸 맨 아래에 따로 둔다
  const footer = document.createElement("div");
  footer.className = "detail-footer";
  footer.appendChild(deleteButton);

  const td = document.createElement("td");
  td.colSpan = 7;
  td.append(detail, footer);
  const tr = document.createElement("tr");
  tr.className = "detail-row";
  tr.appendChild(td);
  return tr;
}

// 펼친 칸 안의 한 줄: [왼쪽 글자] [금액] [버튼]. 버튼을 누르면 onClick을 실행한다
function makeDetailLine(label, amount, buttonText, buttonLabel, onClick) {
  const name = document.createElement("span");
  name.className = "detail-name";
  name.textContent = label;
  const won = document.createElement("span");
  won.className = "detail-amount";
  won.textContent = formatWon(amount);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "danger-button small-button";
  button.textContent = buttonText;
  // 같은 글자의 버튼이 여러 개라서, 화면 읽기 프로그램에는 무엇의 버튼인지 알려 준다
  button.setAttribute("aria-label", buttonLabel);
  button.addEventListener("click", onClick);

  const li = document.createElement("li");
  li.append(name, won, button);
  return li;
}

// 펼친 칸 안의 묶음 하나: 제목과 빈 목록을 만든다. 목록이 비었을 때 보여 줄 문구도 넣는다
function makeDetailGroup(title, isEmpty, emptyText) {
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("ul");
  if (isEmpty) {
    const li = document.createElement("li");
    li.className = "detail-empty";
    li.textContent = emptyText;
    list.appendChild(li);
  }
  const group = document.createElement("div");
  group.className = "detail-group";
  group.append(heading, list);
  return { group: group, list: list };
}

// "세부 항목 예산" 묶음: 항목 목록, 합계와 경고, 항목 추가 칸
function makeItemList(event) {
  const parts = makeDetailGroup("세부 항목 예산", event.items.length === 0, "아직 세부 항목이 없습니다.");
  event.items.forEach(function (item, i) {
    const spent = sumItemSpent(event, item.name);
    const label = spent > 0 ? item.name + " · " + formatWon(spent) + " 씀" : item.name;
    parts.list.appendChild(makeDetailLine(label, item.budget, "삭제", item.name + " 항목 삭제",
      function () {
        handleDeleteItem(event, i);
      }));
  });
  if (event.items.length > 0) {
    parts.group.appendChild(makeItemTotal(event));
  }
  parts.group.appendChild(makeItemForm(event));
  return parts.group;
}

// 세부 항목의 합계 한 줄. 행사 예산과 다르면 얼마나 다른지 노란 경고로 보여 준다
// 나누는 중일 수도 있으므로 저장을 막지는 않고 알려 주기만 한다
function makeItemTotal(event) {
  const result = compareItems(event.budget, event.items);
  const p = document.createElement("p");
  p.className = result.isMismatch ? "item-total is-mismatch" : "item-total";
  p.textContent = "세부 합계 " + formatWon(result.total) + " / 행사 예산 " + formatWon(event.budget);
  if (result.isMismatch) {
    const gap = formatWon(Math.abs(result.difference));
    p.textContent = "⚠ " + p.textContent
      + (result.difference > 0 ? " · " + gap + " 적습니다" : " · " + gap + " 많습니다");
  } else {
    p.textContent = "✓ " + p.textContent;
  }
  return p;
}

// 세부 항목 추가 칸: [항목 이름] [금액] [추가]
function makeItemForm(event) {
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "item-name-input";
  nameInput.placeholder = "예: 간식";
  nameInput.setAttribute("aria-label", event.name + " 세부 항목 이름");
  itemNameInputs.set(event, nameInput);

  const budgetInput = document.createElement("input");
  budgetInput.type = "text";
  budgetInput.inputMode = "numeric";
  budgetInput.placeholder = "예산";
  budgetInput.setAttribute("aria-label", event.name + " 세부 항목 예산");

  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "추가";

  const form = document.createElement("form");
  form.className = "spend-form";
  form.noValidate = true;
  form.append(nameInput, budgetInput, button);

  const errorMessage = document.createElement("p");
  errorMessage.className = "error-message";
  errorMessage.setAttribute("role", "alert");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    handleAddItem(event, nameInput, budgetInput, errorMessage);
  });

  const wrap = document.createElement("div");
  wrap.append(form, errorMessage);
  return wrap;
}

// 세부 항목을 추가한다. 검사 순서와 문구는 행사 추가와 같다
function handleAddItem(event, nameInput, budgetInput, errorMessage) {
  const name = nameInput.value.trim();
  if (name === "") {
    errorMessage.textContent = "항목 이름을 입력해 주세요.";
    nameInput.focus();
    return;
  }
  if (hasEventName(event.items, name)) {
    errorMessage.textContent = "이미 있는 항목 이름입니다.";
    nameInput.focus();
    return;
  }
  const result = checkAmount(budgetInput.value);
  if (result.error !== null) {
    errorMessage.textContent = "예산: " + result.error;
    budgetInput.focus();
    return;
  }
  event.items.push({ name: name, budget: result.amount });
  saveEvents();
  render();
  itemNameInputs.get(event).focus();
}

// 세부 항목 하나를 지운다. 이름과 금액뿐이라 다시 넣기 쉬우므로 확인창 없이 바로 지운다
// 행사 예산과 지출은 바뀌지 않는다
function handleDeleteItem(event, index) {
  event.items = removeAt(event.items, index);
  saveEvents();
  render();
  toggleButtons.get(event).focus();
}

// 지출 기록의 왼쪽 글자. 예전 저장 내용에서 바꾼 기록은 시각을 모르므로 따로 적는다
// 영수증으로 넣은 지출은 "2026-03-02 새싹마트 (다과)"처럼 영수증 날짜, 가게, 세부 항목을 보여 준다
function expenseLabel(expense) {
  if (expense.store) {
    return expense.date + " " + expense.store + (expense.item ? " (" + expense.item + ")" : "");
  }
  return expense.addedAt === "" ? "이전 지출 합계" : expense.addedAt;
}

// "지출 기록" 묶음. 잘못 넣은 지출은 보통 방금 넣은 것이라, 최근 기록을 맨 위에 둔다
function makeExpenseList(event) {
  const parts = makeDetailGroup("지출 기록", event.expenses.length === 0, "아직 지출이 없습니다.");
  for (let i = event.expenses.length - 1; i >= 0; i--) {
    const expense = event.expenses[i];
    parts.list.appendChild(makeDetailLine(expenseLabel(expense), expense.amount, "되돌리기",
      expenseLabel(expense) + " " + formatWon(expense.amount) + " 지출 되돌리기",
      function () {
        handleUndoExpense(event, i);
      }));
  }
  return parts.group;
}

// 지출 하나만 되돌린다. 다른 지출은 그대로 두고, 총 지출은 남은 기록을 다시 더해서 구한다
function handleUndoExpense(event, index) {
  const expense = event.expenses[index];
  const ok = window.confirm(
    "이 지출을 되돌릴까요?\n\n"
    + event.name + " · " + expenseLabel(expense) + " · " + formatWon(expense.amount)
  );
  if (!ok) {
    return;
  }
  event.expenses = removeAt(event.expenses, index);
  event.spent = sumExpenses(event.expenses);
  saveEvents();
  render();
  toggleButtons.get(event).focus();
}

// 행사 하나를 지출 기록, 세부 항목과 함께 지운다. 되살릴 수 없으므로 무엇이 지워지는지 먼저 보여 준다
function handleDeleteEvent(event) {
  const ok = window.confirm(
    "\"" + event.name + "\" 행사를 삭제할까요?\n\n"
    + "예산 " + formatWon(event.budget) + ", 지출 기록 " + event.expenses.length + "개("
    + formatWon(event.spent) + "), 세부 항목 " + event.items.length + "개가 함께 지워집니다.\n"
    + "삭제하면 되살릴 수 없습니다."
  );
  if (!ok) {
    return;
  }
  // events는 const라서 새 목록을 넣을 수 없으므로, 그 행사 하나만 안에서 빼낸다
  events.splice(events.indexOf(event), 1);
  openEvents.delete(event);
  saveEvents();
  render();
  // 지운 행사의 버튼은 없어졌으므로 커서를 행사 추가 칸으로 옮긴다
  document.getElementById("event-name").focus();
}

// 행 오른쪽의 [금액] [입력] 칸을 만든다
// form으로 감싸서 버튼을 눌러도, 금액 칸에서 Enter를 눌러도 입력된다
function makeSpendCell(event, tr) {
  const form = document.createElement("form");
  form.className = "spend-form";
  form.noValidate = true;

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.placeholder = "금액";
  // 화면 읽기 프로그램이 어느 행사의 칸인지 알 수 있게 이름을 붙인다
  input.setAttribute("aria-label", event.name + " 지출 금액");
  spendInputs.set(event, input);

  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "입력";

  form.appendChild(input);
  form.appendChild(button);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    handleAddSpending(event, input, tr);
  });

  const td = document.createElement("td");
  td.appendChild(form);
  return td;
}

// 지출 입력을 검사하고, 통과하면 그 행사의 지출에 더한다
function handleAddSpending(event, input, tr) {
  const result = addExpense(event.expenses, input.value, nowText());
  if (result.error !== null) {
    // 잘못된 금액은 저장하지 않는다. 입력한 내용은 남겨 두어 바로 고칠 수 있게 한다
    showRowError(tr, "지출: " + result.error);
    input.focus();
    return;
  }
  event.expenses = result.expenses;
  event.spent = result.spent;
  saveEvents();
  // 다시 그리면 입력칸과 오류 문구는 저절로 비워진다
  render();
  // 다시 그리면서 입력칸이 새로 만들어졌으므로, 같은 행사의 새 금액 칸으로 커서를 옮긴다
  // 영수증 여러 장을 연달아 입력하기 편하게 하려는 것
  spendInputs.get(event).focus();
}

// 행 바로 아래에 오류 문구 행을 보여 준다. 이미 있으면 문구만 바꾼다
function showRowError(tr, message) {
  let errorRow = tr.nextElementSibling;
  if (!errorRow || errorRow.className !== "error-row") {
    errorRow = document.createElement("tr");
    errorRow.className = "error-row";
    const td = document.createElement("td");
    td.colSpan = 7;
    td.className = "error-message";
    td.setAttribute("role", "alert");
    errorRow.appendChild(td);
    tr.parentNode.insertBefore(errorRow, tr.nextElementSibling);
  }
  errorRow.firstChild.textContent = message;
}

// 요약 카드 4개(전체 사용률 큰 카드 + 작은 카드 3개)를 채운다
function renderSummary() {
  const totals = calcTotals(events);
  document.getElementById("total-budget").textContent = formatWon(totals.budget);
  document.getElementById("total-spent").textContent = formatWon(totals.spent);

  const remaining = document.getElementById("total-remaining");
  const rate = document.getElementById("total-rate");
  fillMeter(document.getElementById("total-meter"), totals.budget, totals.spent,
    "meter meter-wide");

  // 행사가 없으면 예산이 0원이라 사용률을 계산할 수 없다. 빈칸 대신 "–"와 안내를 보여 준다
  if (events.length === 0) {
    remaining.textContent = formatWon(0);
    remaining.className = "card-value";
    rate.textContent = "–";
    rate.className = "hero-value is-empty";
    document.getElementById("status-counts").textContent = "아직 행사가 없습니다";
    return;
  }

  // 전체가 예산을 넘으면 표처럼 남은 금액을 빨간 글자로 보인다
  remaining.textContent = formatWon(calcRemaining(totals.budget, totals.spent));
  remaining.className = isOverBudget(totals.budget, totals.spent) ? "card-value negative" : "card-value";
  rate.textContent = formatRate(calcUsageRate(totals.budget, totals.spent));
  rate.className = "hero-value";

  renderStatusCounts();
}

// 행사가 없을 때 표 안에 보여 주는 안내 한 줄
function renderEmptyRow(tbody) {
  const td = document.createElement("td");
  td.colSpan = 7;
  td.append("아직 행사가 없습니다. 위의 ");
  const strong = document.createElement("strong");
  strong.textContent = "행사 추가";
  td.append(strong, "에서 첫 행사를 넣어 주세요.");
  const tr = document.createElement("tr");
  tr.className = "empty-row";
  tr.appendChild(td);
  tbody.appendChild(tr);
}

// 행사가 없으면 내보내거나 지울 것이 없으므로 버튼을 누를 수 없게 한다
function renderButtons() {
  const isEmpty = events.length === 0;
  document.getElementById("export-csv").disabled = isEmpty;
  document.getElementById("open-sheets").disabled = isEmpty;
  document.getElementById("reset-events").disabled = isEmpty;
  // 행사를 다시 추가하면 "새로 시작했습니다" 안내는 더 필요 없다
  if (!isEmpty) {
    document.getElementById("reset-done").hidden = true;
  }
}

// "✓ 정상 1  ! 주의 1  ▲ 초과 1"처럼 상태별 행사 개수를 보여 준다
function renderStatusCounts() {
  const box = document.getElementById("status-counts");
  box.textContent = "";
  const counts = countStatuses(events);
  if (counts === null) {
    return;
  }
  for (const status of ["정상", "주의", "초과"]) {
    const badge = document.createElement("span");
    badge.className = "status " + statusClass[status];
    badge.textContent = statusIcon[status] + " " + status + " " + counts[status];
    box.appendChild(badge);
  }
}

// 요약 카드와 표, 버튼 상태를 모두 다시 그린다
function render() {
  renderSummary();
  renderEvents();
  renderButtons();
}

// "행사 추가" 버튼을 누르거나 입력칸에서 Enter를 누르면 실행된다
function handleAddEvent(e) {
  // 폼의 기본 동작(페이지 새로고침)을 막는다. 막지 않으면 입력한 내용이 사라진다
  e.preventDefault();

  const nameInput = document.getElementById("event-name");
  const budgetInput = document.getElementById("event-budget");
  const errorMessage = document.getElementById("add-event-error");

  const name = nameInput.value.trim();
  if (name === "") {
    errorMessage.textContent = "행사명을 입력해 주세요.";
    nameInput.focus();
    return;
  }
  if (hasEventName(events, name)) {
    // 같은 이름이 두 개 있으면 지출을 어느 행에 넣을지 헷갈리므로 막는다
    errorMessage.textContent = "이미 있는 행사명입니다.";
    nameInput.focus();
    return;
  }

  const result = checkAmount(budgetInput.value);
  if (result.error !== null) {
    // 잘못된 금액은 저장하지 않는다. 입력한 내용은 남겨 두어 바로 고칠 수 있게 한다
    errorMessage.textContent = "예산: " + result.error;
    budgetInput.focus();
    return;
  }

  // 새 행사는 아직 지출이 없으므로 0원으로 시작한다
  events.push({ name: name, budget: result.amount, spent: 0, items: [], expenses: [] });
  saveEvents();
  render();

  // 다음 행사를 바로 입력할 수 있게 칸을 비운다
  errorMessage.textContent = "";
  nameInput.value = "";
  budgetInput.value = "";
  nameInput.focus();
}

// 오늘 날짜를 "2026-10-30" 모양의 글자로 만든다. 파일 이름에 쓴다
function todayText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

// 지금 시각을 "1530"(15시 30분) 모양의 글자로 만든다. 백업 파일 이름에 쓴다
function timeText() {
  const now = new Date();
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  return hour + minute;
}

// 지금 날짜와 시각을 "2026-11-01 14:30" 모양의 글자로 만든다. 지출 기록과 지난 예산안에 쓴다
function nowText() {
  const time = timeText();
  return todayText() + " " + time.slice(0, 2) + ":" + time.slice(2);
}

// 지금 행사 목록을 CSV 파일로 내려받는다. 내보내기와 백업이 같이 쓴다
function downloadCsv(fileName) {
  const csv = makeCsv(events);
  if (csv === null) {
    return;
  }
  // 맨 앞의 \uFEFF(BOM)는 "이 파일은 UTF-8"이라는 표시다. 없으면 엑셀에서 한글이 깨진다
  const file = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  // 파일을 가리키는 임시 주소를 만들고, 보이지 않는 링크를 눌러 내려받게 한다
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // 내려받기가 시작된 뒤에 임시 주소를 지운다. 바로 지우면 일부 브라우저에서 내려받기가 실패한다
  setTimeout(function () {
    URL.revokeObjectURL(url);
  }, 1000);
}

// 기본 파일 이름(.csv 없이). 입력창에 미리 채워 두고, 비워 두면 이 이름을 쓴다
function defaultCsvName() {
  return "학생회-예산-" + todayText();
}

// 입력창으로 파일 이름을 묻는다. 취소하면 null, 아니면 .csv를 붙인 파일 이름
// 쓸 수 없는 글자가 있으면 이유를 알려 주고, 입력한 글자를 그대로 둔 채 다시 묻는다
function askCsvFileName(defaultName) {
  let text = defaultName;
  while (true) {
    const input = window.prompt("파일 이름을 입력해 주세요. 끝에 .csv는 자동으로 붙습니다.", text);
    if (input === null) {
      return null;
    }
    const error = checkFileName(input);
    if (error === null) {
      return makeCsvFileName(input, defaultName);
    }
    window.alert(error);
    text = input;
  }
}

// "CSV로 내보내기" 버튼: 파일 이름을 물은 뒤 지금 행사 목록을 CSV 파일로 내려받는다
function handleExportCsv() {
  const fileName = askCsvFileName(defaultCsvName());
  if (fileName === null) {
    return;
  }
  downloadCsv(fileName);
}

// "새로 시작하기" 버튼: 확인을 받고, 지금 내용을 CSV로 백업한 뒤, 행사를 모두 지운다
// 백업 CSV는 다시 불러올 수 없다(CSV는 내보내기만 함). 엑셀이나 구글 시트에서 보는 기록용이다
function handleResetEvents() {
  const ok = window.confirm(
    "정말 지울까요?\n\n"
    + "행사 " + events.length + "개와 지출 기록을 모두 지웁니다.\n"
    + "지우기 전에 지금 내용을 CSV 파일로 내려받습니다. 다운로드 폴더를 확인해 주세요."
  );
  if (!ok) {
    return;
  }

  // 지우기 전에 백업한다. 기본 이름에 시각을 넣어 보통 내보내기 파일과 구분한다
  // 이름 입력을 취소하면 백업 없이 지워지지 않게 지우기 전체를 취소한다
  const backupName = askCsvFileName("학생회-예산-백업-" + todayText() + "-" + timeText());
  if (backupName === null) {
    return;
  }
  downloadCsv(backupName);

  // 지우기 전의 목록을 지난 예산안으로 복사해 둔다. addHistory가 복사하므로 아래에서 비워도 남는다
  pastBudgets = addHistory(pastBudgets, events, nowText());

  // events는 const라서 새 목록을 넣을 수 없으므로, 안의 행사를 모두 빼서 비운다
  events.length = 0;
  openEvents.clear();
  saveEvents();
  // saveEvents가 성공하면 저장 실패 문구를 지우므로, 지난 예산안은 그 뒤에 저장한다
  saveHistory();
  render();
  renderHistory();
  document.getElementById("sheets-help").hidden = true;
  document.getElementById("reset-done").hidden = false;
}

// "지난 예산안 보기" 목록을 그린다. 한 줄에 하나씩, 누르면 그때의 표를 보여 준다
// 목록을 다시 그리면 보던 표는 닫는다 (새로 추가되면 순서가 바뀌기 때문)
function renderHistory() {
  const list = document.getElementById("history-list");
  list.textContent = "";
  document.getElementById("history-view").hidden = true;

  if (pastBudgets.length === 0) {
    const li = document.createElement("li");
    li.className = "history-empty";
    li.textContent = "아직 지난 예산안이 없습니다.";
    list.appendChild(li);
    return;
  }

  for (const item of pastBudgets) {
    const totals = calcTotals(item.events);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button";
    button.textContent = item.savedAt + " · 행사 " + item.events.length + "개 · 예산 " + formatWon(totals.budget);
    button.addEventListener("click", function () {
      showHistory(item);
    });
    const li = document.createElement("li");
    li.appendChild(button);
    list.appendChild(li);
  }
}

// 지난 예산안 하나를 읽기 전용 표로 보여 준다. 입력칸이 없고, 지금 예산안(events)은 건드리지 않는다
function showHistory(item) {
  document.getElementById("history-title").textContent = item.savedAt + " 예산안 (보기만 가능)";

  const tbody = document.getElementById("history-rows");
  tbody.textContent = "";
  for (const event of item.events) {
    const tr = document.createElement("tr");
    tr.appendChild(makeCell(event.name));
    tr.appendChild(makeCell(formatWon(event.budget), "num"));
    tr.appendChild(makeCell(formatWon(event.spent), "num"));
    tr.appendChild(makeCell(formatWon(calcRemaining(event.budget, event.spent)),
      isOverBudget(event.budget, event.spent) ? "num negative" : "num"));
    tr.appendChild(makeRateCell(event.budget, event.spent));
    tr.appendChild(makeStatusCell(getStatus(event.budget, event.spent)));
    tbody.appendChild(tr);
  }

  // 맨 아래 합계 줄. CSV 합계 줄처럼 상태 칸은 비워 둔다
  const totals = calcTotals(item.events);
  const tfoot = document.getElementById("history-total");
  tfoot.textContent = "";
  const tr = document.createElement("tr");
  tr.appendChild(makeCell("합계"));
  tr.appendChild(makeCell(formatWon(totals.budget), "num"));
  tr.appendChild(makeCell(formatWon(totals.spent), "num"));
  tr.appendChild(makeCell(formatWon(calcRemaining(totals.budget, totals.spent)),
    isOverBudget(totals.budget, totals.spent) ? "num negative" : "num"));
  tr.appendChild(makeCell(formatRate(calcUsageRate(totals.budget, totals.spent)), "num"));
  tr.appendChild(makeCell(""));
  tfoot.appendChild(tr);

  document.getElementById("history-view").hidden = false;
}

// 빈 구글 시트를 새로 만드는 주소. 링크로 창만 열고, 데이터는 보내지 않는다 (CLAUDE.md 예외)
const SHEETS_URL = "https://sheets.new";

// "구글 시트로 열기" 버튼: CSV를 내려받고, 새 창에 빈 구글 시트를 연다
// 구글 시트에 내용을 자동으로 넣으려면 API가 필요하므로, 파일은 사용자가 직접 올리도록 안내한다
// 파일 이름은 묻지 않고 기본 이름을 쓴다. 입력창을 거치면 브라우저가 새 창을 팝업으로 막을 수 있다
function handleOpenSheets() {
  downloadCsv(defaultCsvName() + ".csv");
  // noopener: 새 창이 이 페이지를 건드리지 못하게 한다
  window.open(SHEETS_URL, "_blank", "noopener");
  document.getElementById("sheets-help").hidden = false;
}

// "읽기" 버튼: 영수증 사진을 읽고, 어느 행사의 지출인지 판단해서 보여 준다. 승인 전에는 지출에 넣지 않는다
async function handleReadReceipt(e) {
  e.preventDefault();
  const message = document.getElementById("receipt-message");
  const resultBox = document.getElementById("receipt-result");
  const button = document.getElementById("receipt-button");
  const file = document.getElementById("receipt-file").files[0];
  resultBox.hidden = true;
  document.getElementById("receipt-decision").hidden = true;
  if (!file) {
    message.textContent = "영수증 사진을 골라 주세요.";
    return;
  }

  // 읽는 동안 또 누르면 무료 횟수가 낭비되므로 버튼을 막는다
  message.textContent = "";
  button.disabled = true;
  button.textContent = "읽는 중… (길면 2분)";
  const result = await readReceipt(file);
  if (result.receipt === null) {
    message.textContent = result.error;
  } else {
    renderReceipt(resultBox, result);
    button.textContent = "행사 고르는 중…";
    await startDecision(result.receipt, result.warning);
  }
  button.disabled = false;
  button.textContent = "읽기";
}

// 읽은 영수증을 어떻게 할지 판단을 시작한다
// 중복은 AI에게 묻지 않아도 알 수 있으므로 먼저 찾는다. 무료 횟수도 아낀다
async function startDecision(receipt, warning) {
  if (events.length === 0) {
    document.getElementById("receipt-message").textContent = "행사가 없어서 지출을 넣을 곳이 없습니다. 행사를 먼저 추가해 주세요.";
    return;
  }
  let asked = { choice: null, error: null };
  if (findDuplicate(events, receipt) === null) {
    asked = await chooseEvent(events, receipt);
  }
  const decision = decideReceipt(events, receipt, asked.choice);
  if (warning !== null && decision.action === "제안") {
    // 품목과 합계가 맞지 않으면 잘못 읽었을 수 있으므로 바로 제안하지 않는다
    decision.action = "질문";
    decision.reasons.push("품목과 합계가 맞지 않습니다. 금액을 영수증과 비교해 주세요.");
  }
  if (asked.error !== null) {
    decision.reasons.push("AI가 답하지 못했습니다(" + asked.error + ") 직접 골라 주세요.");
  } else if (asked.choice !== null && typeof asked.choice.reason === "string") {
    decision.aiReason = asked.choice.reason;
  }
  renderDecision(receipt, decision);
}

// 판단마다 쓰는 색. 행사 상태와 같은 색을 쓴다
const actionClass = {
  "제안": "status-ok",
  "질문": "status-warn",
  "보류": "status-over"
};

// 고르는 칸 하나를 만든다. 첫 줄은 아직 고르지 않았다는 뜻의 빈 값이다
function makeSelect(label, emptyText, names, selected) {
  const select = document.createElement("select");
  select.append(new Option(emptyText, ""));
  for (const name of names) {
    select.append(new Option(name, name));
  }
  select.value = selected === null ? "" : selected;
  const text = document.createElement("span");
  text.textContent = label;
  const field = document.createElement("label");
  field.className = "field";
  field.append(text, select);
  return { field: field, select: select };
}

// 판단 카드: [제안] 이유, 행사와 세부 항목 고르는 칸, 승인 버튼
// 사람이 행사나 항목을 바꾸면 중복과 예산 초과를 다시 계산해서 카드를 새로 그린다
function renderDecision(receipt, decision) {
  const box = document.getElementById("receipt-decision");
  box.textContent = "";

  const badge = document.createElement("span");
  badge.className = "status " + actionClass[decision.action];
  badge.textContent = decision.action;
  const title = document.createElement("h3");
  title.append(badge, " " + {
    "제안": "이렇게 넣을까요?",
    "질문": "확인이 필요합니다",
    "보류": "넣기 전에 꼭 확인해 주세요"
  }[decision.action]);
  box.append(title);
  if (decision.reasons.length > 0) {
    const list = document.createElement("ul");
    for (const reason of decision.reasons) {
      const li = document.createElement("li");
      li.textContent = reason;
      list.append(li);
    }
    box.append(list);
  }
  if (decision.aiReason) {
    const note = document.createElement("p");
    note.className = "receipt-note";
    note.textContent = "AI가 고른 이유: " + decision.aiReason;
    box.append(note);
  }

  const event = findByName(events, decision.event);
  const eventField = makeSelect("행사", "행사를 골라 주세요",
    events.map(function (one) { return one.name; }), decision.event);
  const itemField = makeSelect("세부 항목", "세부 항목 없음",
    event === null ? [] : event.items.map(function (one) { return one.name; }), decision.item);
  eventField.select.addEventListener("change", function () {
    redecide(receipt, eventField.select.value, "");
  });
  itemField.select.addEventListener("change", function () {
    redecide(receipt, eventField.select.value, itemField.select.value);
  });

  const approve = document.createElement("button");
  approve.type = "button";
  approve.textContent = decision.action === "보류" ? "확인했고, 그래도 넣기" : "승인하고 지출에 넣기";
  // 행사를 고르기 전에는 넣을 곳이 없으므로 누를 수 없다
  approve.disabled = event === null;
  approve.addEventListener("click", function () {
    handleApprove(receipt, decision);
  });
  const reject = document.createElement("button");
  reject.type = "button";
  reject.className = "secondary-button";
  reject.textContent = "넣지 않기";
  reject.addEventListener("click", function () {
    closeDecision("지출에 넣지 않았습니다.");
  });

  const form = document.createElement("div");
  form.className = "add-form";
  form.append(eventField.field, itemField.field, approve, reject);
  box.append(form);
  box.hidden = false;
}

// 사람이 직접 고른 행사와 항목으로 다시 판단한다. 사람이 골랐으므로 확실한 것으로 본다(sure: true)
function redecide(receipt, eventName, itemName) {
  renderDecision(receipt, decideReceipt(events, receipt, { event: eventName, item: itemName, sure: true }));
}

// 승인 버튼: 사람이 눌러야만 지출에 들어간다
function handleApprove(receipt, decision) {
  const event = findByName(events, decision.event);
  // 카드를 띄워 둔 사이에 그 행사나 항목을 지웠거나 지출을 더 넣었을 수 있으므로, 넣기 직전에 다시 판단한다
  const now = decideReceipt(events, receipt, { event: decision.event, item: decision.item, sure: true });
  const isSame = now.event === decision.event && now.item === decision.item;
  const isNewProblem = now.action === "보류" && decision.action !== "보류";
  if (event === null || !isSame || isNewProblem) {
    renderDecision(receipt, now);
    return;
  }
  const result = addExpense(event.expenses, receipt.total, nowText(),
    { store: receipt.store, date: receipt.date, item: decision.item || "" });
  event.expenses = result.expenses;
  event.spent = result.spent;
  saveEvents();
  openEvents.add(event);
  render();
  closeDecision(event.name + "에 " + formatWon(receipt.total) + "을 넣었습니다. 잘못 넣었다면 지출 기록에서 되돌릴 수 있습니다.");
}

// 판단이 끝나면 버튼을 없애고 결과 한 줄만 남긴다. 같은 영수증을 두 번 승인하지 못하게 한다
function closeDecision(text) {
  const box = document.getElementById("receipt-decision");
  box.textContent = text;
  document.getElementById("receipt-result").hidden = true;
  document.getElementById("receipt-file").value = "";
}

// 읽은 영수증을 카드로 보여 준다. 모델이 쓴 글자도 textContent로만 넣어서 글자 그대로 보이게 한다
function renderReceipt(box, result) {
  const title = document.createElement("h3");
  title.textContent = result.receipt.store + " · " + result.receipt.date;
  const list = document.createElement("ul");
  for (const item of result.receipt.items.concat([{ name: "합계", amount: result.receipt.total }])) {
    const name = document.createElement("span");
    name.textContent = item.name;
    const won = document.createElement("span");
    won.textContent = formatWon(item.amount);
    const li = document.createElement("li");
    li.append(name, won);
    list.appendChild(li);
  }
  const note = document.createElement("p");
  note.className = result.warning === null ? "receipt-note" : "item-total is-mismatch";
  note.textContent = result.warning === null ? "AI가 읽은 내용입니다. 영수증과 같은지 확인해 주세요." : "⚠ " + result.warning;
  box.textContent = "";
  box.append(title, list, note);
  box.hidden = false;
}

// index.html을 두 번 눌러 열면 server.py가 없으므로 영수증 읽기만 막고 방법을 알려 준다
function setUpReceipt() {
  document.getElementById("receipt-form").addEventListener("submit", handleReadReceipt);
  if (window.location.protocol === "file:") {
    document.getElementById("receipt-file").disabled = true;
    document.getElementById("receipt-button").disabled = true;
    document.getElementById("receipt-message").textContent =
      "영수증 읽기는 터미널에서 python3 server.py를 켠 뒤 http://localhost:8000 으로 열어야 쓸 수 있습니다.";
  }
}

setUpReceipt();
document.getElementById("add-event-form").addEventListener("submit", handleAddEvent);
document.getElementById("export-csv").addEventListener("click", handleExportCsv);
document.getElementById("reset-events").addEventListener("click", handleResetEvents);
document.getElementById("open-sheets").addEventListener("click", handleOpenSheets);
document.getElementById("history-close").addEventListener("click", function () {
  document.getElementById("history-view").hidden = true;
});

render();
renderHistory();
