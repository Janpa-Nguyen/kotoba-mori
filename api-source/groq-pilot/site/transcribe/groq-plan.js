// Shared deterministic PCM plan (no network): 55 s core + 1 s each side, exact integer samples.
export const HZ=16000, CORE=55*HZ, PAD=HZ, MAX_SAMPLES=25*60*HZ;
export const PCM130_PLAN='pcm130-v2', PCM130_CORE=130*HZ;
export function planSamples(n,planVersion){
 if(planVersion!==undefined&&planVersion!==PCM130_PLAN)throw Error('invalid-plan-version');
 const core=planVersion===PCM130_PLAN?PCM130_CORE:CORE;
 if(!Number.isSafeInteger(n)||n<HZ*.1||n>MAX_SAMPLES)throw Error('invalid-duration');
 const chunks=[];let billed=0;
 for(let a=0;a<n;a+=core){
  const b=Math.min(n,a+core),from=Math.max(0,a-PAD),to=Math.min(n,b+PAD),sec=Math.max(10,Math.ceil((to-from)/HZ));
  billed+=sec;chunks.push({index:chunks.length,coreA:a,coreB:b,from,to,samples:to-from,bytes:44+2*(to-from),billed:sec})
 }
 return {samples:n,duration:n/HZ,chunks,billed,...(planVersion!==undefined?{planVersion}:{})};
}
const norm=t=>t.replace(/\s+/gu,''),mid=w=>(w.start+w.end)/2;
export function mergeResults(plan,outputs){
 // Preserve all provider output even if seam/alignment cannot be verified.
 const review=(reason)=>({review:true,reason,timed:false,wordTiming:null,segments:outputs.flatMap((o,i)=>{
   const ch=plan.chunks[i],text=o?.segments?.map(s=>s.text).join('\n')||'(Không nhận được lời ở đoạn này)';
   return [{text:'['+(ch.coreA/HZ).toFixed(1)+'–'+(ch.coreB/HZ).toFixed(1)+'s · cần đối chiếu phần chồng]\n'+text}]
 })});
 if(outputs.length!==plan.chunks.length)return review('incomplete');
 if(outputs.some(o=>!o?.segments?.length))return review('empty-window');
 const windows=[];
 for(let i=0;i<outputs.length;i++){
  const ch=plan.chunks[i],out=outputs[i],rows=out.segments;
  if(out.wordTiming!=='groq-verbose-json-v1')return review('segment-only');
  let end=0;const tokens=[];
  for(const row of rows){
   if(!Array.isArray(row.words)||!row.words.length||typeof row.text!=='string')return review('missing-words');
   let pos=0;
   for(const w of row.words){
    if(!Number.isSafeInteger(w.lo)||!Number.isSafeInteger(w.hi)||w.lo<pos||w.hi<=w.lo||w.hi>row.text.length||row.text.slice(pos,w.lo).trim()||
     !Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<end||w.end<=w.start||w.end>(ch.to-ch.from)/HZ)return review('invalid-words');
    const text=row.text.slice(pos,w.hi),trim=text.trim();if(!trim)return review('empty-word');
    tokens.push({text,plain:norm(trim),start:w.start+ch.from/HZ,end:w.end+ch.from/HZ});
    pos=w.hi;end=w.end;
   }
   if(row.text.slice(pos).trim())return review('unanchored-text');
  }
  windows.push(tokens);
 }
 // Strict seam comparison on lexical units that lie inside shared audio (not forced align).
 // Near-edge disagreement, inconsistent side of cut, or suspicious overlap -> no complete claim.
 const tol=.1;
 for(let i=1;i<windows.length;i++){
  const a=plan.chunks[i-1],b=plan.chunks[i],from=b.from/HZ,to=a.to/HZ,cut=b.coreA/HZ;
  const near=w=>mid(w)>=from+tol&&mid(w)<to-tol;
  const l=windows[i-1].filter(near),r=windows[i].filter(near);
  if(l.length!==r.length||l.some((v,j)=>v.plain!==r[j].plain||Math.abs(v.start-r[j].start)>tol||Math.abs(v.end-r[j].end)>tol||((mid(v)<cut)!==(mid(r[j])<cut)))||
   [...windows[i-1],...windows[i]].some(w=>Math.abs(mid(w)-cut)<=tol))return review('seam-review');
 }
 const rows=[];let last=0;
 for(let i=0;i<windows.length;i++){
  const ch=plan.chunks[i],chosen=windows[i].filter(w=>mid(w)>=ch.coreA/HZ&&mid(w)<ch.coreB/HZ);
  if(chosen.some(w=>w.start<last||w.end>plan.duration)||chosen.some((w,j)=>j&&w.start<chosen[j-1].end))return review('overlap');
  // Keep readable paragraphs with original token strings; only separating whitespace is inserted.
  // Latin ASR words often have spaces stripped from provider tokens. Japanese use no invented spaces.
  let text='',words=[];
  for(const w of chosen){
   if(text&&/[A-Za-z0-9]$/u.test(text)&&/^[A-Za-z0-9]/u.test(w.text))text+=' ';
   const lo=text.length;text+=w.text;words.push({lo,hi:text.length,start:w.start,end:w.end});
   if(words.length>=48||text.length>=140||/[。！？.!?]$/u.test(text)){rows.push({text,start:words[0].start,end:words.at(-1).end,words});text='';words=[];}
  }
  if(words.length)rows.push({text,start:words[0].start,end:words.at(-1).end,words});
  if(chosen.length)last=chosen.at(-1).end;
 }
 if(!rows.length)return review('no-words');
 return {review:false,segments:rows,timed:true,wordTiming:'groq-verbose-json-v1'};
}

