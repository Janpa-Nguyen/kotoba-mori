import {activeCue} from './word-cues.js';
// Render tokens once per explicit search/edit redraw. Playback only changes a
// class, never innerHTML, Selection, focus or the user's document.
export function createWordPaint(player,onCue=()=>{}){
 let rows=[],last=null,ticket=0,reviewOverlap=false;
 const clear=()=>{if(!last)return;for(const n of last)n.classList.remove('km-spoken');last=null};
 const forget=()=>{clear();rows=[];reviewOverlap=false;if(ticket)cancelAnimationFrame(ticket);ticket=0};
 function advance(){
  const t=player.currentTime;
  if(!player.currentSrc||!Number.isFinite(player.duration)||!Number.isFinite(t)||player.ended||player.seeking){clear();return}
  let spans=null;
  if(reviewOverlap){for(const row of rows){if(!row.enabled||t<row.start||t>=row.end)continue;const i=activeCue(row.words,t);if(i>=0&&row.spans[i]?.length){if(spans){spans=null;break}spans=row.spans[i]}}}
  else {const ri=activeCue(rows,t);if(ri>=0){const row=rows[ri];if(row.enabled){const i=activeCue(row.words,t);if(i>=0)spans=row.spans[i]}}}
  if(spans===last)return;clear();if(spans?.length){for(const n of spans)n.classList.add('km-spoken');last=spans;onCue(spans[0])}
 }
 function loop(){ticket=0;advance();if(!player.paused&&!player.ended&&rows.length&&!document.hidden)ticket=requestAnimationFrame(loop)}
 function refresh(){if(ticket)cancelAnimationFrame(ticket);ticket=0;loop()}
 for(const name of ['play','playing','pause','timeupdate','seeking','seeked','ratechange','loadedmetadata','ended'])player.addEventListener(name,refresh);
 player.addEventListener('emptied',()=>{clear();if(ticket)cancelAnimationFrame(ticket);ticket=0});document.addEventListener('visibilitychange',refresh);
 function decorate(v,editing){
  let row=v.wordRow;
  if(row){row.enabled=false;if(last&&row.spans.includes(last))clear()}
  const w=v.seg.words;if(!Array.isArray(w)||!w.length||editing)return;
  const str=v.seg.text;if(v.text.textContent!==str)return;
  if(!row){row={start:w[0].start,end:w.at(-1).end,words:w,spans:[],enabled:false,review:!!v.seg.reviewReason};v.wordRow=row;
   if(!Number.isFinite(row.start)||row.end<=row.start)return;if(rows.length&&row.start<rows.at(-1).end){if(!row.review&&!rows.at(-1).review&&!reviewOverlap)return;reviewOverlap=true}rows.push(row)}
  row.spans=w.map(()=>[]);row.enabled=true;
  const walker=document.createTreeWalker(v.text,NodeFilter.SHOW_TEXT),nodes=[];let next;
  while((next=walker.nextNode()))nodes.push(next);
  let pos=0,i=0;
  for(const n of nodes){const raw=n.data,end=pos+raw.length,frag=document.createDocumentFragment();let cursor=pos;
   while(i<w.length&&w[i].hi<=pos)i++;
   for(let k=i;k<w.length&&w[k].lo<end;k++){
    const lo=Math.max(cursor,w[k].lo),hi=Math.min(end,w[k].hi);if(lo>=hi)continue;
    if(cursor<lo)frag.append(raw.slice(cursor-pos,lo-pos));
    const s=document.createElement('span');s.className='km-word';s.textContent=raw.slice(lo-pos,hi-pos);row.spans[k].push(s);frag.append(s);cursor=hi;
   }
   if(cursor===pos){pos=end;continue}if(cursor<end)frag.append(raw.slice(cursor-pos));n.replaceWith(frag);pos=end;
  }
  refresh();
 }
 return {forget,decorate}
}
