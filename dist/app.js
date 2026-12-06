"use strict";

const storageKey = "kotoba-mori-v1";
const minute = 60000;
const day = 1440 * minute;
const ratings = ["Quên", "Khó", "Nhớ", "Dễ"];
const repeatAfterCards = [3, 6];
const titles = {home: "Học hôm nay", learn: "Buổi học", progress: "Tiến độ", context: "Thực hành ngữ cảnh", settings: "Cài đặt", classic: "Tổng quan cũ", kanji: "Kanji", review: "Ôn tập", cards: "Thư viện thẻ", practice: "Luyện tập", memory: "Bản đồ trí nhớ", flow: "Lộ trình học", studio: "Learning Studio"};
const byId = id => document.getElementById(id);
const view = byId("view");
const editor = byId("editor");
const form = byId("card-form");
let data = initialData();
let deckFilter = "";
let answerShown = false;
let currentCardId = null;
let editorCardId = null;
let query = "";
let noticeTimer;
const mixDecks = new Set();
let mixedSession = null;
let regularSession = null;
let focusedStudy = false;
// Visual order is independent of the scheduling and backup schema.
let reviewOrder = "random";
try { if (localStorage.getItem("kotoba-mori-review-order") === "ordered") reviewOrder = "ordered"; } catch {}
let studyHistory = null;
let dailyGoal = 20;
try { const savedGoal = Number(localStorage.getItem("kotoba-mori-goal")); if ([10,20,30,50].includes(savedGoal)) dailyGoal = savedGoal; } catch {}
function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  byId("theme-label").textContent = dark ? "Giao diện sáng" : "Giao diện tối";
  byId("theme-toggle").setAttribute("aria-pressed", String(dark));
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || (dark ? "#171f1c" : "#f5f6f2");
}
applyTheme(document.documentElement.dataset.theme || "light");
byId("theme-toggle").onclick = () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  try { localStorage.setItem("kotoba-mori-theme", theme); } catch {}
};

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) data = parseBackup(saved);
} catch {
  showNotice("Không đọc được dữ liệu đã lưu trên trình duyệt này.");
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char =>
    ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[char]);
}

function showNotice(message) {
  const notice = byId("notice");
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 5000);
}

function commit(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    showNotice("Trình duyệt không lưu được thay đổi. Hãy kiểm tra dung lượng hoặc quyền lưu trữ.");
    return false;
  }
  data = next;
  return true;
}

