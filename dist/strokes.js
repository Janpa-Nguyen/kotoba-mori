"use strict";

const strokeDialog = document.getElementById("stroke-dialog");
const strokeSelect = document.getElementById("stroke-select");
const strokePreview = document.getElementById("stroke-preview");
const strokeCount = document.getElementById("stroke-count");
const strokePrevious = document.getElementById("stroke-prev");
const strokeNext = document.getElementById("stroke-next");
const strokePlay = document.getElementById("stroke-play");
const svgNamespace = "http://www.w3.org/2000/svg";
let guidePaths = [];
let guideIndex = -1;
let guideTimer;
let guidePlaying = false;
let guideAnimation;

function writableGlyphs(text) {
  return [...new Set([...text].filter(glyph => Object.hasOwn(strokeData, glyph)))];
}

function svgNode(type, attributes) {
  const element = document.createElementNS(svgNamespace, type);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function stopGuide() {
  clearTimeout(guideTimer);
  guideAnimation?.cancel();
  guideAnimation = null;
  guidePlaying = false;
  strokePlay.textContent = "Chạy lại";
}

function drawGuide(animate) {
  guideAnimation?.cancel();
  guideAnimation = null;
  const paths = guidePaths.map((path, index) => svgNode("path", {
    d: path,
    class: index < guideIndex ? "stroke-done" : index === guideIndex ? "stroke-active" : "stroke-outline"
  }));
  strokePreview.replaceChildren(
    svgNode("path", {d: "M54.5 0V109 M0 54.5H109", class: "stroke-grid"}),
    ...paths
  );
  const active = paths[guideIndex];
  if (active) {
    const start = active.getPointAtLength(0);
    const dot = svgNode("circle", {cx: start.x, cy: start.y, r: 3.2, class: "stroke-start"});
    dot.setAttribute("aria-hidden", "true");
    strokePreview.append(dot);
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const length = active.getTotalLength();
      guideAnimation = active.animate(
        [{strokeDasharray: String(length), strokeDashoffset: length}, {strokeDasharray: String(length), strokeDashoffset: 0}],
        {duration: 620, easing: "ease-out"}
      );
    }
  }
  strokeCount.textContent = guideIndex < 0 ? guidePaths.length + " nét" : "Nét " + (guideIndex + 1) + " / " + guidePaths.length;
  strokePrevious.disabled = guideIndex <= 0;
  strokeNext.disabled = guideIndex >= guidePaths.length - 1;
}

function stepGuide(offset) {
  if (!guidePaths.length) return;
  stopGuide();
  guideIndex = Math.max(0, Math.min(guidePaths.length - 1, guideIndex + offset));
  drawGuide(true);
}

function playGuide() {
  if (!guidePaths.length) return;
  stopGuide();
  guidePlaying = true;
  strokePlay.textContent = "Dừng";
  guideIndex = -1;
  function advance() {
    if (guideIndex + 1 >= guidePaths.length) {
      stopGuide();
      return;
    }
    guideIndex++;
    drawGuide(true);
    guideTimer = setTimeout(advance, 900);
  }
  advance();
}

function chooseGuideGlyph(glyph) {
  guidePaths = strokeData[glyph];
  resetPractice();
  strokePreview.setAttribute("aria-label", "Thứ tự và hướng viết chữ " + glyph);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    stopGuide();
    guideIndex = 0;
    drawGuide(false);
  } else playGuide();
}

