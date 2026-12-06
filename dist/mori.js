/* Kotoba Mori v8: local practice, recall map and navigation. */
"use strict";
let practiceSession = null, practiceDeck = "", practiceMode = "smart", practiceLength = 20;
let memoryDeck = "", memoryFilter = "all", recentDecks = [];
let searchIndex = 0, searchItems = [];
const modes = [
  ["smart","✦","Luyện thông minh","Ưu tiên thẻ yếu, ôn xen kẽ"],
  ["choice","◉","Trắc nghiệm","Nhìn tiếng Nhật, chọn nghĩa"],
  ["reverse","↔","Nhớ ngược","Nhìn nghĩa, chọn tiếng Nhật"],
  ["typing","あ","Tự gõ đáp án","Nhập chữ Nhật hoặc cách đọc"],
  ["match","▦","Ghép cặp","Nối từ và nghĩa tương ứng"],
  ["grammar","文","Ngữ pháp","Điền chỗ trống bằng lựa chọn"],
  ["listen","♪","Luyện nghe","Nghe và chọn nghĩa (cần giọng Nhật)"]
];
const states = [
  ["new","Chưa học"],["weak","Cần ôn lại"],["growing","Đang củng cố"],["strong","Nhớ tốt"]
];
function validMoriPractice(p) {
  return p && typeof p === "object" && !Array.isArray(p) && Number.isSafeInteger(p.attempts) && p.attempts >= 1 && Number.isSafeInteger(p.correct) && p.correct >= 0 && p.correct <= p.attempts && Number.isSafeInteger(p.streak) && p.streak >= 0 && p.streak <= p.correct && typeof p.lastCorrect === "boolean" && (!p.lastCorrect ? p.streak === 0 : p.streak > 0);
}
function memoryState(c) {
  const p = c.moriPractice;
  if (p) {
    if (!p.lastCorrect) return "weak";
    if (c.practiceAfter !== undefined) return "weak";
    return p.streak >= 2 && p.correct/p.attempts >= .75 ? "strong" : "growing";
  }
  if (!c.reviews) return "new";
  if (c.practiceAfter !== undefined || c.interval === 0) return "weak";
  return c.interval >= 4*day ? "strong" : "growing";
}
function stateLabel(s) { return states.find(x=>x[0]===s)?.[1] || s; }
function countsFor(cards) { const result = {new:0,weak:0,growing:0,strong:0}; cards.forEach(c=>result[memoryState(c)]++); return result; }
function shuffle(items) { const a = [...items]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function normalizeAnswer(t) {return String(t).normalize("NFKC").trim().toLocaleLowerCase("ja").replace(/\s+/g,"");}
function grammarAnswer(c) { return c.deck===grammarDeck.id && /[（(]\s*[）)]/.test(c.jp) ? c.vi.match(/^Điền\s+([ぁ-ゖァ-ヺ一-龯ー]+)\s*[。.]/u)?.[1] || "" : ""; }
function modeEligible(c, mode) {
  if (mode === "grammar") return !!grammarAnswer(c);
  if (mode === "smart") return c.deck !== grammarDeck.id || !!grammarAnswer(c);
  return c.deck !== grammarDeck.id;
}
function japaneseVoice() {return "speechSynthesis" in window ? speechSynthesis.getVoices().find(v=>/^ja([-_]|$)/i.test(v.lang)) : undefined;}
function practicePool(mode=practiceMode) { return data.cards.filter(c=>(!practiceDeck || c.deck===practiceDeck) && modeEligible(c,mode)); }
function totalQuiz() { return data.cards.reduce((a,c)=>({attempts:a.attempts+(c.moriPractice?.attempts||0),correct:a.correct+(c.moriPractice?.correct||0)}),{attempts:0,correct:0}); }
function recordPractice(results) {
  const map = new Map(results.map(r=>[r.id,r.ok]));
  const cards = data.cards.map(c=>{
    if(!map.has(c.id)) return c;
    const p=c.moriPractice || {attempts:0,correct:0,streak:0}; const ok=map.get(c.id);
    return {...c,moriPractice:{attempts:p.attempts+1,correct:p.correct+Number(ok),streak:ok?p.streak+1:0,lastCorrect:ok}};
  });
  return commit(studioRecord({...data,cards},results,"practice"));
}
function smartQueue(pool,n) {
  const order=["weak","growing","strong"]; const q=[];
  const caps=[Math.round(n*.5),Math.round(n*.3),n-Math.round(n*.5)-Math.round(n*.3)];
  order.forEach((s,i)=>q.push(...shuffle(pool.filter(c=>memoryState(c)===s)).slice(0,caps[i])));
  const ids=new Set(q.map(c=>c.id));
  for(const s of ["weak","growing","new","strong"]) for(const item of shuffle(pool.filter(c=>memoryState(c)===s && !ids.has(c.id)))) {if(q.length>=n)break; q.push(item);ids.add(item.id);}
  return shuffle(q).slice(0,n);
}
function answerFor(c,mode) {return mode==="reverse" ? c.jp : mode==="grammar" ? grammarAnswer(c) : c.vi;}
function makeQuestion(c,mode) {
  if(mode==="smart")return studioTask(c,studioMode(c));
  if(mode==="typing") return {id:c.id,mode,options:[]};
  const correct=answerFor(c,mode); const options=[correct], used=new Set([normalizeAnswer(correct)]);
  // Prefer distractors from the same deck and of the same card type.
  const pool=data.cards.filter(x=>x.id!==c.id && modeEligible(x,mode));
  for(const x of [...shuffle(pool.filter(x=>x.deck===c.deck)),...shuffle(pool.filter(x=>x.deck!==c.deck))]) {
    const t=answerFor(x,mode); const key=normalizeAnswer(t);
    if(t && !used.has(key)){options.push(t);used.add(key);}
    if(options.length===4)break;
  }
  if(options.length<2) return {id:c.id,mode:c.deck===grammarDeck.id?"grammar-text":"typing",options:[]};
  return {id:c.id,mode,options:shuffle(options)};
}
function startPractice(ids=null,mode=practiceMode) {
  if(mode==="listen" && !japaneseVoice()){showNotice("Chưa có giọng tiếng Nhật. Hãy cài giọng ja-JP hoặc chọn chế độ khác.");return;}
  const pool=(ids ? ids.map(id=>data.cards.find(c=>c.id===id)).filter(Boolean) : practicePool(mode)).filter(c=>modeEligible(c,mode));
  if(!pool.length){showNotice("Không có thẻ phù hợp với chế độ đã chọn.");return;}
  let selected=ids ? shuffle(pool) : mode==="smart" ? smartQueue(pool,practiceLength) : shuffle(pool).slice(0,practiceLength);
  if(mode==="match") { // Avoid ambiguous pairs within a round; duplicate values go to separate rounds.
    const remaining=[...selected], batches=[];
    while(remaining.length){const batch=[],front=new Set(),back=new Set(); for(let i=0;i<remaining.length && batch.length<4;){const c=remaining[i], f=normalizeAnswer(c.jp),b=normalizeAnswer(c.vi);if(front.has(f)||back.has(b)){i++;continue;}batch.push(c);front.add(f);back.add(b);remaining.splice(i,1);}batches.push(batch.map(c=>c.id));}
    practiceSession={mode,queue:selected.map(c=>c.id),batches,round:0,results:[],pair:null};
  } else practiceSession={mode,queue:selected.map(c=>c.id),questions:selected.map(c=>makeQuestion(c,mode)),index:0,results:[],feedback:null};
  if(practiceDeck)rememberDeck(practiceDeck);
  if(page()!=="practice")location.hash="practice";else renderPractice();
}
function renderPractice() {
  if(practiceDeck&&!data.decks.some(d=>d.id===practiceDeck))practiceDeck="";
  if(practiceSession){renderPracticeSession();return;}
  const pool=practicePool();const stats=totalQuiz();const c=countsFor(pool);const n=Math.min(practiceLength,pool.length);
  view.innerHTML=`<section class="practice-hero"><div><span class="eyebrow">ACTIVE RECALL · PRACTICE LAB</span><h2>Nhớ bằng cách<br>tự tìm đáp án.</h2><p>Đổi cách học, nhận phản hồi ngay và tập trung vào những thẻ còn yếu.</p></div><div class="practice-motif" aria-hidden="true"><span>思</span><span>✓</span><span>考</span></div></section>
  <div class="practice-layout"><section class="panel practice-setup"><div class="section-head"><div><span class="eyebrow">01 · CHỌN CÁCH HỌC</span><h3>Chế độ luyện tập</h3></div></div><div class="mode-grid">${modes.map(([id,icon,label,desc])=>`<button class="mode-tile${practiceMode===id?" selected":""}" data-mode="${id}" aria-pressed="${practiceMode===id}"><span class="mode-icon" aria-hidden="true">${icon}</span><span><strong>${label}</strong><small>${desc}</small></span><i aria-hidden="true"></i></button>`).join("")}</div></section>
  <section class="panel practice-settings"><span class="eyebrow">02 · TÙY CHỈNH</span><h3>Phiên của bạn</h3><label>Bộ thẻ<select id="practice-deck">${deckOptions(practiceDeck)}</select></label><label>Số thẻ<select id="practice-length">${[10,20,30,50].map(x=>`<option value="${x}"${x===practiceLength?" selected":""}>${x} thẻ</option>`).join("")}</select></label><div class="practice-pool"><strong>${n}</strong><span>thẻ phù hợp trong phiên<br><small>${pool.length} thẻ có thể luyện</small></span></div>${practiceMode==="smart"?`<p class="help">Mục tiêu: 50% cần ôn, 30% đang củng cố, 20% nhớ tốt. Nếu thiếu, dùng các nhóm còn lại. Có ${c.weak} thẻ cần ôn trong bộ đã chọn.</p>`:practiceMode==="listen"?`<p class="help">${japaneseVoice()?"Đã tìm thấy giọng tiếng Nhật.":"Chưa phát hiện giọng Nhật trên trình duyệt. Cài giọng Nhật hoặc chọn chế độ khác."} Phát âm phụ thuộc thiết bị.</p>`:practiceMode==="grammar"?'<p class="help">Chỉ dùng thẻ có chỗ trống và đáp án Nhật rõ ràng, không tự suy diễn từ lời giải.</p>':practiceMode==="typing"?'<p class="help">Chấp nhận nguyên văn mặt trước hoặc cách đọc đã lưu. Dùng bàn phím tiếng Nhật nếu cần.</p>':""}<button class="primary start-practice" data-practice-start ${!n||practiceMode==="listen"&&!japaneseVoice()?"disabled":""}>Bắt đầu luyện <span>→</span></button><p class="help">Không thay đổi lịch ôn Flashcard.</p></section></div>
  <section class="panel practice-history"><div><span class="eyebrow">KẾT QUẢ CỦA BẠN</span><h3>Tiến bộ qua từng lần thử</h3></div><div><strong>${stats.attempts}</strong><span>Lượt trả lời</span></div><div><strong>${stats.attempts?Math.round(stats.correct/stats.attempts*100)+"%":"—"}</strong><span>Độ chính xác</span></div><a class="secondary" href="#memory">Xem bản đồ →</a></section>`;
}
function sessionHeader(s,done) {return `<div class="session-header"><div><span class="eyebrow">PHÒNG LUYỆN TẬP</span><h2>${modes.find(x=>x[0]===s.mode)[2]}</h2></div><button class="quiet" data-practice-exit>Kết thúc</button></div><div class="study-progress"><div><span>Tiến độ phiên</span><strong>${done}/${s.queue.length}</strong></div>${progressBar(done/s.queue.length*100,"Tiến độ luyện tập")}</div>${studyHistoryNav("practice")}`;}
function renderPracticeSession() {
  const s=practiceSession;
  if(s.mode==="match"){renderMatch();return;}
  if(s.index>=s.questions.length){renderPracticeFinish();return;}
  const q=s.questions[s.index], c=data.cards.find(x=>x.id===q.id);
  if(!c){s.index++;renderPracticeSession();return;}
  const f=s.feedback, mode=q.mode, grammar=mode.startsWith("grammar");
  const prompts={reading:"Nhập cách đọc (kana) đã lưu",production:"Nhập chữ Nhật đúng như mặt trước", "meaning-text":"Nhập nguyên văn nghĩa đã lưu",choice:"Từ này có nghĩa là gì?",reverse:"Chọn từ tiếng Nhật tương ứng",typing:"Nhập từ tiếng Nhật hoặc cách đọc",grammar:"Điền phần còn thiếu", "grammar-text":"Nhập phần còn thiếu",listen:"Nghe và chọn nghĩa đúng"};
  const front=["reverse","typing","production"].includes(mode)?c.vi:mode==="listen"?"":c.jp;
  const expected=q.accepted?q.accepted.join(" / "):grammar?grammarAnswer(c):mode==="typing"?[c.jp,c.reading].filter(Boolean).join(" / "):answerFor(c,mode);
  view.innerHTML=`<div class="practice-session">${sessionHeader(s,s.index+Number(!!f))}<article class="panel question-card"><div class="flash-meta"><span class="deck-tag">${escapeText(data.decks.find(d=>d.id===c.deck)?.name||"Thẻ")}</span><span class="face-label">CÂU ${s.index+1}</span></div><p class="subtle">${prompts[mode]}</p>${mode==="listen"?`<button class="listen-button" data-quiz-speak="${c.id}" aria-label="Nghe tiếng Nhật">♪</button>`:`<div class="question-front${grammar||["typing","reverse","production"].includes(mode)?" question-long":""}" lang="${["typing","reverse","production"].includes(mode)?"vi":"ja"}">${escapeText(front)}</div>`}${grammar&&c.prompt?`<p class="help">${escapeText(c.prompt)}</p>`:""}</article>
  ${q.options.length?`<div class="quiz-options">${q.options.map((o,i)=>`<button class="quiz-option${f&&(q.accepted||[expected]).some(a=>normalizeAnswer(o)===normalizeAnswer(a))?" correct":""}${f&&f.selected===o&&!f.ok?" wrong":""}" data-option="${i}" ${f?"disabled":""}><span class="option-key">${"ABCD"[i]}</span><span>${escapeText(o)}</span>${f&&(q.accepted||[expected]).some(a=>normalizeAnswer(o)===normalizeAnswer(a))?"<b>✓</b>":f&&f.selected===o&&!f.ok?"<b>×</b>":""}</button>`).join("")}</div>`:`<form id="typing-form" class="typing-form"><input id="typing-answer" lang="ja" aria-label="Nhập đáp án" autocomplete="off" required placeholder="Nhập đáp án tiếng Nhật…" value="${escapeText(f?.selected||"")}" ${f?"disabled":""}><button class="primary" type="submit" ${f?"disabled":""}>Kiểm tra</button></form>`}
  ${f?`<section class="quiz-feedback ${f.ok?"correct":"wrong"}" role="status"><span class="feedback-icon">${f.ok?"✓":"!"}</span><div><strong>${f.ok?"Chính xác!":"Chưa chính xác"}</strong><p>Đáp án: <b>${escapeText(expected)}</b></p>${grammar?`<p>${escapeText(c.vi)}</p>`:`<p>${escapeText(c.jp)}${c.reading?" · "+escapeText(c.reading):""} — ${escapeText(c.vi)}</p>`}</div></section><button class="primary next-question" data-practice-next>${s.index+1===s.questions.length?"Xem kết quả":"Câu tiếp theo"} →</button>`:`<button class="quiet skip-question" data-practice-skip>Chưa nhớ · xem đáp án</button>`}</div>`;
}
function gradePractice(selected,skip=false){
  const s=practiceSession;if(!s||s.feedback||s.mode==="match")return;
  const q=s.questions[s.index],c=data.cards.find(x=>x.id===q.id);if(!c)return;
  const accepted=q.accepted|| (q.mode==="typing"?[c.jp,c.reading].filter(Boolean):[q.mode==="grammar-text"?grammarAnswer(c):answerFor(c,q.mode)]);
  const ok=!skip && accepted.some(x=>normalizeAnswer(x)===normalizeAnswer(selected));
  if(!recordPractice([{id:c.id,ok,mode:q.mode,selected}]))return;
  s.results.push({id:c.id,ok,selected:String(selected),mode:q.mode});s.feedback={selected,ok};renderPracticeSession();view.querySelector("[data-practice-next]")?.focus();
}
function renderMatch(){
  const s=practiceSession;if(s.round>=s.batches.length){renderPracticeFinish();return;}
  if(!s.pair){const ids=s.batches[s.round];s.pair={left:shuffle(ids),right:shuffle(ids),matched:new Set(),missed:new Set(),selected:null,wrong:null};}
  const p=s.pair;const card=id=>data.cards.find(c=>c.id===id);const complete=p.matched.size===p.left.length;
  view.innerHTML=`<div class="practice-session">${sessionHeader(s,s.results.length)}<section class="panel match-board"><span class="eyebrow">VÒNG ${s.round+1}/${s.batches.length}</span><h3>Ghép từ với nghĩa</h3><p class="help">Chọn một từ bên trái rồi chọn nghĩa bên phải. Mỗi cặp được tính đúng nếu không ghép sai trước đó.</p><div class="match-columns"><div><span class="eyebrow">TIẾNG NHẬT</span>${p.left.map(id=>`<button class="match-item ${p.matched.has(id)?"matched":p.selected===id?"selected":""}" data-match-left="${id}" ${p.matched.has(id)?"disabled":""} lang="ja">${escapeText(card(id)?.jp||"")}${p.matched.has(id)?" ✓":""}</button>`).join("")}</div><div><span class="eyebrow">NGHĨA</span>${p.right.map(id=>`<button class="match-item ${p.matched.has(id)?"matched":p.wrong===id?"wrong":""}" data-match-right="${id}" ${p.matched.has(id)||!p.selected?"disabled":""}>${escapeText(card(id)?.vi||"")}${p.matched.has(id)?" ✓":""}</button>`).join("")}</div></div><p class="match-status" role="status">${complete?"Đã ghép hết các cặp!":p.wrong?"Chưa đúng, thử ghép lại.":p.selected?"Chọn nghĩa ở cột bên phải.":"Chọn một từ ở cột bên trái."}</p>${complete?'<button class="primary next-question" data-match-next>Tiếp tục →</button>':""}</section></div>`;
}
function matchPick(id){const s=practiceSession,p=s?.pair;if(!p?.selected||p.matched.has(id))return; if(id!==p.selected){p.missed.add(p.selected);p.wrong=id;p.lastWrong={...(p.lastWrong||{}),[p.selected]:id};renderMatch();return;}const ok=!p.missed.has(id);if(!recordPractice([{id,ok,mode:"match",wrongId:p.lastWrong?.[id]}]))return;p.matched.add(id);s.results.push({id,ok,mode:"match"});p.selected=null;p.wrong=null;renderMatch();}
function renderPracticeFinish(){const s=practiceSession;if(!s.logged&&commit(studioAppendSession(data,"practice",s.results)))s.logged=true;const good=s.results.filter(r=>r.ok).length,wrong=s.results.filter(r=>!r.ok);const percent=s.results.length?Math.round(good/s.results.length*100):0;view.innerHTML=`<section class="panel session-finish"><span class="finish-spark" aria-hidden="true">✧</span><span class="eyebrow">SESSION COMPLETE</span><h2>Hoàn thành phiên luyện!</h2>${studyHistoryNav("practice")}<p>Mỗi lần nhớ lại là một bước tiến.</p><div class="finish-ring" style="--progress:${percent}%"><div><strong>${percent}%</strong><small>chính xác</small></div></div><div class="finish-stats"><div><strong>${s.results.length}</strong><span>Đã làm</span></div><div><strong>${good}</strong><span>Trả lời đúng</span></div><div><strong>${wrong.length}</strong><span>Cần ôn lại</span></div></div>${wrong.length?`<div class="missed-list"><h3>Những thẻ cần luyện lại</h3>${wrong.map(r=>{const c=data.cards.find(x=>x.id===r.id);return c?`<div><strong lang="ja">${escapeText(c.jp)}</strong><span>${escapeText(c.vi)}</span></div>`:"";}).join("")}</div>`:""}<div class="finish-actions">${wrong.length?'<button class="primary" data-practice-retry>Làm lại câu sai →</button>':""}<button class="secondary" data-practice-exit>Phiên mới</button><a class="quiet" href="#memory">Bản đồ nhớ</a></div><p class="help">Kết quả đã lưu trên thiết bị. Câu sai cập nhật lịch ôn chung; câu nhận diện đúng không kéo dài lịch.</p></section>`;}
function reviewSummary(s){const good=s.grades.filter(x=>x>=2).length;return `<div class="finish-stats review-finish"><div><strong>${s.rated.size}</strong><span>Thẻ đã đánh giá</span></div><div><strong>${s.grades.length}</strong><span>Lượt đánh giá</span></div><div><strong>${good}</strong><span>Lượt Nhớ / Dễ</span></div></div>`;}
function renderMemory(){
  if(memoryDeck&&!data.decks.some(d=>d.id===memoryDeck))memoryDeck="";
  const pool=data.cards.filter(c=>!memoryDeck||c.deck===memoryDeck);const counts=countsFor(pool);const cards=pool.filter(c=>memoryFilter==="all"||memoryState(c)===memoryFilter);
  view.innerHTML=`<section class="panel map-intro"><div><span class="eyebrow">MEMORY MAP</span><h2>Khu vườn trí nhớ</h2><p>Mỗi ô là một thẻ. Màu sắc phản ánh đánh giá ôn tập và kết quả luyện gần đây, không phải phép đo chắc chắn về trí nhớ.</p></div><div class="map-summary"><strong>${counts.strong}<small> / ${pool.length}</small></strong><span>thẻ có dấu hiệu nhớ tốt</span></div></section><div class="memory-stat-grid">${states.map(([id,label])=>`<button class="panel memory-stat ${memoryFilter===id?" active":""}" data-memory-filter="${id}"><i class="state-dot ${id}"></i><strong>${counts[id]}</strong><span>${label}</span></button>`).join("")}</div><section class="panel memory-panel"><div class="section-head"><div><span class="eyebrow">THƯ VIỆN TRÍ NHỚ</span><h3>${escapeText(memoryDeck?data.decks.find(d=>d.id===memoryDeck)?.name||"Bộ thẻ":"Tất cả thẻ")}</h3></div><select id="memory-deck" aria-label="Chọn bộ thẻ">${deckOptions(memoryDeck)}</select></div><div class="memory-toolbar"><div class="filter-pills"><button class="quiet ${memoryFilter==="all"?"active":""}" data-memory-filter="all">Tất cả ${pool.length}</button>${states.map(([id,label])=>`<button class="quiet ${memoryFilter===id?"active":""}" data-memory-filter="${id}">${label}</button>`).join("")}</div><button class="secondary" data-memory-practice ${!cards.length?"disabled":""}>Luyện ${memoryFilter==="all"?"nhóm này":stateLabel(memoryFilter).toLowerCase()} →</button></div><div class="memory-grid">${cards.map(c=>`<button class="memory-cell ${memoryState(c)}" data-memory-card="${c.id}" title="${escapeText(c.jp+" · "+stateLabel(memoryState(c)))}" aria-label="${escapeText(c.jp+" · "+stateLabel(memoryState(c)))}"><span lang="ja">${escapeText(c.jp)}</span></button>`).join("")||'<p class="subtle">Không có thẻ trong nhóm này.</p>'}</div><p class="help">${cards.length} thẻ · Chạm vào một ô để xem chi tiết.</p><details class="map-method"><summary>Cách xác định màu</summary><p>Đỏ: câu gần nhất sai hoặc thẻ đang chờ ôn sau vài lượt. Xanh đậm: đúng ít nhất 2 lượt liên tiếp và độ chính xác từ 75% (hoặc chưa có quiz nhưng lịch ôn từ 4 ngày trở lên). Xanh nhạt: đã học hoặc trả lời đúng nhưng chưa đủ dấu hiệu nhớ tốt. Xám: chưa có dữ liệu đánh giá hoặc quiz. Các mức có thể thay đổi khi luyện thêm.</p></details></section>`;
}
function treeSvg(seen,total){const fraction=total?seen/total:0;const colors=["#a9c6a0","#7ca488","#49795a","#365f48"];const color=colors[Math.min(3,Math.floor(fraction*4))];const scale=.6+.4*fraction;return `<svg viewBox="0 0 90 92" role="img" aria-label="${seen}/${total} thẻ đã học"><ellipse cx="45" cy="82" rx="33" ry="6" fill="currentColor" opacity=".09"/><path d="M45 78v-26" stroke="#99794e" stroke-width="5" stroke-linecap="round"/>${fraction?`<g transform="translate(${45*(1-scale)} ${75*(1-scale)}) scale(${scale})"><path d="M45 10 12 59h16L18 71h54L62 59h16Z" fill="${color}"/><path d="M45 22 23 55h44Z" fill="#e6efd8" opacity=".2"/></g>`:'<path d="M45 64q-24-2-23-21 21 0 23 21m0-6q2-22 22-24-1 19-22 24" fill="#a3bda0"/><path d="M45 75V48" stroke="#819d7e" stroke-width="2"/>'}</svg>`;}
function forestPanel(){const seen=data.cards.filter(c=>c.reviews>0||c.moriPractice).length;return `<section class="panel forest-panel"><div class="section-head"><div><span class="eyebrow">ことばの森 · KOTOBA MORI</span><h3>Khu rừng từ vựng</h3><p class="help">${seen} lá · mỗi lá là một thẻ đã từng học hoặc luyện. Cây lớn hơn khi bạn học thêm thẻ trong bộ.</p></div><span class="forest-count">${data.decks.length} khu</span></div><div class="forest-grid">${data.decks.map(d=>{const pool=data.cards.filter(c=>c.deck===d.id),n=pool.filter(c=>c.reviews>0||c.moriPractice).length;return `<button class="tree-tile" data-forest-deck="${d.id}">${treeSvg(n,pool.length)}<strong>${escapeText(d.name)}</strong><small>${n}/${pool.length} lá</small></button>`;}).join("")}</div></section>`;}
function moriHomePanel(){const c=countsFor(data.cards),stats=totalQuiz();return `<section class="mori-home-grid"><a class="panel home-shortcut" href="#practice"><span class="shortcut-symbol">✦</span><div><span class="eyebrow">PRACTICE LAB</span><h3>Luyện tập thông minh</h3><p>${c.weak?c.weak+" thẻ cần ôn lại":"Bắt đầu một phiên luyện mới"} · ${stats.attempts} lượt quiz</p></div><span class="shortcut-arrow">→</span></a><a class="panel home-shortcut" href="#memory"><span class="shortcut-symbol map-symbol">▦</span><div><span class="eyebrow">MEMORY MAP</span><h3>Bản đồ trí nhớ</h3><div class="memory-strip">${states.map(([s])=>`<span class="${s}" style="flex:${c[s]}"></span>`).join("")}</div><p>${c.strong} thẻ có dấu hiệu nhớ tốt</p></div><span class="shortcut-arrow">→</span></a></section>`;}
function showMemoryCard(id){const c=data.cards.find(x=>x.id===id);if(!c)return;const p=c.moriPractice;byId("memory-detail").innerHTML=`<div class="detail-glyph" lang="ja">${escapeText(c.jp)}</div><p class="detail-reading">${escapeText(c.reading)}</p><p class="detail-meaning">${escapeText(c.vi)}</p>${c.example?`<p class="detail-example">${escapeText(c.example)}</p>`:""}<div class="detail-stats"><span class="state-dot ${memoryState(c)}"></span><strong>${stateLabel(memoryState(c))}</strong><span>${p?`${p.correct}/${p.attempts} đúng trong quiz`:"Chưa có kết quả quiz"}</span><span>${c.reviews} lượt đánh giá ôn</span></div>${studioBars(c)}${[...c.jp].some(ch=>strokeData[ch])&&c.deck!==grammarDeck.id?`<div class="studio-actions"><button class="quiet" data-studio-writing-open="${id}">Tập viết và tự đánh giá</button></div>`:""}<div class="finish-actions"><button class="primary" data-detail-practice="${id}" ${!modeEligible(c,"smart")?"disabled":""}>Luyện thẻ này</button><button class="secondary" data-detail-edit="${id}">Sửa thẻ</button></div>`;byId("memory-dialog").showModal();}
function rememberDeck(id){if(!id||!data.decks.some(d=>d.id===id)||recentDecks[0]===id)return;recentDecks=[id,...recentDecks.filter(x=>x!==id)].slice(0,3);try{localStorage.setItem("kotoba-mori-recent",JSON.stringify(recentDecks));}catch{}renderRecent();}
function renderRecent(){const el=byId("recent-decks");if(!el)return;const recent=recentDecks.map(id=>data.decks.find(d=>d.id===id)).filter(Boolean);el.innerHTML=recent.length?`<div class="nav-caption">VỪA TRUY CẬP</div>${recent.map(d=>`<button class="recent-link" data-recent="${d.id}"><span lang="ja">${escapeText(d.icon)}</span><span>${escapeText(d.name)}</span></button>`).join("")}`:"";}
function searchText(t){return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d");}
function renderQuick(reset=true){const q=searchText(byId("quick-query").value.trim());const deckNames=new Map(data.decks.map(d=>[d.id,d.name]));const items=[...data.decks.map(d=>({kind:"deck",id:d.id,title:d.name,sub:`${data.cards.filter(c=>c.deck===d.id).length} thẻ`,icon:d.icon,text:d.name+" "+d.description})),...data.cards.map(c=>({kind:"card",id:c.id,title:c.jp,sub:[c.reading,c.vi,deckNames.get(c.deck)].filter(Boolean).join(" · "),icon:"字",text:[c.jp,c.reading,c.vi,c.prompt,c.example,deckNames.get(c.deck)].join(" ")}))];searchItems=q?items.filter(i=>searchText(i.text).includes(q)).sort((a,b)=>Number(!searchText(a.title).startsWith(q))-Number(!searchText(b.title).startsWith(q))).slice(0,25):items.filter(i=>i.kind==="deck").slice(0,12);if(reset)searchIndex=0;byId("quick-results").innerHTML=searchItems.length?searchItems.map((i,n)=>`<button class="search-result${n===searchIndex?" highlighted":""}" data-search-index="${n}"><span class="search-result-icon">${escapeText(i.icon)}</span><span><strong>${escapeText(i.title)}</strong><small>${escapeText(i.sub)}</small></span><span aria-hidden="true">↵</span></button>`).join(""):'<p class="empty subtle">Không tìm thấy kết quả.</p>';}
function openQuick(){if(editor.open||strokeDialog.open||byId("memory-dialog").open||byId("study-history-dialog").open)return;const d=byId("search-dialog");if(!d.open)d.showModal();byId("quick-query").value="";renderQuick();byId("quick-query").focus();}
function chooseQuick(i){const item=searchItems[i];if(!item)return;byId("search-dialog").close();if(item.kind==="card"){showMemoryCard(item.id);return;}deckFilter=item.id;query="";rememberDeck(item.id);if(page()==="cards")renderCards();else location.hash="cards";}
function setupMori(){
  try{const r=JSON.parse(localStorage.getItem("kotoba-mori-recent")||"[]");if(Array.isArray(r))recentDecks=r.filter(x=>typeof x==="string").slice(0,3);document.body.classList.toggle("sidebar-collapsed",localStorage.getItem("kotoba-mori-sidebar")==="1");}catch{}
  const syncSidebar=()=>{const collapsed=document.body.classList.contains("sidebar-collapsed");byId("sidebar-toggle").textContent=collapsed?"›":"‹";byId("sidebar-toggle").setAttribute("aria-expanded",String(!collapsed));byId("sidebar-toggle").setAttribute("aria-label",collapsed?"Mở rộng thanh bên":"Thu gọn thanh bên");};syncSidebar();
  document.querySelectorAll(".sidebar nav a,.side-action,#quick-search").forEach(e=>{const t=e.textContent.trim();e.title=t;e.setAttribute("aria-label",t);});
  byId("sidebar-toggle").onclick=()=>{document.body.classList.toggle("sidebar-collapsed");syncSidebar();try{localStorage.setItem("kotoba-mori-sidebar",document.body.classList.contains("sidebar-collapsed")?"1":"0");}catch{}};
  byId("quick-search").onclick=openQuick;byId("close-search").onclick=()=>byId("search-dialog").close();byId("quick-query").oninput=()=>renderQuick();byId("quick-results").onclick=e=>{const b=e.target.closest("[data-search-index]");if(b)chooseQuick(Number(b.dataset.searchIndex));};
  byId("close-memory").onclick=()=>byId("memory-dialog").close();byId("memory-detail").onclick=e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.detailPractice){byId("memory-dialog").close();practiceMode="smart";startPractice([b.dataset.detailPractice],"smart");}else if(b.dataset.detailEdit){byId("memory-dialog").close();openEditor(data.cards.find(c=>c.id===b.dataset.detailEdit));}};
  byId("recent-decks").onclick=e=>{const b=e.target.closest("[data-recent]");if(!b)return;deckFilter=b.dataset.recent;query="";rememberDeck(deckFilter);if(page()==="cards")renderCards();else location.hash="cards";};
  document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openQuick();return;}if(byId("search-dialog").open && ["ArrowDown","ArrowUp","Enter"].includes(e.key)&&e.target.id==="quick-query"){e.preventDefault();if(e.key==="Enter")chooseQuick(searchIndex);else if(searchItems.length){searchIndex=(searchIndex+(e.key==="ArrowDown"?1:-1)+searchItems.length)%searchItems.length;renderQuick(false);byId("quick-results").children[searchIndex]?.scrollIntoView({block:"nearest"});}}});
  view.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
    if(d.mode){practiceMode=d.mode;renderPractice();}
    else if(b.hasAttribute("data-practice-start"))startPractice();
    else if(b.hasAttribute("data-practice-exit")){if(practiceSession&&practiceSession.results.length<practiceSession.queue.length&&!confirm("Kết thúc phiên? Các câu đã trả lời vẫn được lưu."))return;practiceSession=null;renderPractice();}
    else if(d.option!==undefined){const q=practiceSession?.questions?.[practiceSession.index];if(q)gradePractice(q.options[Number(d.option)]);}
    else if(b.hasAttribute("data-practice-skip"))gradePractice("",true);
    else if(b.hasAttribute("data-practice-next")&&practiceSession?.feedback){practiceSession.index++;practiceSession.feedback=null;renderPracticeSession();view.querySelector(".quiz-option, #typing-answer, [data-quiz-speak]")?.focus();}
    else if(b.hasAttribute("data-practice-retry")){const s=practiceSession;startPractice(s.results.filter(r=>!r.ok).map(r=>r.id),s.mode);}
    else if(d.quizSpeak)speak(d.quizSpeak);
    else if(d.matchLeft){const p=practiceSession.pair;p.selected=d.matchLeft;p.wrong=null;renderMatch();}
    else if(d.matchRight)matchPick(d.matchRight);
    else if(b.hasAttribute("data-match-next")){practiceSession.round++;practiceSession.pair=null;renderMatch();}
    else if(d.memoryFilter){memoryFilter=d.memoryFilter;renderMemory();}
    else if(d.memoryCard)showMemoryCard(d.memoryCard);
    else if(d.forestDeck){memoryDeck=d.forestDeck;memoryFilter="all";rememberDeck(memoryDeck);renderMemory();view.querySelector(".memory-panel").scrollIntoView({block:"start"});}
    else if(b.hasAttribute("data-memory-practice")){const ids=data.cards.filter(c=>(!memoryDeck||c.deck===memoryDeck)&&(memoryFilter==="all"||memoryState(c)===memoryFilter)&&modeEligible(c,"smart")).map(c=>c.id);if(!ids.length){showNotice("Nhóm này chưa có thẻ phù hợp với quiz tự động.");return;}practiceDeck=memoryDeck;practiceMode="smart";startPractice(ids,"smart");}
  });
  view.addEventListener("change",e=>{const t=e.target;if(t.id==="practice-deck"){practiceDeck=t.value;renderPractice();}else if(t.id==="practice-length"){practiceLength=Number(t.value);renderPractice();}else if(t.id==="memory-deck"){memoryDeck=t.value;memoryFilter="all";rememberDeck(memoryDeck);renderMemory();}});
  view.addEventListener("submit",e=>{if(e.target.id==="typing-form"){e.preventDefault();gradePractice(byId("typing-answer").value);}});
  if("speechSynthesis" in window)speechSynthesis.addEventListener?.("voiceschanged",()=>{if(page()==="practice"&&!practiceSession&&practiceMode==="listen")renderPractice();});
}