function parseBackup(text) {
  const input = JSON.parse(text);
  const isText = value => typeof value === "string";
  const isCount = value => Number.isSafeInteger(value) && value >= 0;
  const validId = id => isText(id) && /^[a-zA-Z0-9-]+$/.test(id);
  if (!input || input.version !== 1 || !Array.isArray(input.decks) ||
      !Array.isArray(input.cards) || !input.history || typeof input.history !== "object" ||
      Array.isArray(input.history)) throw new Error("Invalid backup");
  const deckIds = new Set();
  for (const deck of input.decks) {
    if (!deck || !validId(deck.id) || deckIds.has(deck.id) || !isText(deck.name) ||
        !deck.name.trim() || !isText(deck.description) || !isText(deck.icon)) throw new Error("Invalid deck");
    deckIds.add(deck.id);
  }
  const cardIds = new Set();
  for (const card of input.cards) {
    if (!card || !validId(card.id) || cardIds.has(card.id) || !deckIds.has(card.deck) ||
        ![card.jp, card.vi, card.reading, card.example].every(isText) || !card.jp.trim() ||
        !card.vi.trim() || ![card.due, card.interval, card.reviews].every(isCount) ||
        (card.prompt !== undefined && !isText(card.prompt)) ||
        (card.practiceAfter !== undefined && !isCount(card.practiceAfter)) ||
        (card.moriPractice !== undefined && !validMoriPractice(card.moriPractice)) ||
        (card.moriRating !== undefined && ![0,1,2,3].includes(card.moriRating)) ||
        card.interval > day * 365 || card.due > 8640000000000000) throw new Error("Invalid card");
    cardIds.add(card.id);
  }
  if (input.testPending !== undefined &&
      (!Array.isArray(input.testPending) || !input.testPending.every(id => cardIds.has(id)))) {
    throw new Error("Invalid test queue");
  }
  if (!Object.entries(input.history).every(([key, value]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(key) && isCount(value))) throw new Error("Invalid history");
  if (input.learningFlow !== undefined && !validLearningFlow(input.learningFlow)) delete input.learningFlow;
  return kmClean(studioClean(withGrammarDeck(input)));
}

function dateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

function nextDelay(card, rating) {
  const multiplier = rating === 2 ? 2 : 3;
  const minimumDays = rating === 2 ? 1 : 4;
  return Math.min(365, Math.max(minimumDays, Math.round(card.interval * multiplier / day))) * day;
}

function formatDelay(delay) {
  if (delay >= day) return Math.round(delay / day) + " ngày";
  if (delay >= 60 * minute) return Math.round(delay / (60 * minute)) + " giờ";
  return Math.max(1, Math.ceil(delay / minute)) + " phút";
}

function page() {
  const key = location.hash.slice(1);
  return Object.hasOwn(titles, key) ? key : "home";
}

function deckOptions(selected, placeholder = "Tất cả bộ thẻ") {
  return '<option value="">' + escapeText(placeholder) + '</option>' +
    data.decks.map(deck => '<option value="' + deck.id + '"' +
      (deck.id === selected ? " selected" : "") + '>' + escapeText(deck.name) + '</option>').join("");
}

function filteredCards() {
  return data.cards.filter(card => !deckFilter || card.deck === deckFilter);
}

function reviewCount() {
  return Object.values(data.history).reduce((total, count) => total + count, 0);
}

function readyCards(cards, now = Date.now(), turn = reviewCount()) {
  const waiting = [];
  const ready = [];
  for (const card of cards) {
    if (card.due > now) continue;
    if (card.practiceAfter > turn) waiting.push(card);
    else ready.push(card);
  }
  ready.sort((a, b) =>
    Number(b.practiceAfter !== undefined) - Number(a.practiceAfter !== undefined) ||
    (a.practiceAfter ?? 0) - (b.practiceAfter ?? 0) ||
    Number(b.reviews > 0) - Number(a.reviews > 0) || a.due - b.due);
  // Give every other ready card a turn before relaxing the gap in a short queue.
  waiting.sort((a, b) => a.due - b.due);
  return ready.concat(waiting);
}

function orderReviewCards(cards, session) {
  const available = readyCards(cards);
  const known = new Set(session.order);
  if(reviewOrder==="random") session.order.push(...shuffle(cards.filter(c=>!known.has(c.id)).map(c=>c.id)));
  const rank = new Map((reviewOrder==="random"?session.order:cards.map(c=>c.id)).map((id,i)=>[id,i]));
  const turn=reviewCount();
  const tier = c => c.practiceAfter > turn ? 3 : c.practiceAfter !== undefined ? 0 : c.reviews > 0 ? 1 : 2;
  // Eligible repeats keep their priority; never bring a waiting repeat ahead of a ready card.
  return available.sort((a,b)=>tier(a)-tier(b) || ((tier(a)===0||tier(a)===3) ? (a.practiceAfter??0)-(b.practiceAfter??0) : 0) || rank.get(a.id)-rank.get(b.id));
}
function reviewOrderChange(mode, reshuffle=false) {
  reviewOrder=mode === "ordered" ? "ordered" : "random";
  try { localStorage.setItem("kotoba-mori-review-order",reviewOrder); } catch {}
  if (regularSession) regularSession.order=reviewOrder==="random"?shuffle(filteredCards().map(c=>c.id)):filteredCards().map(c=>c.id);
  // An unrevealed card can be shuffled immediately. Keep a revealed card in place.
  if(!answerShown) currentCardId=null;
  if (mixedSession) {
    const rest=mixedSession.queue.filter(id=>id!==currentCardId);
    const rank=new Map(data.cards.map((c,i)=>[c.id,i]));
    mixedSession.queue=[...(mixedSession.queue.includes(currentCardId)?[currentCardId]:[]),...(reviewOrder==="random"?shuffle(rest):rest.sort((a,b)=>(rank.get(a)??0)-(rank.get(b)??0)))];
  }
  renderReview();
  if(reshuffle) showNotice("Đã xáo trộn thẻ chưa trả lời. Thẻ đã lật và kết quả đã học được giữ nguyên.");
}
function reviewOrderHTML(count) {
  return `<div class="study-order-bar"><label for="review-order"><span aria-hidden="true">⇄</span> Thứ tự thẻ</label><select id="review-order" aria-label="Thứ tự thẻ"><option value="random" ${reviewOrder==="random"?"selected":""}>Ngẫu nhiên</option><option value="ordered" ${reviewOrder==="ordered"?"selected":""}>Theo thứ tự</option></select><button class="quiet" data-review-shuffle ${reviewOrder!=="random"||count<2?"disabled":""}>Xáo lại</button><small>Giữ ưu tiên lịch ôn 3/6 thẻ.</small></div>`;
}
// Read-only history: revisiting a card never changes queue, grades or due dates.
function studyHistoryEntries(source) {
  let rows=[];
  if(source==="review") rows=(mixedSession||regularSession)?.history||[];
  else if(source==="flow") { const s=flowSession(); if(s&&flowCurrent(s)) rows=s.stage===5?s.results[4]:s.results[s.stage].slice(0,s.index).map(r=>s.stage===0?{...r,ok:undefined}:r); }
  else if(source==="practice") { const s=practiceSession; if(s) rows=s.mode==="match"?s.results:s.results.slice(0,s.index); }
  else if(source==="science") { const s=kmRun(); if(s&&kmValidRun(s,data.cards)) {const intro=s.intro.slice(0,s.phase==="intro"?s.index:s.intro.length).map(id=>({id})); rows=[...intro,...s.history.slice(0,s.feedback?-1:undefined)];} }
  else if(source==="studio") { const s=studioRun(); if(s&&studioRunCurrent(s)) rows=s.phase==="done"?s.test:(s.phase==="test"?s.test:s.results).slice(0,s.index); }
  return rows.filter(r=>data.cards.some(c=>c.id===r.id));
}
function studyHistoryNav(source) {
  const n=studyHistoryEntries(source).length;
  return `<div class="study-history-bar"><button class="quiet study-back" data-study-history="${source}" ${n?"":"disabled"} aria-label="Quay lại thẻ trước"><span aria-hidden="true">←</span> Thẻ trước</button><span class="help">${n?`${n} thẻ đã qua · xem lại không tính điểm`:'Bạn đang ở thẻ đầu tiên'}</span></div>`;
}
function renderStudyHistory() {
  if(!studyHistory)return;
  const {rows,index}=studyHistory,r=rows[index],c=data.cards.find(c=>c.id===r?.id);
  if(!c){byId("study-history-dialog").close();return;}
  const result=r.rating!==undefined?ratings[r.rating]:r.ok===undefined?"Đã xem":r.ok?"Đã nhớ / đúng":"Chưa nhớ / sai";
  byId("study-history-position").textContent=`${index+1} / ${rows.length} · ${result}`;
  byId("study-history-face").innerHTML=`<span class="eyebrow">${escapeText(data.decks.find(d=>d.id===c.deck)?.name||"Thẻ")}</span><div class="history-glyph" lang="ja">${escapeText(c.jp)}</div>${c.reading?`<p class="subtle" lang="ja">${escapeText(c.reading)}</p>`:""}<p class="history-meaning">${escapeText(c.vi)}</p>${c.example?`<p class="history-example">${escapeText(c.example)}</p>`:""}${r.selected?`<p class="help">Bạn đã trả lời: ${escapeText(r.selected)}</p>`:""}<div class="history-tools">${c.deck!==grammarDeck.id?`<button class="quiet" data-history-audio="${c.id}">Nghe tiếng Nhật</button>`:""}</div>`;
  byId("history-older").disabled=index===0;
  byId("history-newer").textContent=index===rows.length-1?"Về thẻ đang học →":"Thẻ sau →";
}
function openStudyHistory(source) {
  const rows=studyHistoryEntries(source);if(!rows.length)return;
  studyHistory={rows,index:rows.length-1};renderStudyHistory();
  byId("study-history-dialog").showModal();byId("history-newer").focus();
}
function moveStudyHistory(delta) {
  if(!studyHistory)return;
  const next=studyHistory.index+delta;
  if(next>=studyHistory.rows.length){byId("study-history-dialog").close();return;}
  if(next<0)return;studyHistory.index=next;renderStudyHistory();
}
function weekDays() {
  const days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today); date.setDate(today.getDate() - i);
    days.push({key: dateKey(date), label: i === 0 ? "Nay" : new Intl.DateTimeFormat("vi-VN", {weekday:"short"}).format(date), count: data.history[dateKey(date)] || 0, today: i === 0});
  }
  return days;
}
function currentStreak() {
  const date = new Date();
  if (!data.history[dateKey(date)]) date.setDate(date.getDate() - 1);
  let streak = 0;
  while (data.history[dateKey(date)] > 0) { streak++; date.setDate(date.getDate() - 1); }
  return streak;
}
function progressBar(value, label) {
  const n = Math.max(0, Math.min(100, value));
  return `<div class="progress-track" role="progressbar" aria-label="${escapeText(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(n)}"><span style="width:${n}%"></span></div>`;
}
function renderHome() {
  const now = Date.now();
  const due = data.cards.filter(card => card.reviews > 0 && card.due <= now).length;
  const fresh = data.cards.filter(card => !card.reviews).length;
  const today = data.history[dateKey()] || 0;
  const learned = data.cards.length - fresh;
  const goalPercent = Math.min(100, Math.round(today / dailyGoal * 100));
  const week = weekDays();
  const max = Math.max(dailyGoal, ...week.map(d => d.count));
  const stats = [["◷", due, "Đến hạn ôn", "Cần ôn lại"], ["＋", fresh, "Thẻ mới", "Chưa đánh giá"], ["✓", learned, "Đã học", "Từng được đánh giá"]];
  view.innerHTML = `
    <div class="dashboard-grid">
      <section class="hero">
        <div class="hero-content">
          <span class="eyebrow hero-kicker"><i></i> MỘT CHÚT MỖI NGÀY</span>
          <h2>Nuôi dưỡng<br>tiếng Nhật.</h2>
          <p>Mỗi từ là một bước tiến nhỏ. Dành vài phút để tiếp tục hành trình của bạn.</p>
          <button class="primary" data-study="">Bắt đầu ôn tập <span aria-hidden="true">→</span></button>
        </div>
        <div class="art" aria-hidden="true" lang="ja"><div class="art-sun"></div><div class="art-orbit"></div><span class="art-card one"><small>HIRAGANA</small>あ<span>·</span></span><span class="art-card two"><small>KANJI</small>日<span>にち</span></span><span class="art-label">日本語 · 毎日</span></div>
      </section>
      <section class="panel goal-panel">
        <div class="section-head"><div><span class="eyebrow">NHỊP HỌC HÔM NAY</span><h3>Mục tiêu ngày</h3></div><select id="daily-goal" aria-label="Mục tiêu số lượt đánh giá mỗi ngày">${[10,20,30,50].map(n=>`<option value="${n}"${n===dailyGoal?" selected":""}>${n} lượt</option>`).join("")}</select></div>
        <div class="goal-body"><div class="goal-ring" style="--progress:${goalPercent}%" role="img" aria-label="${goalPercent}% mục tiêu"><div><strong>${today}<small>/${dailyGoal}</small></strong><span>lượt đánh giá</span></div></div><div class="goal-info"><strong>${today >= dailyGoal ? "Hoàn thành!" : today ? "Đang tiến bộ" : "Sẵn sàng học?"}</strong><p>${today >= dailyGoal ? "Bạn đã đạt mục tiêu hôm nay." : "Còn " + (dailyGoal-today) + " lượt để đạt mục tiêu."}</p><div class="streak"><span aria-hidden="true">✦</span> ${currentStreak()} ngày liên tiếp</div></div></div>
      </section>
    </div>
    ${flowHomePanel()}
    ${studioHomePanel()}
    <div class="stats">${stats.map(([icon, count, label, hint], i) => `
      <div class="stat"><span class="symbol" aria-hidden="true" data-tone="${i}">${icon}</span><div><small>${label}</small><strong>${count}</strong><span class="stat-hint">${hint}</span></div></div>`).join("")}</div>
    <section class="panel activity-panel" aria-labelledby="activity-title"><div class="activity-intro"><span class="eyebrow">THÓI QUEN HỌC TẬP</span><h3 id="activity-title">7 ngày gần đây</h3><div class="activity-total"><strong>${week.reduce((sum,d)=>sum+d.count,0)}</strong> lượt đánh giá</div><p class="help">Dữ liệu từ lịch ôn của bạn.</p></div><div class="week-chart" role="group" aria-label="Số lượt đánh giá từng ngày">${week.map(d=>`<div class="day-col${d.today?" today":""}" title="${d.key}: ${d.count} lượt"><span class="bar-number">${d.count}</span><div class="day-track"><span style="height:${Math.max(d.count ? 4 : 0,d.count/max*100)}%"></span></div><small>${escapeText(d.label)}</small></div>`).join("")}</div></section>
    ${moriHomePanel()}
    <section class="deck-section" aria-labelledby="decks-title"><div class="section-head"><div><span class="eyebrow">THƯ VIỆN CỦA BẠN</span><h2 id="decks-title">Bộ thẻ học tập</h2></div><a class="text-link" href="#cards">Xem tất cả <span aria-hidden="true">→</span></a></div>
    <div class="decks">${data.decks.filter(deck => !isKanjiLesson(deck)).map(deckTile).join("")}${kanjiFolderTile()}</div></section>
    <details class="panel method">
      <summary>Cách web chọn thẻ và hẹn lịch ôn</summary>
      <p>Hãy tự nhớ âm hoặc nghĩa trước khi lật thẻ. Web ưu tiên thẻ chờ luyện lại đã đủ lượt, rồi đến thẻ đã đến hạn và thẻ mới.</p>
      <p><strong>Quên</strong> cho thẻ quay lại sau 3 thẻ khác, <strong>Khó</strong> sau 6 thẻ. Nếu lượt ôn còn ít thẻ, web cho gặp lại sớm hơn.</p>
      <p>Web lấy giờ trên thiết bị và lưu giờ hẹn của từng thẻ. Nếu lần đầu bạn bấm <strong>Nhớ</strong> lúc 18:00, thẻ sẽ đến hạn lúc 18:00 hôm sau. Khi mở lại web, thẻ đến hạn xuất hiện trong <strong>Ôn tập</strong>.</p>
      <p>Mục tiêu và biểu đồ đếm số lượt đánh giá có cập nhật lịch ôn, không tính học gộp hay kiểm tra lại.</p>
    </details>`;
}