// Word mode uses grapheme positions; unlike the legacy picker, do not deduplicate.
const orderedStrokePanel = document.getElementById("km-stroke-sequence");
const strokeChips = document.getElementById("km-stroke-chips");
const priorGlyph = document.getElementById("km-stroke-glyph-prev");
const nextGlyph = document.getElementById("km-stroke-glyph-next");
const orderedStatus = document.getElementById("km-stroke-unit-status");
const strokeTitle = document.getElementById("stroke-title");
const strokeTip = strokeDialog.querySelector(".stroke-tip");
const strokeParts = [...strokeDialog.querySelectorAll(".writing-layout,.writing-actions,.stroke-controls")];
let orderedGlyphs = [], orderedIndex = 0, orderedOpener = null;
function wordGraphemes(text) {
  const nfc = text.normalize("NFC");
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("ja", {granularity:"grapheme"}).segment(nfc), row => row.segment);
  }
  return Array.from(nfc).reduce((out,glyph) => {
    if (out.length && /\p{M}/u.test(glyph)) out[out.length-1] += glyph; else out.push(glyph);
    return out;
  }, []);
}
function describeWordGlyph(glyph) {
  const supported = Object.hasOwn(strokeData, glyph) && Array.isArray(strokeData[glyph]) && strokeData[glyph].length > 0;
  if (/^[\p{Z}\s]+$/u.test(glyph)) return {glyph, supported:false,label:"Khoảng trắng",note:"Khoảng trắng, không có nét viết."};
  if (/^[々〻ゝゞヽヾ]$/u.test(glyph)) return {glyph,supported,label:glyph,
    note:supported ? "Nét viết của dấu lặp (không phải nét của chữ đứng trước)." : "Chưa có nét mẫu cho dấu lặp này; không dùng nét chữ trước thay thế."};
  if (glyph === "ー") return {glyph,supported,label:glyph,
    note:supported ? "Dấu kéo dài âm." : "Dấu kéo dài âm; chưa có nét mẫu cho dấu này."};
  if (/^[\p{P}]+$/u.test(glyph)) return {glyph,supported:false,label:glyph,note:"Dấu câu, không luyện như chữ Nhật."};
  return {glyph,supported,label:glyph,note:supported ? "Nét mẫu từ KanjiVG." :
    /\p{M}/u.test(glyph) ? "Chưa có nét mẫu cho đúng tổ hợp chữ và dấu này." : "Chưa có dữ liệu thứ tự nét cho ký tự này."};
}
function chooseOrderedGlyph(index, focus = false) {
  const item = orderedGlyphs[index];
  if (!item) return;
  orderedIndex = index;
  const chips = [...strokeChips.querySelectorAll("button")];
  chips.forEach((chip, i) => chip.setAttribute("aria-pressed", String(i === index)));
  priorGlyph.disabled = index <= 0;
  nextGlyph.disabled = index >= orderedGlyphs.length - 1;
  orderedStatus.textContent = "Ký tự "+(index+1)+"/"+orderedGlyphs.length+" · "+item.label+". "+item.note;
  for (const element of strokeParts) element.hidden = !item.supported;
  if (item.supported) {
    chooseGuideGlyph(item.glyph);
  } else {
    stopGuide(); guidePaths = []; guideIndex = -1;
    strokePreview.replaceChildren();
    strokeCount.textContent = "";
    strokePrevious.disabled = strokeNext.disabled = true;
    resetPractice();
  }
  if (focus) chips[index]?.focus();
}
function openOrderedStrokeGuide(text, opener) {
  const glyphs = wordGraphemes(text).map(describeWordGlyph);
  if (!glyphs.length) return;
  orderedGlyphs = glyphs;
  orderedOpener = opener || null;
  orderedStrokePanel.hidden = false;
  strokeTitle.textContent = "Cách viết từ";
  strokeTip.textContent = "Chọn từng ký tự theo thứ tự. Xem nét mẫu hoặc tự luyện viết; không tính điểm.";
  document.getElementById("km-stroke-term").textContent = text;
  document.getElementById("stroke-select-label").hidden = true;
  strokeChips.replaceChildren(...glyphs.map((item,index) => {
    const li = document.createElement("li");
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "km-stroke-chip";
    chip.dataset.kmGlyphIndex = String(index);
    chip.dataset.hasStrokes = String(item.supported);
    chip.setAttribute("aria-label", "Ký tự "+(index+1)+" trên "+glyphs.length+": "+item.label+(item.supported?"":", không có nét mẫu"));
    const order = document.createElement("small");
    order.textContent = index+1;
    order.setAttribute("aria-hidden","true");
    const glyph = document.createElement("span");
    glyph.textContent = /^\s+$/u.test(item.glyph) ? "␣" : item.glyph;
    glyph.lang = "ja";
    chip.append(order,glyph);li.append(chip);
    return li;
  }));
  strokeDialog.showModal();
  chooseOrderedGlyph(0);
}
strokeChips.addEventListener("click", event => {
  const pick = event.target.closest("[data-km-glyph-index]");
  if (pick) chooseOrderedGlyph(Number(pick.dataset.kmGlyphIndex));
});
strokeChips.addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const pick = event.target.closest("[data-km-glyph-index]");
  if (!pick) return;
  event.preventDefault();
  event.stopPropagation();
  const next = Math.min(orderedGlyphs.length-1,Math.max(0,Number(pick.dataset.kmGlyphIndex)+(event.key==="ArrowRight"?1:-1)));
  chooseOrderedGlyph(next,true);
});
priorGlyph.onclick = () => chooseOrderedGlyph(orderedIndex-1, true);
nextGlyph.onclick = () => chooseOrderedGlyph(orderedIndex+1, true);
function openStrokeGuide(text, {ordered = false, opener = null} = {}) {
  if (typeof text !== "string" || strokeDialog.open) return;
  if (ordered) {
    if (!text.length) return;
    window.KM_AUDIO?.stop();
    return openOrderedStrokeGuide(text, opener);
  }
  const glyphs = writableGlyphs(text);
  if (!glyphs.length) return;
  window.KM_AUDIO?.stop();
  orderedGlyphs = [];
  orderedOpener = null;
  orderedStrokePanel.hidden = true;
  strokeTitle.textContent = "Tập viết từng nét";
  strokeTip.textContent = "Xem thứ tự nét ở bên trái, rồi tập viết trên bảng bên phải hoặc trên giấy ô ly.";
  for (const element of strokeParts) element.hidden = false;
  strokeSelect.replaceChildren(...glyphs.map(glyph => new Option(glyph, glyph)));
  document.getElementById("stroke-select-label").hidden = glyphs.length === 1;
  strokeDialog.showModal();
  chooseGuideGlyph(glyphs[0]);
}

