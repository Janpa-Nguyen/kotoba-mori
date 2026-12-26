// No fabricated timestamps. Only accept a monotone, text-identical mapping from the
// Whisper cross-attention/DTW decoder. Unanchored words, zero-width tokens and
// uncertain long spans stay as regular text; never stretch them over a pause.
const validNum=Number.isFinite;
export function wordRows(out,duration){
 if(!validNum(duration)||duration<=0||!Array.isArray(out?.chunks)||!out.chunks.length)return [];
 const chunks=out.chunks,raw=String(out.text??'');
 if(chunks.some(c=>typeof c.text!=='string')||chunks.map(c=>c.text).join('').trim()!==raw.trim())return [];
 let rows=[],text='',words=[],prev=0;
 function finish(){
  if(!text.trim())return;
  const off=text.length-text.trimStart().length, trimmed=text.trim(), max=trimmed.length;
  const ww=words.map(w=>({...w,lo:Math.max(0,w.lo-off),hi:Math.min(max,w.hi-off)})).filter(w=>w.lo<w.hi);
  rows.push({text:trimmed,words:ww,timestamp:ww.length?[ww[0].start,ww.at(-1).end]:null});
  text='';words=[];
 }
 for(const c of chunks){
  const tok=c.text, lo=text.length+(tok.length-tok.trimStart().length);text+=tok;
  const hi=text.length-(tok.length-tok.trimEnd().length), [a,b]=Array.isArray(c.timestamp)?c.timestamp:[];
  if(validNum(a)&&validNum(b)&&a>=prev&&a>=0&&a<b&&b<=duration+.025&&b-a<=2.5&&lo<hi&&/[\p{L}\p{N}]/u.test(tok)){
   const end=Math.min(b,duration);if(a<end){words.push({lo,hi,start:a,end});prev=end;}
  }
  if(/[。！？.!?][」』”’)"']*\s*$/u.test(tok)||text.length>=140||words.length>=48)finish();
 }
 finish();
 // Let paragraphs without any anchors stay as text. No "last end = file end".
 return rows.some(r=>r.words.length)?rows:[];
}
export function activeCue(cues,t){
 let l=0,r=cues.length-1;while(l<=r){const m=(l+r)>>1,c=cues[m];if(t<c.start)r=m-1;else if(t>=c.end)l=m+1;else return m}return -1;
}
// Preserve all recognized text outside the overlapping prefix. Only compact
// acoustically attested intervals leave the worker; never invent an endpoint.
export function wordWindow(out,offset,limit,core,lastEnd){
 if(out?.wordTiming!=='whisper-dtw'||!Array.isArray(out.chunks))return null;
 if(!out.chunks.length)return null;
 const rows=[];let floor=Math.max(core,lastEnd);
 for(const c of out.chunks){
  if(!c?.text?.trim())continue;
  const source=Array.isArray(c.words)?c.words:[],cutBefore=core-offset;
  let cut=0;for(const w of source){if(w.end<=cutBefore)cut=w.hi;else break}
  const rest=c.text.slice(cut),text=rest.trim();if(!text)continue;
  const trim=cut+rest.length-rest.trimStart().length;
  const words=source.map(w=>({lo:w.lo-trim,hi:w.hi-trim,start:w.start+offset,end:w.end+offset}))
    .filter(w=>w.lo>=0&&w.hi<=text.length&&w.hi>w.lo&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=floor-.000001&&w.end<=limit+.000001&&w.start<w.end);
  const row={text,words};if(words.length){row.start=words[0].start;row.end=words.at(-1).end;floor=row.end}
  rows.push(row);
 }
 return rows;
}
