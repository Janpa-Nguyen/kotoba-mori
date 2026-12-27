// Long-file plan is separate from the unchanged P3 <=25min plan.
import {planSamples,mergeResults,preserveReviewRows,HZ,MAX_SAMPLES} from './groq-plan.js';
export const QUEUE_MAX=60*60*HZ, SEAM=HZ;
export function planQueue(n,planVersion){
 if(!Number.isSafeInteger(n)||n<=MAX_SAMPLES||n>QUEUE_MAX)throw Error('queue-duration');
 let count=2;while(n>count*MAX_SAMPLES-2*(count-1)*SEAM)count++;
 const parts=[];let billed=0,requests=0;
 for(let i=0;i<count;i++){
  const coreA=Math.floor(i*n/count),coreB=Math.floor((i+1)*n/count),from=Math.max(0,coreA-SEAM),to=Math.min(n,coreB+SEAM);
  const plan=planSamples(to-from,planVersion);billed+=plan.billed;requests+=plan.chunks.length;
  parts.push({index:i,coreA,coreB,from,to,plan});
 }
 return {samples:n,duration:n/HZ,parts,billed,requests};
}
// The legacy long-only exported plan remains unchanged. Durable entry
// extends it with exactly one original short part, no artificial seam.
export function planDurableQueue(n,planVersion){
 if(n>MAX_SAMPLES)return planQueue(n,planVersion);
 const plan=planSamples(n,planVersion);
 return {samples:n,duration:n/HZ,parts:[{index:0,coreA:0,coreB:n,from:0,to:n,plan}],billed:plan.billed,requests:plan.chunks.length};
}
const mid=w=>(w.start+w.end)/2,norm=t=>t.replace(/\s+/gu,'');
// Exact exclusive core range of a settled chunk whose output was not
// retained. Overlap/padding cannot imply that missing words were recovered.
export function recoveryGap(part,local,next){
 if(next!==local+1)return null;
 const ch=part.plan.chunks[local];if(!ch)return null;
 const a=Math.max(part.coreA,part.from+ch.coreA),b=Math.min(part.coreB,part.from+ch.coreB);
 return b>a?{start:a/HZ,end:b/HZ,reason:'response-lost'}:null;
}
// Strictly preserve received text even when timing/seams cannot be validated.
// Never label an incomplete or segment-only collection as a clean transcript.
export function queueReview(plan,records,reason){
 const segments=[],contiguousSegments=[],emptyGaps=[];
 for(let i=0;i<records.length;i++){
  const rec=records[i],part=plan.parts[i],rows=[...rec.outputs,...(rec.phase==='stopped'?rec.lane?.buffer||[]:[])].sort((a,b)=>a.index-b.index);
  const opts={offset:part.from/HZ,coreStart:part.coreA/HZ,coreEnd:part.coreB/HZ,safeStart:(plan.parts[i-1]?.to??part.coreA)/HZ,safeEnd:(plan.parts[i+1]?.from??part.coreB)/HZ};
  const mapped=preserveReviewRows(part.plan,rows,opts),contiguous=preserveReviewRows(part.plan,rec.outputs,opts);
  segments.push(...mapped.segments);contiguousSegments.push(...contiguous.segments);emptyGaps.push(...mapped.gaps);
 }
 const gaps=records.flatMap((p,i)=>p.parallelRecovery?.terminal?p.parallelRecovery.missing.map(k=>recoveryGap(plan.parts[i],k,k+1)).filter(Boolean):p.recovery?.terminal?[recoveryGap(plan.parts[i],p.recovery.local,p.recovery.next)].filter(Boolean):[]);
 return {segments,contiguousSegments,gaps:[...gaps,...emptyGaps].sort((a,b)=>a.start-b.start||a.end-b.end),review:true,timed:false,wordTiming:segments.some(r=>r.words?.length)?'groq-verbose-json-v1':null,reason,duration:plan.duration,hasSpeech:segments.length>0};
}
export function mergeQueue(plan,records){
 const review=(r)=>queueReview(plan,records,r);
 if(records.length!==plan.parts.length||records.some((p,i)=>p.phase!=='done'||p.outputs.length!==plan.parts[i].plan.chunks.length))return review('incomplete');
 if(plan.parts.length===1){
  // Match runGroq's prior semantics exactly: a genuine single response
  // may be complete with segment timing only (or text only), and no
  // fabricated word cues. Multiple short chunks use original mergeResults.
  const outputs=records[0].outputs,hasSpeech=outputs.some(o=>o.segments?.some(row=>row.text?.trim()));
  if(!hasSpeech)return review('no-speech');
  if(outputs.length===1&&outputs[0].segments?.length&&outputs[0].wordTiming===null)return {...outputs[0],review:false,duration:plan.duration,hasSpeech};
  return {...mergeResults(plan.parts[0].plan,outputs),duration:plan.duration,hasSpeech};
 }
 const windows=[];
 // First verify the original P3 within-part overlaps, then the overlaps
 // between parts. Offsets are based on actual integer audio sample positions.
 for(let i=0;i<records.length;i++){
  const part=plan.parts[i],m=mergeResults(part.plan,records[i].outputs);if(m.review)return review(m.reason);
  const words=[];for(const r of m.segments){
   let pos=0;for(const w of r.words||[]){
    const text=r.text.slice(pos,w.hi);if(!text.trim())return review('invalid-word');
    words.push({text,plain:norm(text),start:w.start+part.from/HZ,end:w.end+part.from/HZ});pos=w.hi;
   }
   if(r.text.slice(pos).trim())return review('unanchored-text');
  }
  windows.push(words);
 }
 const tol=.1;
 for(let i=1;i<windows.length;i++){
  const a=plan.parts[i-1],b=plan.parts[i],from=b.from/HZ,to=a.to/HZ,cut=b.coreA/HZ,
   near=w=>mid(w)>=from+tol&&mid(w)<to-tol;
  const l=windows[i-1].filter(near),r=windows[i].filter(near);
  if(l.length!==r.length||l.some((w,j)=>w.plain!==r[j].plain||Math.abs(w.start-r[j].start)>tol||Math.abs(w.end-r[j].end)>tol||((mid(w)<cut)!==(mid(r[j])<cut)))||
   [...windows[i-1],...windows[i]].some(w=>Math.abs(mid(w)-cut)<=tol))return review('part-seam-review');
 }
 let last=0,segments=[];
 for(let i=0;i<windows.length;i++){
  const p=plan.parts[i],chosen=windows[i].filter(w=>mid(w)>=p.coreA/HZ&&mid(w)<p.coreB/HZ);
  if(chosen.some(w=>w.start<last||w.end>plan.duration)||chosen.some((w,j)=>j&&w.start<chosen[j-1].end))return review('part-overlap');
  let text='',words=[];
  for(const w of chosen){
   if(text&&/[A-Za-z0-9]$/u.test(text)&&/^[A-Za-z0-9]/u.test(w.text))text+=' ';
   const lo=text.length;text+=w.text;words.push({lo,hi:text.length,start:w.start,end:w.end});
   if(words.length>=48||text.length>=140||/[。！？.!?]$/u.test(text)){segments.push({text,start:words[0].start,end:words.at(-1).end,words});text='';words=[]}
  }
  if(words.length)segments.push({text,start:words[0].start,end:words.at(-1).end,words});
  if(chosen.length)last=chosen.at(-1).end;
 }
 if(!segments.length)return review('no-speech');
 return {segments,timed:true,wordTiming:'groq-verbose-json-v1',review:false,duration:plan.duration,hasSpeech:true};
}
