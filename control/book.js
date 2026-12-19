"use strict";

const byId = id => document.getElementById(id);
const ranges = [[0, 6], [6, 11], [11, 18]];
const variantPicker = byId("variant");
setupStudentName(byId("student-name"));
const timer = createVariantTimer("ege2027-control-book-time", byId("elapsed"));
const blockButtons = [...document.querySelectorAll("[data-block]")];
const storageKey = "ege2027-netlify-control-book-v1";
let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
let variant = Number.isInteger(saved?.variant) && book[saved.variant] ? saved.variant : 0;
let block = Number.isInteger(saved?.block) && ranges[saved.block] ? saved.block : 0;
let mode = saved?.mode === "exam" ? "exam" : "guided";
const progress = saved?.progress ?? {};
const completedAt = saved?.completedAt ?? {};
const finished = saved?.finished ?? {};
const isFinished = () => finished[variant + "-" + mode] === true;
let explanationsOpen = false;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify({variant, block, mode, progress, completedAt, finished})); } catch {}
}

function fresh(index = block) {
  const [start, end] = ranges[index];
  return {submitted: false, rows: Array.from({length: end-start}, () => ({answer: "", removed: []}))};
}

function blockState() {
  return progress[[variant, block, mode].join("-")] ??= fresh();
}