function isKanjiLesson(deck) {
  return /^kanji-bai-\d+$/i.test(deck.id) || /^Kanji\s*[·:–-]?\s*Bài\s+\d+(?:\s|$)/iu.test(deck.name);
}

function deckTile(deck, index) {
  const cards = data.cards.filter(card => card.deck === deck.id);
  const count = cards.length, seen = cards.filter(card => card.reviews > 0).length;
  return `<article class="deck">
    <div class="deck-top"><span class="symbol deck-symbol" lang="ja" aria-hidden="true" data-tone="${index % 3}">${escapeText(deck.icon)}</span><span class="deck-count">${count} thẻ</span></div>
    <h3>${escapeText(deck.name)}</h3>
    <p>${escapeText(deck.description || "Bộ thẻ cá nhân")}</p>
    <div class="deck-progress"><span>${seen}/${count} đã học</span>${progressBar(count ? seen/count*100 : 0,"Tỷ lệ thẻ từng được đánh giá")}</div>
    <div class="deck-actions"><button class="secondary" data-study="${deck.id}" aria-label="Ôn ${escapeText(deck.name)}">${deck.id === grammarDeck.id ? "Ôn ngữ pháp" : "Ôn bộ thẻ"} <span aria-hidden="true">→</span></button><button class="quiet" data-library="${deck.id}" aria-label="Xem thẻ ${escapeText(deck.name)}">Xem thẻ</button></div><button class="quiet deck-flow-action" data-flow-deck="${deck.id}" ${count?"":"disabled"}>↗ Học theo lộ trình</button>
  </article>`;
}
function kanjiFolderTile() {
  const lessons = data.decks.filter(isKanjiLesson);
  if (!lessons.length) return "";
  const lessonIds = new Set(lessons.map(deck => deck.id));
  const cards = data.cards.filter(card => lessonIds.has(card.deck));
  const seen = cards.filter(card => card.reviews > 0).length;
  return `<article class="deck folder-deck"><div class="deck-top"><span class="symbol deck-symbol" aria-hidden="true">漢</span><span class="deck-count">${lessons.length} bài</span></div><h3>Kanji</h3><p>${cards.length} thẻ · Thư mục bài học</p><div class="deck-progress"><span>${seen}/${cards.length} đã học</span>${progressBar(cards.length ? seen/cards.length*100 : 0,"Tỷ lệ thẻ từng được đánh giá")}</div><div class="deck-actions"><a class="secondary" href="#kanji" aria-label="Mở thư mục Kanji">Mở thư mục <span aria-hidden="true">→</span></a></div></article>`;
}

