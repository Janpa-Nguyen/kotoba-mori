import { createHash } from 'node:crypto';
export const MAX_SECONDS=60;
export const MAX_BYTES=44+MAX_SECONDS*32000;
export const PCM130_MAX_SECONDS=132,PCM130_MAX_BYTES=44+PCM130_MAX_SECONDS*32000;
export const MODELS=Object.freeze({'whisper-large-v3':111000,'whisper-large-v3-turbo':40000}); // USD micros per hour
const HOUR=3600_000, DAY=24*HOUR, MONTH=31*DAY;
const hash=x=>createHash('sha256').update(x).digest('hex');
export const keyId=k=>hash(k).slice(0,32);
const isSafe=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const reply=(status,code,more={})=>({status,body:{code,...more}});
const unavailable=()=>reply(503,'pilot-unavailable');
const langs=['ja','vi','en',''];
export function validateWav(body,maxSeconds=MAX_SECONDS){
 if(maxSeconds!==MAX_SECONDS&&maxSeconds!==PCM130_MAX_SECONDS)return null;
 // Only exact canonical 44-byte, mono, 16 kHz, PCM16 RIFF/WAVE. No extra payload or claimed duration.
 if(!Buffer.isBuffer(body)||body.length<3244||body.length>44+maxSeconds*32000)return null;
 const str=(a,b)=>body.toString('ascii',a,b);
 if(str(0,4)!=='RIFF'||body.readUInt32LE(4)!==body.length-8||str(8,12)!=='WAVE'||str(12,16)!=='fmt '||body.readUInt32LE(16)!==16||body.readUInt16LE(20)!==1||body.readUInt16LE(22)!==1||body.readUInt32LE(24)!==16000||body.readUInt32LE(28)!==32000||body.readUInt16LE(32)!==2||body.readUInt16LE(34)!==16||str(36,40)!=='data'||body.readUInt32LE(40)!==body.length-44||(body.length-44)%2)return null;
 return (body.length-44)/32000;
}
const norm=t=>t.replace(/\s+/gu,'');
const rowValid=(r,k,limit,prev)=>r&&typeof r[k]==='string'&&r[k].trim()&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=prev&&r.end>r.start&&r.end<=limit;
function validRows(raw,key,text,duration){
 if(!Array.isArray(raw)||!raw.length||raw.length>10000)return null;
 const rows=[];let prev=0;
 for(const r of raw){if(!rowValid(r,key,duration,prev))return null;const t=r[key].trim();rows.push({text:t,start:r.start,end:r.end});prev=r.end;}
 return norm(rows.map(r=>r.text).join(''))===norm(text)?rows:null;
}
// A missing/invalid provider element is not a reason to destroy unrelated
// acoustic timing. Match exact substrings only; a repeated ambiguous
// occurrence is deliberately not stamped. No inferred times are added.
function unambiguous(text,tokens){
 if(text.length*tokens.length>12_000_000)return [];
 const first=[],last=[];let p=0,q=text.length;
 for(let i=0;i<tokens.length;i++){const t=tokens[i].text,k=text.indexOf(t,p);first[i]=k;if(k>=0)p=k+t.length}
 for(let i=tokens.length-1;i>=0;i--){const t=tokens[i].text,k=q>=t.length?text.lastIndexOf(t,q-t.length):-1;last[i]=k;if(k>=0)q=k}
 if(first.every(k=>k>=0)&&last.every(k=>k>=0))return tokens.map((t,i)=>first[i]===last[i]?{...t,lo:first[i],hi:first[i]+t.text.length}:null).filter(Boolean);
 // If the provider token sequence itself cannot be placed, greedy skips
 // can create false agreement for repeated words. Fall back to unique exact
 // whole-text occurrences, and reject anchors conflicting in either order.
 const unique=tokens.map(t=>{const k=text.indexOf(t.text);return k>=0&&k===text.lastIndexOf(t.text)?{...t,lo:k,hi:k+t.text.length}:null}).filter(Boolean);
 const before=[],after=[];let end=0,start=text.length;
 for(let i=0;i<unique.length;i++){before[i]=end;end=Math.max(end,unique[i].hi)}
 for(let i=unique.length-1;i>=0;i--){after[i]=start;start=Math.min(start,unique[i].lo)}
 return unique.filter((r,i)=>r.lo>=before[i]&&r.hi<=after[i]);
}
function candidates(raw,key,duration,maxLength=Infinity){
 if(!Array.isArray(raw)||raw.length>10000)return [];
 const out=[];let prev=0;
 for(const r of raw){if(!rowValid(r,key,duration,prev)||r.end-r.start>maxLength)continue;out.push({text:r[key].trim(),start:r.start,end:r.end});prev=r.end}
 return out;
}
function segmentRows(body,text,duration){
 const exact=validRows(body.segments,'text',text,duration);
 if(exact){
  // Full normalized equality proves segment ordering; use original body.text
  // slices, not provider segment spacing. Preserve internal word boundaries.
  const chars=[];for(let i=0;i<text.length;i++)if(!/\s/u.test(text[i]))chars.push(i);
  let at=0;return exact.map(r=>{const n=norm(r.text).length,lo=chars[at],hi=chars[at+n-1]+1;at+=n;return {...r,text:text.slice(lo,hi)}})
 }
 const known=unambiguous(text,candidates(body.segments,'text',duration));
 let pos=0,rows=[];
 for(const r of known){const gap=text.slice(pos,r.lo).trim();if(gap)rows.push({text:gap});rows.push({text:text.slice(r.lo,r.hi),start:r.start,end:r.end});pos=r.hi}
 const rest=text.slice(pos).trim();if(rest)rows.push({text:rest});
 return rows.length?rows:[{text}];
}
export function normalize(body,duration){
 if(!body||typeof body.text!=='string'||body.text.length>100000)throw Error('bad-response');
 const text=body.text.trim();
 if(!text)return {segments:[],timed:false,wordTiming:null};
 const rows=segmentRows(body,text,duration),timed=rows.every(r=>Number.isFinite(r.start)&&Number.isFinite(r.end));
 const ww=candidates(body.words,'word',duration,2.5),mapped=[];let lastSegmentEnd=0,hasWords=false,wordIndex=0;
 for(let i=0;i<rows.length;i++){
  const r=rows[i],isSegment=Number.isFinite(r.start)&&Number.isFinite(r.end);
  let nextSegmentStart=duration;for(let j=i+1;!isSegment&&j<rows.length;j++)if(Number.isFinite(rows[j].start)){nextSegmentStart=rows[j].start;break}
  const lo=isSegment?r.start:lastSegmentEnd,hi=isSegment?r.end:nextSegmentStart;
  if(isSegment)lastSegmentEnd=r.end;
  // Accepted provider words have monotone, non-overlapping times. Consume
  // each once; a word crossing a segment boundary has no reliable row.
  while(wordIndex<ww.length&&ww[wordIndex].end<=lo)wordIndex++;
  const group=[];while(wordIndex<ww.length&&ww[wordIndex].start<hi){const w=ww[wordIndex++];if(w.start>=lo&&w.end<=hi)group.push(w)}
  const words=unambiguous(r.text,group).map(({lo,hi,start,end})=>({lo,hi,start,end}));
  if(words.length){hasWords=true;mapped.push({...r,...(!isSegment?{start:words[0].start,end:words.at(-1).end,timingKind:'word-range'}:{}),words})}
  else mapped.push(r);
 }
 return {segments:mapped,timed,wordTiming:hasWords?'groq-verbose-json-v1':null};
}
export function validPolicy(p){
 return p&&isSafe(p.orgRpm,1,1000)&&isSafe(p.orgRpd,p.orgRpm,1000)&&isSafe(p.orgHour,1,360000)&&isSafe(p.orgDay,p.orgHour,8640000)&&isSafe(p.userHour,1,p.orgHour)&&isSafe(p.userDay,p.userHour,p.orgDay)&&isSafe(p.orgMonthMicros,1,1000000000);
}
