"use strict";

const missions = [
  {
    title: "Завтрак дома", budget: 450, copy: "Подберите продукты для завтрака на двоих.",
    needs: ["Хлеб", "Молочный продукт", "Фрукты", "Яйца"],
    products: [
      ["Круассан", 129, "🥐", 0], ["Йогурт", 79, "🥛", 1], ["Груши", 99, "🍐", 2], ["Чипсы", 99, "🍟", -1],
      ["Яйца С0", 145, "🥚", 3], ["Батон", 69, "🥖", 0], ["Кефир", 105, "🧴", 1], ["Яблоки", 65, "🍎", 2],
      ["Кола", 89, "🥤", -1], ["Яйца С1", 112, "🥚", 3], ["Джем", 135, "🍯", -1], ["Сыр", 159, "🧀", 1]
    ]
  },
  {
    title: "Обед навынос", budget: 620, copy: "Соберите обед, который удобно взять с собой.",
    needs: ["Основа для обеда", "Источник белка", "Овощи", "Напиток"],
    products: [
      ["Рис", 119, "🍚", 0], ["Тунец", 249, "🐟", 1], ["Томаты", 139, "🍅", 2], ["Сок", 139, "🧃", 3],
      ["Чипсы", 99, "🍟", -1], ["Булгур", 159, "🌾", 0], ["Нут", 145, "🥫", 1], ["Огурцы", 85, "🥒", 2],
      ["Вода", 49, "💧", 3], ["Шоколад", 129, "🍫", -1], ["Морковь", 69, "🥕", 2], ["Мороженое", 115, "🍦", -1]
    ]
  },
  {
    title: "Пикник в парке", budget: 510, copy: "Подберите четыре позиции для перекуса на свежем воздухе.",
    needs: ["Хлеб", "Сыр", "Ягоды или фрукты", "Напиток"],
    products: [
      ["Багет", 89, "🥖", 0], ["Моцарелла", 199, "🧀", 1], ["Клубника", 179, "🍓", 2], ["Лимонад", 119, "🍋", 3],
      ["Печенье", 89, "🍪", -1], ["Булочки", 69, "🍞", 0], ["Брынза", 139, "🧀", 1], ["Виноград", 149, "🍇", 2],
      ["Вода", 49, "💧", 3], ["Орешки", 105, "🥜", -1], ["Персики", 119, "🍑", 2], ["Финики", 129, "🌴", -1]
    ]
  }
];

const duration = 60;
const colors = ["#fbedd4", "#e6f1ed", "#f4eadc", "#f5e9ec", "#eceaf7", "#e8f2de"];
const storageKey = "korzinka-records-v1";
const badgeLabels = {
  exact: "✦ Точный список",
  streak: "✦ Серия ×4",
  saver: "✦ Экономия от 100 ₽",
  trip: "✦ Три корзины"
};
const element = id => document.getElementById(id);
const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map(node => [node.id, node]));
const rubles = amount => `${amount.toLocaleString("ru-RU")} ₽`;
const best = readRecords();
let missionIndex = 0;
let phase = "ready";
let selected = new Set();
let streak = 0;
let longest = 0;
let hadExtra = false;
let deadline = 0;
let timer;
let sessionScore = 0;
let audioContext;
let resultNext;

function readRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey));
    return {
      scores: missions.map((_, index) => Math.max(0, Number(parsed?.scores?.[index]) || 0)),
      total: Math.max(0, Number(parsed?.total) || 0),
      badges: Object.keys(badgeLabels).filter(key => parsed?.badges?.includes(key))
    };
  } catch {
    return { scores: missions.map(() => 0), total: 0, badges: [] };
  }
}

function saveRecords() {
  try { localStorage.setItem(storageKey, JSON.stringify(best)); } catch { /* Game continues with in-memory records. */ }
}

function mission() { return missions[missionIndex]; }

function basket() {
  const counts = mission().needs.map(() => 0);
  let sum = 0;
  let extras = 0;
  for (const index of selected) {
    const [, price, , group] = mission().products[index];
    sum += price;
    if (group < 0 || counts[group] > 0) extras += 1;
    if (group >= 0) counts[group] += 1;
  }
  return { counts, sum, extras, covered: counts.filter(Boolean).length };
}

function note(message, tone = "") {
  ui.feedback.textContent = message;
  ui.feedback.dataset.tone = tone;
}