function renderKanjiFolder() {
  const lessons = data.decks.filter(isKanjiLesson)
    .sort((a, b) => a.name.localeCompare(b.name, "vi", {numeric: true}));
  view.innerHTML = `
    <div class="folder-nav"><a class="quiet" href="#home">Về Tổng quan</a>
      <span class="subtle">${lessons.length} bài Kanji</span></div>
    ${lessons.length
      ? '<section class="decks" aria-label="Các bài Kanji">' + lessons.map(deckTile).join("") + '</section>'
      : '<p class="panel subtle">Chưa có bài Kanji. Bạn có thể nhập bộ thẻ bằng Khôi phục bản sao.</p>'}`;
}

function mixedDeckPicker() {
  const populatedDecks = new Set(data.cards.map(card => card.deck));
  for (const id of mixDecks) if (!populatedDecks.has(id)) mixDecks.delete(id);
  return `<details class="panel mix">
    <summary>Học gộp nhiều bộ thẻ</summary>
    <p class="help">Chọn ít nhất hai bộ thẻ. Mỗi lượt lấy toàn bộ thẻ đã chọn, kể cả thẻ chưa đến hạn. Thứ tự theo tùy chọn bên dưới.</p>
    <div class="mix-options">${data.decks.filter(deck => populatedDecks.has(deck.id)).map(deck =>
      `<label><input type="checkbox" name="mix-deck" value="${deck.id}"${mixDecks.has(deck.id) ? " checked" : ""}> ${escapeText(deck.name)}</label>`
    ).join("")}</div>
    <button class="primary" data-mix-start${mixDecks.size < 2 ? " disabled" : ""}>${mixedSession ? "Bắt đầu lượt mới" : "Bắt đầu học gộp"}</button>
  </details>`;
}

function pendingTestIds() {
  return data.testPending ?? data.cards.filter(card => card.reviews > 0).map(card => card.id);
}

function withPendingCard(id) {
  const pending = pendingTestIds();
  return pending.includes(id) ? pending : [...pending, id];
}

function startMixedSession(test = false) {
  if (!test && mixDecks.size < 2) return;
  const queue = test
    ? [...new Set(pendingTestIds())]
    : data.cards.filter(card => mixDecks.has(card.deck)).map(card => card.id);
  if (!queue.length) return;
  const rank=new Map(data.cards.map((c,i)=>[c.id,i]));
  const ordered=reviewOrder==="random"?shuffle(queue):queue.sort((a,b)=>rank.get(a)-rank.get(b));
  mixedSession = {queue:ordered, total: queue.length, completed: 0, test, missed: 0, answeredIds: new Set(), history:[]};
  regularSession = null;
  currentCardId = null;
  renderReview(true);
}