document.getElementById("close-strokes").onclick = () => strokeDialog.close();
strokeDialog.addEventListener("close", () => {
  stopGuide();
  if (orderedOpener?.isConnected) orderedOpener.focus();
  orderedOpener = null;
});
strokeSelect.onchange = () => chooseGuideGlyph(strokeSelect.value);
strokePrevious.onclick = () => stepGuide(-1);
strokeNext.onclick = () => stepGuide(1);
strokePlay.onclick = () => {
  if (guidePlaying) stopGuide();
  else playGuide();
};

// Local handwriting board: stores only the current drawing, not a score.
const practiceCanvas = document.getElementById("practice-canvas");
const practiceContext = practiceCanvas.getContext("2d");
const practiceTemplate = document.getElementById("practice-template");
const practiceGuide = document.getElementById("practice-guide");
const practiceCount = document.getElementById("practice-count");
const practiceUndo = document.getElementById("practice-undo");
const practiceClear = document.getElementById("practice-clear");
let practiceStrokes = [];
let activePointer = null;
function paintPractice() {
  const ctx = practiceContext;
  ctx.clearRect(0, 0, practiceCanvas.width, practiceCanvas.height);
  const color = getComputedStyle(document.documentElement).getPropertyValue("--stroke-done").trim();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 15; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const points of practiceStrokes) {
    if (!points.length) continue;
    if (points.length === 1) {ctx.beginPath();ctx.arc(points[0].x,points[0].y,7.5,0,Math.PI*2);ctx.fill();continue;}
    ctx.beginPath();ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x,point.y);
    ctx.stroke();
  }
  practiceCount.textContent = practiceStrokes.length + " nét đã viết · " + guidePaths.length + " nét mẫu";
  practiceUndo.disabled = !practiceStrokes.length;
  practiceClear.disabled = !practiceStrokes.length;
}
function practicePoint(event) {
  const rect = practiceCanvas.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*practiceCanvas.width/rect.width,y:(event.clientY-rect.top)*practiceCanvas.height/rect.height};
}
function resetPractice() {
  practiceStrokes = []; activePointer = null;
  practiceGuide.replaceChildren(...guidePaths.map(d=>svgNode("path",{d})));
  practiceGuide.hidden = !practiceTemplate.checked;
  paintPractice();
}
practiceCanvas.addEventListener("pointerdown", event=>{
  if (activePointer !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
  event.preventDefault(); activePointer=event.pointerId;
  practiceCanvas.setPointerCapture(event.pointerId);
  practiceStrokes.push([practicePoint(event)]);paintPractice();
});
practiceCanvas.addEventListener("pointermove", event=>{
  if (activePointer !== event.pointerId || !practiceStrokes.length) return;
  const events = event.getCoalescedEvents?.() || [];
  const points = events.length ? events : [event];
  practiceStrokes.at(-1).push(...points.map(practicePoint));paintPractice();
});
for (const name of ["pointerup","pointercancel","lostpointercapture"]) practiceCanvas.addEventListener(name,event=>{if(activePointer===event.pointerId)activePointer=null;});
practiceTemplate.onchange=()=>{practiceGuide.hidden=!practiceTemplate.checked;};
practiceUndo.onclick=()=>{if(activePointer===null){practiceStrokes.pop();paintPractice();}};
practiceClear.onclick=()=>{practiceStrokes=[];activePointer=null;paintPractice();};
new MutationObserver(()=>{if(strokeDialog.open)paintPractice();}).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
