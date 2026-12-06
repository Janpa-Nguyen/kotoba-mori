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
  stopGuide();
  guideIndex = Math.max(0, Math.min(guidePaths.length - 1, guideIndex + offset));
  drawGuide(true);
}

function playGuide() {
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

function openStrokeGuide(text) {
  const glyphs = writableGlyphs(text);
  if (!glyphs.length || strokeDialog.open) return;
  strokeSelect.replaceChildren(...glyphs.map(glyph => new Option(glyph, glyph)));
  document.getElementById("stroke-select-label").hidden = glyphs.length === 1;
  strokeDialog.showModal();
  chooseGuideGlyph(glyphs[0]);
}

document.getElementById("close-strokes").onclick = () => strokeDialog.close();
strokeDialog.addEventListener("close", stopGuide);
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