function nextMixedCard(repeat) {
  if (!mixedSession || !answerShown || !currentCardId) return;
  const {queue, test, answeredIds} = mixedSession;
  const index = queue.indexOf(currentCardId);
  if (index < 0) return;
  const id = currentCardId;
  const hasMore = data.cards.some(card => card.id !== id && queue.includes(card.id));
  const testPending = test ? (!hasMore ? pendingTestIds().filter(cardId => cardId !== id && !answeredIds.has(cardId)) : pendingTestIds()) : withPendingCard(id);
  if (!commit(studioRecord({...data,testPending},[{id,mode:"recall",ok:!repeat,grade:repeat?1:3}],test?"mixed-test":"mixed"))) return;
  if (test) {answeredIds.add(id);if(repeat)mixedSession.missed++;}
  mixedSession.history.push({id,ok:!repeat});
  queue.splice(index, 1);
  if (repeat && !test) queue.push(id);
  if (!repeat) mixedSession.completed++;
  currentCardId = null;
  answerShown = false;
  renderReview(true);
}

function renderReview(focus = false) {
  const cards = filteredCards();
  const isTest = mixedSession?.test;
  const pendingCount = pendingTestIds().length;
  const byCardId = mixedSession ? new Map(data.cards.map(card => [card.id, card])) : null;
  if (!mixedSession && (!regularSession || regularSession.filter !== deckFilter)) {
    regularSession = {filter:deckFilter, ids:new Set(), rated:new Set(), grades:[], history:[], order:[]};
    currentCardId=null; answerShown=false;
  }
  const available = mixedSession
    ? mixedSession.queue.map(id => byCardId.get(id)).filter(Boolean)
    : orderReviewCards(cards,regularSession);
  if (!mixedSession) available.forEach(item=>regularSession.ids.add(item.id));
  const done = mixedSession ? (isTest ? mixedSession.answeredIds.size : mixedSession.completed) : regularSession.rated.size;
  const total = mixedSession ? mixedSession.total : regularSession.ids.size;
  const mixOpen = view.querySelector(".mix")?.open;
  const card = available.find(item => item.id === currentCardId) || available[0];
  const isGrammar = card?.deck === grammarDeck.id;
  if (currentCardId !== card?.id) answerShown = false;
  currentCardId = card?.id ?? null;
  const nextDue = cards.reduce((soonest, item) => Math.min(soonest, item.due), Infinity);
  const empty = cards.length
    ? "Lượt ôn tiếp theo lúc " + new Intl.DateTimeFormat("vi-VN", {dateStyle: "medium", timeStyle: "short"}).format(nextDue) + "."
    : "Thêm một thẻ để bắt đầu học.";
  const activeDeck = card && data.decks.find(d=>d.id === card.deck);
  view.innerHTML = `<div class="study${focusedStudy ? " study-focused" : ""}">
    <div class="study-toolbar"><div><span class="eyebrow">${isTest ? "KIỂM TRA GHI NHỚ" : mixedSession ? "LUYỆN TẬP HỖN HỢP" : "ACTIVE RECALL"}</span><h2>${isTest ? "Kiểm tra lại" : mixedSession ? "Học gộp" : "Ôn tập thẻ"}</h2></div><button class="quiet focus-toggle" data-focus-study aria-pressed="${focusedStudy}">${focusedStudy ? "Hiện tùy chọn" : "Tập trung"}</button></div>
    ${!isTest ? mixedDeckPicker() : ""}
    ${!mixedSession ? `<section class="panel test-panel">
      <p><strong>Kiểm tra lại thẻ đã học</strong><br><span class="help">${pendingCount ? pendingCount + " thẻ đã gộp từ các lượt học" : "Thẻ sẽ được thêm sau khi bạn đánh giá trong lúc học."}</span></p>
      <button class="secondary" data-test-start${pendingCount ? "" : " disabled"}>Kiểm tra lại</button>
    </section>` : ""}
    <div class="study-progress"><div><span>${mixedSession ? (isTest ? "Đã kiểm tra" : "Đã nhớ") : "Thẻ đã đánh giá trong lượt"}</span><strong>${done}/${total}</strong></div>${progressBar(total ? done/total*100 : 0,"Tiến độ lượt học")}</div>
    <div class="section-head study-head">
      ${mixedSession
        ? '<button class="quiet" data-mix-exit>' + (isTest ? "Về ôn tập" : "Kết thúc học gộp") + '</button>'
        : '<select id="review-deck" aria-label="Chọn bộ thẻ ôn tập">' + deckOptions(deckFilter) + '</select>'}
      <span class="help">${isTest ? mixedSession.answeredIds.size + " đã kiểm tra · " + available.length + " còn lại" : mixedSession ? mixedSession.completed + " đã nhớ · " + available.length + " còn lại" : available.length + " thẻ sẵn sàng"}</span>
    </div>
    ${reviewOrderHTML(available.length)}
    ${studyHistoryNav("review")}
    ${card ? `
      <div class="flash-stage${available.length>1 ? " stacked" : ""}"><article class="panel flashcard${isGrammar ? " grammar-card" : ""}${answerShown ? " is-revealed" : ""}" aria-live="polite">
        <div class="flash-meta"><span class="deck-tag">${escapeText(activeDeck?.name || "Flashcard")}</span><span class="face-label">${answerShown ? "MẶT SAU" : "MẶT TRƯỚC"}</span></div>
        ${card.prompt ? '<p class="subtle">' + escapeText(card.prompt) + '</p>' : ""}
        <p class="jp" lang="ja">${escapeText(card.jp)}</p>
        ${answerShown ? `
          ${card.reading ? '<p class="' + (isGrammar ? "grammar-pattern" : "subtle") + '" lang="ja">' + escapeText(card.reading) + '</p>' : ""}
          <p class="meaning">${escapeText(card.vi)}</p>
          ${card.example ? '<p class="example">' + escapeText(card.example) + '</p>' : ""}
        ` : '<p class="subtle">' + (isGrammar ? "Thử điền chỗ trống trước khi xem đáp án." : "Thử nhớ đáp án trước khi lật thẻ.") + '</p>'}
        ${!isGrammar && (!isTest || answerShown) ? `<div class="card-tools">
          <button class="quiet" data-speak="${card.id}">Nghe tiếng Nhật</button>
          ${writableGlyphs(card.jp).length ? '<button class="secondary" data-write="' + card.id + '">Xem cách viết</button>' : ""}
        </div>` : ""}
      </article></div>
      ${answerShown && mixedSession ? '<div class="actions mix-answer"><button class="secondary" data-mix-rate="again">' + (isTest ? "Chưa nhớ" : "Ôn lại cuối lượt") + '</button><button class="primary" data-mix-rate="done">Đã nhớ</button></div>' : answerShown ? '<div class="actions">' + ratings.map((rating, index) => `
        <button class="secondary" data-rate="${index}">${rating}<small>${index < repeatAfterCards.length ? "Sau " + repeatAfterCards[index] + " thẻ" : "Theo lịch ôn chung"}</small></button>`).join("") + '</div>' : '<button id="reveal" class="primary reveal">Hiện đáp án <kbd>Space</kbd></button>'}
    ` : isTest ? `<div class="panel empty"><h2>Kết quả kiểm tra lại</h2><p>Bạn nhớ <strong>${mixedSession.completed}/${mixedSession.answeredIds.size} thẻ</strong>. Còn ${mixedSession.missed} thẻ chưa nhớ.</p></div>` : mixedSession ? '<div class="panel empty"><h2>Bạn đã hoàn thành lượt học gộp</h2><p class="subtle">Bạn có thể bắt đầu lượt mới với bộ đã chọn để luyện thêm.</p></div>' : `<div class="panel empty"><h2>${cards.length ? "Bạn đã ôn xong các thẻ đến hạn" : "Chưa có thẻ trong bộ này"}</h2><p class="subtle">${empty}</p>${regularSession?.grades.length ? reviewSummary(regularSession) : ""}<div class="finish-actions"><a class="secondary" href="#cards">Xem thư viện thẻ</a><a class="primary" href="#practice">Luyện tập thêm</a></div></div>`}
    ${card && mixedSession ? '<p class="help">' + (isTest ? "Tự nhớ trước khi lật. Mỗi thẻ xuất hiện một lần trong bài kiểm tra." : "Kết quả gợi nhớ cập nhật lịch ôn chung. Dùng Space để lật thẻ.") + '</p>' : card ? '<p class="help" style="margin-top:10px">Phím tắt · Space để lật thẻ, 1–4 để đánh giá.</p>' : ""}
  </div>`;
  if (mixOpen && view.querySelector(".mix")) view.querySelector(".mix").open = true;
  if (activeDeck) rememberDeck(activeDeck.id);
  if (focus) view.querySelector(answerShown ? "[data-rate], [data-mix-rate]" : "#reveal")?.focus();
}