function renderMission() {
  const { title, budget, copy, products } = mission();
  ui["mission-number"].textContent = `ЗАДАНИЕ ${missionIndex + 1} ИЗ ${missions.length}`;
  ui["mission-title"].textContent = title;
  ui["mission-copy"].textContent = copy;
  ui.budget.textContent = rubles(budget);
  ui["product-count"].textContent = `${products.length} товаров`;
  ui.steps.innerHTML = missions.map((_, index) => {
    if (index < missionIndex) return `<span class="step done" aria-label="Задание ${index + 1} пройдено">✓</span>`;
    if (index === missionIndex) return `<span class="step current" aria-current="step" aria-label="Задание ${index + 1}">${index + 1}</span>`;
    return `<span class="step" aria-label="Задание ${index + 1}">${index + 1}</span>`;
  }).join("");
  ui.products.innerHTML = products.map(([name, price, emoji], index) =>
    `<button class="product" type="button" data-index="${index}" aria-pressed="false" style="--tile:${colors[index % colors.length]}">
      <span class="product-art" aria-hidden="true"><span>${emoji}</span><b class="product-mark">+</b></span>
      <span class="product-name">${name}</span><span class="product-price">${rubles(price)}</span>
    </button>`
  ).join("");
}

function renderBasket() {
  const { counts, sum, covered } = basket();
  const { needs } = mission();
  ui.streak.textContent = `×${streak}`;
  ui.total.textContent = rubles(sum);
  ui.progress.max = needs.length;
  ui.progress.value = covered;
  ui["check-count"].textContent = `${covered} / ${needs.length}`;
  ui.requirements.innerHTML = needs.map((name, index) =>
    `<li class="${counts[index] ? "complete" : ""}"><span class="check" aria-hidden="true">${counts[index] ? "✓" : ""}</span><span>${name}<span class="sr-only">${counts[index] ? ", в корзине" : ", нужно добавить"}</span></span></li>`
  ).join("");
  for (const card of ui.products.children) {
    const active = selected.has(Number(card.dataset.index));
    card.disabled = phase !== "playing";
    card.setAttribute("aria-pressed", String(active));
    card.querySelector(".product-mark").textContent = active ? "✓" : "+";
  }
  ui["basket-jump"].hidden = phase !== "playing";
  ui["basket-jump"].textContent = `К корзине · ${rubles(sum)}`;
}

function displayTime(seconds) {
  ui.time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  ui.time.classList.toggle("time-low", seconds <= 10);
}

function resetMission() {
  clearInterval(timer);
  phase = "ready";
  selected = new Set();
  streak = 0;
  longest = 0;
  hadExtra = false;
  renderMission();
  renderBasket();
  displayTime(duration);
  note("Начните задание, чтобы запустить таймер.");
  ui.action.textContent = "Начать задание";
}

function start() {
  phase = "playing";
  deadline = Date.now() + duration * 1000;
  timer = setInterval(updateTime, 200);
  note("Выберите по одному товару для каждой строки.");
  ui.action.textContent = "Проверить корзину";
  renderBasket();
  if (window.matchMedia("(max-width: 650px)").matches) ui["mission-title"].focus();
}

function updateTime() {
  if (phase !== "playing") return false;
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  displayTime(remaining);
  if (remaining > 0) return true;
  finish(false);
  return false;
}

function changeProduct(index) {
  if (!updateTime()) return;
  const [name, price, , group] = mission().products[index];
  const { counts, sum } = basket();
  if (selected.has(index)) {
    selected.delete(index);
    if (group >= 0 && counts[group] === 1) streak = 0;
    note(`Убрано из корзины: ${name}.`);
  } else if (sum + price > mission().budget) {
    note(`Для товара «${name}» не хватает ${rubles(sum + price - mission().budget)}. Попробуйте вариант дешевле.`, "error");
    playEffect("error");
  } else {
    selected.add(index);
    if (group < 0 || counts[group] > 0) {
      hadExtra = true;
      streak = 0;
      note("В корзине лишняя позиция. Серия сброшена.", "error");
      playEffect("error");
    } else {
      streak += 1;
      longest = Math.max(longest, streak);
      note(`${mission().needs[group]} в корзине. Серия ×${streak}.`, "success");
      playEffect("add");
    }
  }
  renderBasket();
}

function checkout() {
  if (!updateTime()) return;
  const { covered, extras } = basket();
  if (extras || covered < mission().needs.length) {
    note(extras ? "Уберите лишние товары перед проверкой." : "Добавьте продукты для всех строк списка.", "error");
    playEffect("error");
    return;
  }
  finish(true);
}