function normalize(text) {
  return text.toLowerCase().replace(/’/g, "'")
    .replace(/won't/g, "will not")
    .replace(/n't/g, " not")
    .replace(/'re/g, " are")
    .replace(/'ve/g, " have")
    .replace(/'d/g, " would")
    .replace(/'s/g, " is")
    .replace(/\s+/g, "");
}

function correct(item, answer) {
  if (!answer.trim()) return false;
  if (item.keyIndex !== undefined) return answer === String(item.keyIndex);
  return item.accepted.some(form => normalize(form) === normalize(answer));
}

function showScore() {
  const state = blockState();
  const [start, end] = ranges[block];
  byId("score").textContent = mode === "guided" || state.submitted
    ? "Балл " + book[variant].slice(start,end).filter((item,i) => correct(item,state.rows[i].answer)).length + " из " + (end-start)
    : "";
}

const blockNames = ["19–24 · Грамматика", "25–29 · Словообразование", "30–36 · Лексика"];

function appendTextElement(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
}

function answerLabel(item, answer) {
  if (!answer.trim()) return "пропуск";
  if (item.keyIndex === undefined) return answer;
  return (Number(answer) + 1) + ") " + item.choices[Number(answer)];
}

function keyLabel(item) {
  return item.keyIndex === undefined ? item.accepted.join(" / ") : answerLabel(item, String(item.keyIndex));
}

function variantResults() {
  return ranges.map(([start, end], index) => {
    const state = progress[[variant, index, mode].join("-")];
    const items = book[variant].slice(start, end);
    const score = state ? items.filter((item, i) => correct(item, state.rows[i].answer)).length : 0;
    return {start, items, state, score, complete: isFinished() || (mode === "exam" ? state?.submitted : score === items.length)};
  });
}
function attemptLines(results) {
  const attempts = results.flatMap(({items, state}) => state.rows.map((row, i) =>
    countAttempts(mode, row.answer, row.removed, correct(items[i], row.answer))));
  return ["Всего попыток — " + attempts.reduce((sum, count) => sum + count, 0),
    "По заданиям — " + attempts.map((count, i) => (i+19) + ": " + count).join(" · ")];
}

function markCompletion() {
  if (variantResults().every(result => result.complete)) {
    completedAt[variant + "-" + mode] ??= new Date().toISOString();
  }
}

function showVariantResult() {
  const summary = byId("variant-result");
  const results = variantResults();
  const complete = results.every(result => result.complete);
  summary.hidden = !complete;
  byId("variant-download").hidden = !isFinished();
  byId("finish").disabled = isFinished();
  byId("finish").textContent = isFinished() ? "Завершено" : "Завершить";
  if (!complete) return;
  byId("variant-attempts").textContent = attemptLines(results).join(". ");
  setExplanationVisibility(byId("variant-explain"), byId("variant-details"), explanationsOpen);

  const total = results.reduce((sum, result) => sum + result.score, 0);
  byId("variant-total").textContent = "Итог варианта " + (variant + 1) + " — " + total + " из 18";
  const scores = byId("variant-scores");
  scores.replaceChildren();
  const errors = byId("variant-errors");
  errors.replaceChildren();
  results.forEach(({start, items, state, score}, i) => {
    appendTextElement(scores, "li", blockNames[i] + " — " + score + " из " + items.length);
    items.forEach((item, j) => {
      const row = state.rows[j];
      const mistakes = mode === "exam"
        ? (correct(item, row.answer) ? [] : [row.answer])
        : [...row.removed, ...(isFinished() && !row.answer ? [""] : [])];
      if (!mistakes.length) return;
      const li = document.createElement("li");
      const submitted = mistakes.map(value => answerLabel(item, value)).join(", ");
      appendTextElement(li, "strong", "№ " + (start + j + 19) + " · " + submitted + " → " + keyLabel(item));
      appendTextElement(li, "p", item.note);
      errors.append(li);
    });
  });
  byId("variant-errors-title").textContent = errors.children.length
    ? (mode === "exam" || isFinished() ? "Ошибки и пропуски" : "Ошибки, исправленные при тренировке")
    : "Все задания выполнены верно";
}

let shownScans = "";
function showScans() {
  const tag = variant + "-" + block;
  if (tag === shownScans) return;
  shownScans = tag;
  const pages = block === 0 ? [1] : block === 1 ? ([12,18].includes(variant) ? [1,2] : [2]) : [2,3];
  byId("scans").replaceChildren(...pages.map(page => {
    const link = document.createElement("a");
    const number = String(variant+1).padStart(2,"0");
    link.href = "../book/" + number + "-" + page + ".webp";
    link.target = "_blank";
    link.rel = "noopener";
    const image = document.createElement("img");
    image.src = link.href;
    image.alt = "Вариант " + (variant+1) + ", страница " + page;
    link.append(image);
    return link;
  }));
  byId("scans").scrollTop = 0;
}

function render() {
  timer.select(mode + "-" + variant, isFinished());
  const state = blockState();
  const exam = mode === "exam";
  const [start, end] = ranges[block];
  variantPicker.value = variant;
  byId("guided").setAttribute("aria-pressed", String(!exam));
  byId("exam").setAttribute("aria-pressed", String(exam));
  blockButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === block)));
  byId("instruction").textContent = exam
    ? (block === 2 ? "Выберите один из четырёх вариантов для каждого задания. Результат появится после проверки блока." : "Впишите формы слов. Результат появится после проверки блока.")
    : "Выбирайте ответы. Ошибочный вариант исчезает, а верный подсвечивается.";
  byId("submit").hidden = !exam || state.submitted;
  byId("feedback").textContent = "";
  byId("next").textContent = block < 2 ? "Следующий блок" : "Следующий вариант";
  byId("next").disabled = block === 2 && variant === book.length-1;
  showScans();

  byId("fields").replaceChildren(...book[variant].slice(start,end).map((item,index) => {
    const row = state.rows[index];
    const num = start + index + 19;
    const shell = document.createElement("div");
    shell.className = "answer-row";
    const field = document.createElement("label");
    field.className = "field";
    const number = document.createElement("strong");
    number.textContent = num;
    const useInput = exam && block !== 2;
    const control = document.createElement(useInput ? "input" : "select");
    control.setAttribute("aria-label", "Ответ на задание " + num);
    if (useInput) {
      control.type = "text";
      control.autocomplete = "off";
      control.spellcheck = false;
      control.autocapitalize = "none";
      control.readOnly = state.submitted;
      control.value = row.answer;
      control.addEventListener("input", () => { row.answer = control.value; persist(); });
    } else {
      const blank = new Option("Выбрать", "");
      blank.disabled = true;
      control.append(blank);
      item.choices.forEach((choice, ci) => {
        const value = block === 2 ? String(ci) : choice;
        if (!row.removed.includes(value)) {
          control.append(new Option(block === 2 ? (ci+1) + ") " + choice : choice, value));
        }
      });
      control.value = row.answer;
      control.disabled = isFinished() || (exam ? state.submitted : correct(item,row.answer));
      control.addEventListener("change", () => {
        const value = control.value;
        if (!exam && !correct(item,value)) {
          row.removed.push(value);
          render();
          byId("feedback").textContent = "Задание " + num + ". Попробуйте ещё раз.";
          byId("fields").children[index].querySelector("select").focus();
        } else {
          row.answer = value;
          if (!exam) { markCompletion(); render(); }
        }
        persist();
      });
    }
    field.append(number, control);
    shell.append(field);
    const ok = correct(item,row.answer);
    if (state.submitted || (!exam && ok)) {
      control.classList.add(ok ? "right" : "wrong");
      const note = document.createElement("p");
      note.className = "note" + (ok ? "" : " wrong-note");
      note.id = "note-" + num;
      const key = document.createElement("strong");
      if (item.keyIndex !== undefined) {
        key.textContent = "Ответ " + (item.keyIndex+1) + " — " + item.accepted[0];
      } else {
        key.textContent = "Ответ — " + item.accepted.join(" / ");
      }
      note.append(key,item.note);
      shell.append(note);
      control.setAttribute("aria-describedby",note.id);
      if (!ok) control.setAttribute("aria-invalid","true");
    }
    return shell;
  }));
  showScore();
  showVariantResult();
}

book.forEach((_,i) => variantPicker.append(new Option(String(i+1),i)));
function navigate() { explanationsOpen = false; render(); persist(); }
variantPicker.onchange = () => { variant = Number(variantPicker.value); block = 0; navigate(); };
blockButtons.forEach((button,i) => button.onclick = () => { block = i; navigate(); });
byId("guided").onclick = () => { mode = "guided"; navigate(); };
byId("exam").onclick = () => { mode = "exam"; navigate(); };
byId("submit").onclick = () => {
  blockState().submitted = true;
  markCompletion();
  navigate();
  byId("feedback").textContent = "Проверка завершена. " + byId("score").textContent + ".";
  if (!byId("variant-result").hidden) byId("variant-result").focus();
};
byId("next").onclick = () => { if (block === 2) { variant++; block = 0; } else { block++; } navigate(); };
byId("variant-explain").onclick = () => {
  explanationsOpen = !explanationsOpen;
  setExplanationVisibility(byId("variant-explain"), byId("variant-details"), explanationsOpen);
};
byId("finish").onclick = () => {
  if (isFinished()) return;
  timer.finish();
  ranges.forEach((_, index) => {
    const state = progress[[variant, index, mode].join("-")] ??= fresh(index);
    if (mode === "exam") state.submitted = true;
  });
  completedAt[variant + "-" + mode] = new Date().toISOString();
  finished[variant + "-" + mode] = true;
  navigate();
  byId("variant-result").focus();
};
byId("variant-download").onclick = () => {
  if (!isFinished()) return;
  const results = variantResults();
  const report = ["ЕГЭ · Из сборника М. В. Вербицкой · задания 19–36",
    mode === "exam" ? "Как на ЕГЭ" : "С вариантами",
    byId("variant-total").textContent,
    ...studentReportLines(byId("student-name"), completedAt[variant + "-" + mode]),
    timer.reportLine(),
    ...Array.from(byId("variant-scores").children, li => li.textContent),
    ...attemptLines(results), "", byId("variant-errors-title").textContent];
  Array.from(byId("variant-errors").children).forEach(li => {
    report.push(...Array.from(li.children, element => element.textContent), "");
  });
  downloadResult("EGE-Verbitskaya-variant-" + (variant+1) + ".pdf", report);
};
render();