function renderRows() {
  const keyword = query.trim().toLocaleLowerCase("vi");
  const cards = filteredCards().filter(card =>
    [card.jp, card.prompt, card.reading, card.vi, card.example].join(" ").toLocaleLowerCase("vi").includes(keyword));
  byId("card-count").textContent = cards.length + " thẻ";
  const names = new Map(data.decks.map(deck => [deck.id, deck.name]));
  byId("card-rows").innerHTML = cards.length ? cards.map(card => `
    <article class="row">
      <div><strong lang="ja">${escapeText(card.jp)}</strong>
        ${card.reading ? ' <span class="subtle" lang="ja">' + escapeText(card.reading) + '</span>' : ""}
        <div>${escapeText(card.vi)}</div><small>${escapeText(names.get(card.deck))}</small>
      </div>
      <div class="row-actions">${card.deck !== grammarDeck.id && writableGlyphs(card.jp).length ? '<button class="quiet" data-write="' + card.id + '">Cách viết</button>' : ""}<button class="quiet" data-edit="${card.id}">Sửa</button><button class="quiet" data-delete="${card.id}">Xóa</button></div>
    </article>`).join("") : '<p class="empty subtle">Không tìm thấy thẻ.</p>';
}

function renderCards() {
  view.innerHTML = `<section class="panel">
    <div class="section-head library-head"><div><span class="eyebrow">QUẢN LÝ BỘ THẺ</span><h2>Kho từ của bạn</h2></div><button class="secondary" data-km-library-study>Học bộ đã lọc →</button></div>
    <div class="filters"><input type="search" id="search" placeholder="Tìm từ, cách đọc hoặc nghĩa…" aria-label="Tìm thẻ" value="${escapeText(query)}">
    <select id="library-deck" aria-label="Lọc theo bộ thẻ">${deckOptions(deckFilter)}</select></div>
    <div class="km-library-tools"><a class="quiet" href="#kanji">Thư mục Kanji</a><button class="quiet" data-km-backup>Nhập thẻ / sao lưu</button></div><p id="card-count" class="help" style="margin-bottom:10px"></p><div class="rows" id="card-rows"></div>
  </section>`;
  renderRows();
}

function render() {
  const active = page();
  if (active !== "practice") practiceSession = null;
  if (active !== "review") { regularSession = null; focusedStudy = false; }
  byId("title").textContent = titles[active];
  byId("date").textContent = new Intl.DateTimeFormat("vi-VN", {weekday:"long", day:"numeric", month:"long"}).format(new Date());
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === active) link.setAttribute("aria-current", "page");
    else if ((active === "learn" || active === "context") && link.dataset.nav === "home" || active === "kanji" && link.dataset.nav === "cards") link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  ({home:kmRenderHome, learn:kmRenderLearn, progress:kmRenderProgress, context:kmRenderContext, settings:kmRenderSettings, classic:renderHome, kanji:renderKanjiFolder, review:renderReview, cards:renderCards, practice:renderPractice, memory:renderMemory, flow:renderLearningFlow, studio:renderStudio})[active]();
  if (["home","learn","progress","context","settings","cards","kanji"].includes(active)) byId("studio-island").hidden=true; else studioIsland();
  renderRecent();
  view.animate?.([{opacity:.72,transform:"translateY(4px)"},{opacity:1,transform:"translateY(0)"}], {duration:studioSettings.motion==="reduce"||matchMedia("(prefers-reduced-motion: reduce)").matches?0:220,easing:"ease-out"});
}