function finish(success) {
  clearInterval(timer);
  phase = "result";
  const { sum, covered } = basket();
  const savings = mission().budget - sum;
  const last = missionIndex === missions.length - 1;
  const score = success ? covered * 100 + savings + streak * 25 : 0;
  const awards = [];
  if (success) {
    sessionScore += score;
    best.scores[missionIndex] = Math.max(score, best.scores[missionIndex]);
    if (!hadExtra) awards.push("exact");
    if (longest >= 4) awards.push("streak");
    if (savings >= 100) awards.push("saver");
    if (last) {
      awards.push("trip");
      best.total = Math.max(sessionScore, best.total);
    }
    best.badges = [...new Set([...best.badges, ...awards])];
    saveRecords();
  }
  ui["result-label"].textContent = success && last ? "ВСЕ ЗАДАНИЯ ПРОЙДЕНЫ" : `ЗАДАНИЕ ${missionIndex + 1} ИЗ ${missions.length}`;
  ui["result-icon"].textContent = success ? (last ? "🏆" : "✓") : "⌛";
  ui["result-title"].textContent = success ? (last ? "Покупки завершены!" : "Корзина собрана!") : "Время вышло";
  ui["result-copy"].textContent = success
    ? (last ? `За три задания вы набрали ${sessionScore.toLocaleString("ru-RU")} очков.` : "Все продукты на месте. Вы уложились в бюджет.")
    : "За этот раунд очки не начислены. Можно повторить задание с тем же списком.";
  ui["result-stats"].innerHTML = [
    ["Очки за раунд", score], [success ? "Сэкономлено" : "В корзине", rubles(success ? savings : sum)],
    ["Лучшая серия", `×${longest}`]
  ].map(([label, value]) => `<div><strong>${value}</strong><span>${label}</span></div>`).join("");
  ui.awards.innerHTML = awards.map(key => `<span class="badge">${badgeLabels[key]}</span>`).join("");
  ui["result-action"].textContent = !success ? "Повторить задание" : last ? "Сыграть ещё" : "Следующее задание";
  resultNext = () => {
    ui.result.close();
    if (success) missionIndex = (missionIndex + 1) % missions.length;
    if (success && last) sessionScore = 0;
    resetMission();
    ui.action.focus();
  };
  renderBasket();
  note(success ? "Корзина проверена." : "Раунд завершён.");
  ui.action.textContent = "Посмотреть итог";
  for (const info of [ui.rules, ui.records]) if (info.open) info.close();
  ui.result.showModal();
  playEffect(success ? "win" : "error");
}

function playEffect(effect) {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audioContext ??= new Audio();
    if (audioContext.state === "suspended") void audioContext.resume().catch(() => {});
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const now = audioContext.currentTime;
    const startHz = { add: 600, error: 190, win: 510 }[effect];
    oscillator.frequency.setValueAtTime(startHz, now);
    oscillator.frequency.exponentialRampToValueAtTime(effect === "error" ? 105 : startHz * 1.6, now + .15);
    envelope.gain.setValueAtTime(.07, now);
    envelope.gain.exponentialRampToValueAtTime(.001, now + .18);
    oscillator.connect(envelope).connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + .19);
  } catch { /* Text feedback remains available if sound is blocked. */ }
}

ui.products.addEventListener("click", event => {
  const card = event.target.closest("[data-index]");
  if (card) changeProduct(Number(card.dataset.index));
});
ui.action.addEventListener("click", () => {
  if (phase === "ready") start();
  else if (phase === "playing") checkout();
  else ui.result.showModal();
});
ui["basket-jump"].addEventListener("click", () => ui.action.focus());
ui["result-action"].addEventListener("click", () => resultNext());
element("result-close").addEventListener("click", () => ui.result.close());
element("rules-open").addEventListener("click", () => ui.rules.showModal());
element("records-open").addEventListener("click", () => {
  ui["records-body"].innerHTML = [
    ...missions.map(({ title }, index) => [title, best.scores[index]]),
    ["Вся игра", best.total]
  ].map(([label, score]) => `<div class="record-line"><span>${label}</span><strong>${score ? score.toLocaleString("ru-RU") : "-"}</strong></div>`).join("") +
    (best.badges.length ? `<div class="awards">${best.badges.map(key => `<span class="badge">${badgeLabels[key]}</span>`).join("")}</div>` : "<p>Достижения появятся после успешного прохождения.</p>");
  ui.records.showModal();
});

const hero = new Image();
hero.onload = () => document.querySelector(".hero-picture").classList.add("has-image");
hero.src = "hero.jpg";
resetMission();