function openEditor(card) {
  editorCardId = card?.id ?? null;
  form.reset();
  byId("editor-title").textContent = card ? "Sửa thẻ" : "Thêm thẻ";
  const selector = byId("card-deck");
  selector.innerHTML = deckOptions(card?.deck || deckFilter, "Chọn bộ thẻ") +
    '<option value="__new">＋ Tạo bộ thẻ mới</option>';
  if (!selector.value) selector.value = data.decks[0]?.id || "__new";
  syncDeckField();
  if (card) for (const field of ["jp", "prompt", "reading", "vi", "example"]) form.elements[field].value = card[field] || "";
  editor.showModal();
  form.elements.jp.focus();
}

function syncDeckField() {
  const isNew = byId("card-deck").value === "__new";
  byId("deck-label").hidden = !isNew;
  form.elements.newDeck.required = isNew;
  const isGrammar = byId("card-deck").value === grammarDeck.id;
  byId("prompt-label").hidden = !isGrammar;
  byId("reading-label").textContent = isGrammar ? "Cấu trúc ngữ pháp" : "Cách đọc";
  byId("meaning-label").textContent = isGrammar ? "Mặt sau · Đáp án và cách dùng" : "Mặt sau · Nghĩa tiếng Việt";
  form.elements.jp.placeholder = isGrammar ? "Ví dụ: 私は学生（　）。" : "Ví dụ: 水";
  form.elements.reading.placeholder = isGrammar ? "Ví dụ: N₁ は N₂ です" : "Ví dụ: みず";
  form.elements.vi.placeholder = isGrammar ? "Ví dụ: Điền です để giới thiệu nghề nghiệp." : "Ví dụ: nước";
}

function reveal() {
  if (!currentCardId || answerShown) return;
  if (!commit(kmTouch(data,[currentCardId]))) return;
  answerShown = true;
  renderReview(true);
}

function rate(index) {
  if (!answerShown || index < 0 || index >= ratings.length) return;
  const card = data.cards.find(item => item.id === currentCardId);
  if (!card) return;
  const now = Date.now();
  const gap = repeatAfterCards[index];
  const updated = {...card, reviews: card.reviews + 1, moriRating: index};
  if (gap) {
    updated.practiceAfter = reviewCount() + 1 + gap;
    updated.due = now;
    if (index === 0) updated.interval = 0;
  } else {
    updated.interval = nextDelay(card, index);
    updated.due = now + updated.interval;
    delete updated.practiceAfter;
  }
  const key = dateKey();
  if (commit(studioRecord({...data, cards: data.cards.map(item => item.id === card.id ? updated : item),
      testPending: withPendingCard(card.id),
      history: {...data.history, [key]: (data.history[key] || 0) + 1}},[{id:card.id,mode:"recall",ok:index>=2,grade:index>=2?index+1:1,legacyRating:index,previousDue:card.due,previousInterval:card.interval}],"flashcard"))) {
    regularSession?.rated.add(card.id);
    regularSession?.grades.push(index);
    regularSession?.history.push({id:card.id,rating:index,ok:index>=2});
    answerShown = false;
    currentCardId = null;
    renderReview(true);
  }
}

function speak(id) {
  const card = data.cards.find(item => item.id === id);
  if (!card || !("speechSynthesis" in window)) {
    showNotice("Trình duyệt này chưa hỗ trợ đọc thành tiếng.");
    return;
  }
  const voice = speechSynthesis.getVoices().find(item => /^ja([-_]|$)/i.test(item.lang));
  const utterance = new SpeechSynthesisUtterance(card.reading || card.jp);
  utterance.lang = "ja-JP";
  if (voice) utterance.voice = voice;
  utterance.onerror = event => {
    if (!["canceled", "interrupted"].includes(event.error)) showNotice("Không phát được âm thanh. Hãy kiểm tra giọng tiếng Nhật trên thiết bị.");
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

view.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const {study, edit, delete: remove, rate: grade, speak: audio, write, mixRate} = button.dataset;
  if (button.dataset.studyHistory) {openStudyHistory(button.dataset.studyHistory);return;}
  if (button.hasAttribute("data-review-shuffle")) {reviewOrderChange("random",true);return;}
  if (button.hasAttribute("data-focus-study")) {
    focusedStudy = !focusedStudy;
    view.querySelector(".study").classList.toggle("study-focused", focusedStudy);
    button.textContent = focusedStudy ? "Hiện tùy chọn" : "Tập trung";
    button.setAttribute("aria-pressed", String(focusedStudy));
  } else if (button.dataset.library !== undefined) {
    deckFilter = button.dataset.library; rememberDeck(deckFilter); query = ""; location.hash = "cards";
  } else if (button.hasAttribute("data-test-start")) startMixedSession(true);
  else if (button.hasAttribute("data-mix-start")) startMixedSession();
  else if (button.hasAttribute("data-mix-exit")) {
    mixedSession = null;
    regularSession = null;
    currentCardId = null;
    answerShown = false;
    renderReview();
  } else if (mixRate) nextMixedCard(mixRate === "again");
  else if (study !== undefined) {
    mixedSession = null;
    regularSession = null;
    deckFilter = study; rememberDeck(study);
    currentCardId = null;
    if (page() === "review") renderReview();
    else location.hash = "review";
  } else if (button.id === "reveal") reveal();
  else if (grade !== undefined) rate(Number(grade));
  else if (audio) speak(audio);
  else if (write) {
    const card = data.cards.find(item => item.id === write);
    if (card) openStrokeGuide(card.jp);
  }
  else if (edit) openEditor(data.cards.find(card => card.id === edit));
  else if (remove) {
    const card = data.cards.find(item => item.id === remove);
    if (card && confirm("Xóa thẻ “" + card.jp + "”?") &&
        commit({...data, cards: data.cards.filter(item => item.id !== remove),
          testPending: pendingTestIds().filter(id => id !== remove)})) { renderRows(); renderRecent(); }
  }
});

view.addEventListener("change", event => {
  if (event.target.id === "review-order") {reviewOrderChange(event.target.value);byId("review-order")?.focus();return;}
  if (event.target.id === "daily-goal") {
    dailyGoal = Number(event.target.value);
    try { localStorage.setItem("kotoba-mori-goal", String(dailyGoal)); } catch {}
    renderHome(); byId("daily-goal").focus(); return;
  }
  if (event.target.name === "mix-deck") {
    if (event.target.checked) mixDecks.add(event.target.value);
    else mixDecks.delete(event.target.value);
    view.querySelector("[data-mix-start]").disabled = mixDecks.size < 2;
    return;
  }
  if (!["review-deck", "library-deck"].includes(event.target.id)) return;
  deckFilter = event.target.value;
  if (page() === "cards") renderRows();
  else {
    regularSession = null;
    currentCardId = null;
    renderReview();
    byId("review-deck").focus();
  }
});

view.addEventListener("input", event => {
  if (event.target.id !== "search") return;
  query = event.target.value;
  renderRows();
});

byId("add-card").onclick = () => openEditor();
byId("close-editor").onclick = () => editor.close();
byId("card-deck").onchange = syncDeckField;
form.onsubmit = event => {
  event.preventDefault();
  const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  if (!values.jp || !values.vi || (values.deck === "__new" && !values.newDeck)) {
    const field = !values.jp ? "jp" : !values.vi ? "vi" : "newDeck";
    form.elements[field].value = "";
    form.elements[field].reportValidity();
    return;
  }
  let decks = data.decks;
  let deck = values.deck;
  if (deck === "__new") {
    deck = studioUuid();
    decks = [...decks, {id: deck, name: values.newDeck, icon: "語", description: ""}];
  }
  const old = data.cards.find(card => card.id === editorCardId);
  const base = old || {id: studioUuid(), due: 0, interval: 0, reviews: 0};
  const card = {...base, deck, jp: values.jp, vi: values.vi, reading: values.reading, example: values.example};
  if (values.prompt && deck === grammarDeck.id) card.prompt = values.prompt;
  else delete card.prompt;
  const cards = old ? data.cards.map(item => item.id === old.id ? card : item) : [...data.cards, card];
  if (commit({...data, cards, decks})) {
    editor.close();
    render();
    showNotice(old ? "Đã cập nhật thẻ." : "Đã thêm thẻ.");
  }
};

byId("export").onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:"application/json"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "kotoba-mori-" + dateKey() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
byId("import").onclick = () => byId("import-file").click();
byId("import-file").onchange = async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  let backup;
  try { backup = parseBackup(await file.text()); }
  catch { showNotice("Tệp này không phải bản sao hợp lệ của Kotoba Mori."); return; }
  if (confirm("Khôi phục bản sao sẽ thay thế các bộ thẻ và tiến độ hiện có trên trình duyệt này. Tiếp tục?") && commit(backup)) {
    deckFilter = "";
    mixedSession = null;
    regularSession = null;
    mixDecks.clear();
    practiceSession = null; memoryDeck = ""; memoryFilter = "all"; practiceDeck = ""; flowPicker = false; flowSelection.clear();
    query = "";
    currentCardId = null;
    answerShown = false;
    render();
    showNotice("Đã khôi phục bộ thẻ và tiến độ.");
  }
};
byId("history-older").onclick=()=>moveStudyHistory(-1);
byId("history-newer").onclick=()=>moveStudyHistory(1);
byId("history-close").onclick=()=>byId("study-history-dialog").close();
byId("study-history-face").onclick=e=>{const b=e.target.closest("[data-history-audio]");if(b)speak(b.dataset.historyAudio);};
byId("study-history-dialog").addEventListener("close",()=>{studyHistory=null;view.querySelector("[data-study-history]:not(:disabled)")?.focus();});
window.addEventListener("hashchange",()=>{if(byId("study-history-dialog").open)byId("study-history-dialog").close();});
document.addEventListener("keydown", e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest("input,textarea,select")||e.isComposing)return;
  if(byId("study-history-dialog").open&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();moveStudyHistory(e.key==="ArrowLeft"?-1:1);return;}
  if(e.key==="ArrowLeft"&&!document.querySelector("dialog[open]")){const b=view.querySelector("[data-study-history]:not(:disabled)");if(b){e.preventDefault();b.click();}}
});
document.addEventListener("keydown", event => {
  if (page() !== "review"||byId("study-history-dialog").open || editor.open || strokeDialog.open || byId("search-dialog").open || byId("memory-dialog").open || event.repeat || event.altKey || event.ctrlKey ||
      event.metaKey || event.target.closest("input,textarea,select")) return;
  if (event.code === "Space" && !answerShown && currentCardId &&
      (event.target === document.body || event.target.id === "reveal")) {
    event.preventDefault();
    reveal();
  } else if (!mixedSession && /^[1-4]$/.test(event.key) && answerShown) rate(Number(event.key) - 1);
});
window.addEventListener("hashchange", studioTransitionRender);
window.addEventListener("storage", event => {
  if (event.key !== storageKey || !event.newValue) return;
  try {
    data = parseBackup(event.newValue);
    if (!data.decks.some(deck => deck.id === deckFilter)) deckFilter = "";
    render();
  } catch { showNotice("Không đọc được cập nhật từ tab khác."); }
});
setInterval(() => {
  if (page() === "review" && !mixedSession && !byId("study-history-dialog").open && !editor.open && !strokeDialog.open && !byId("search-dialog").open && !byId("memory-dialog").open && !currentCardId && readyCards(filteredCards()).length) renderReview();
}, 5000);
setupMori();
setupLearningFlow();
setupStudio();
kmSetup();
render();
