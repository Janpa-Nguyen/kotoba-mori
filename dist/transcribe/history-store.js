// Explicitly scoped transcript text/metadata (complete or genuine nonempty draft); no audio bytes enter IndexedDB.
const DB='kotoba-mori-transcripts-v1', STORE='completed';
const MODELS=new Set(['nano','base','small','base-word','groq-large','groq-turbo']), LANGS=new Set(['auto','japanese','english','vietnamese']);
const f=Number.isFinite, positive=n=>f(n)&&n>0, safeString=x=>typeof x==='string';
const DRAFT_REASONS=new Set(['working','gaps','cancelled','error']), GAP_REASONS=new Set(['weak','weak-passed','unrecognized','response-lost']);
const keyOK=x=>typeof x==='string'&&/^km1:[a-f0-9]{64}$/.test(x);
let ready=null;
function connect(){
 if(ready)return ready;
 ready=new Promise((resolve,reject)=>{
  let req,settled=false;
  const fail=()=>{if(settled)return;settled=true;clearTimeout(timer);{let reason;try{reason=req?.error}catch{}reject(reason||Error('storage-unavailable'))}};
  const timer=setTimeout(fail,5000);
  try{req=indexedDB.open(DB,1)}catch(e){clearTimeout(timer);reject(e);return}
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'})};
  req.onerror=fail;req.onblocked=fail;
  req.onsuccess=()=>{const db=req.result;if(settled){db.close();return}settled=true;clearTimeout(timer);db.onversionchange=()=>{db.close();ready=null};db.onclose=()=>{ready=null};resolve(db)};
 }).catch(e=>{ready=null;throw e});
 return ready;
}
async function access(mode,action){
 const db=await connect();
 return new Promise((resolve,reject)=>{
  let tx,result,done=false;
  const finish=(ok,value)=>{if(done)return;done=true;clearTimeout(timer);ok?resolve(value):reject(value||Error('storage-unavailable'))};
  const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(false,Error('storage-timeout'))},8000);
  try{tx=db.transaction(STORE,mode);tx.oncomplete=()=>finish(true,result);tx.onabort=()=>finish(false,tx.error);tx.onerror=()=>finish(false,tx.error);
   action(tx.objectStore(STORE),v=>{result=v},e=>{try{tx.abort()}catch{}finish(false,e)});
  }catch(e){try{tx?.abort()}catch{}finish(false,e)}
 });
}
function bounds(x,a,b,limit){return f(x[a])&&f(x[b])&&x[a]>=0&&x[b]>x[a]&&x[b]<=limit+.5}
export function cleanRecord(raw){
 if(!raw||![1,2].includes(raw.version)||!safeString(raw.id)||!raw.id||raw.id.length>100||!positive(raw.createdAt)||raw.createdAt>8.64e15||!positive(raw.updatedAt)||raw.updatedAt>8.64e15||!safeString(raw.name)||!raw.name||!LANGS.has(raw.language)||!MODELS.has(raw.model)||!Array.isArray(raw.segments)||!raw.segments.length||!Number.isSafeInteger(raw.sourceSize)||raw.sourceSize<=0||raw.sourceSize>1_000_000_000)return null;
 const duration=positive(raw.duration)&&raw.duration<=3600.5?raw.duration:null,limit=duration||3600.5;
 // v1 was completed-only. New drafts use v2 so a cached/rolled-back v1
 // reader cannot misclassify them as complete.
 const state=raw.version===1?'complete':raw.state,draftReason=state==='draft'?raw.draftReason:null;
 if(!['complete','draft'].includes(state)||(raw.version===1&&raw.state!=null&&raw.state!=='complete'))return null;
 const gaps=[];
 if(raw.version===2){
  if(!Array.isArray(raw.gaps)||typeof raw.processedToEnd!=='boolean')return null;
  for(const g of raw.gaps){if(!g||!GAP_REASONS.has(g.reason)||!bounds(g,'start','end',limit))return null;gaps.push({start:g.start,end:g.end,reason:g.reason})}
  if(state==='complete'&&(gaps.length||raw.draftReason!=null||!raw.processedToEnd))return null;
  if(state==='draft'&&(!DRAFT_REASONS.has(draftReason)||(draftReason==='gaps'?(!gaps.length||!raw.processedToEnd):raw.processedToEnd)))return null;
 }
 const provenance=raw.model==='base-word'&&raw.wordTiming==='whisper-dtw'?'whisper-dtw':['groq-large','groq-turbo'].includes(raw.model)&&raw.wordTiming==='groq-verbose-json-v1'?'groq-verbose-json-v1':null;
 const segments=[];let prev=0,prevWords=0,allTimed=true;
 for(const v of raw.segments){
  if(!v||!safeString(v.text))return null;
  const row={text:v.text},cloudMarked=['groq-large','groq-turbo'].includes(raw.model)&&['overlap','timing'].includes(v.reviewReason),cloudReview=state==='draft'&&cloudMarked;if(cloudReview||cloudMarked&&v.reviewReason==='timing')row.reviewReason=v.reviewReason;
  const ordered=bounds(v,'start','end',limit)&&v.start>=prev-.021;
  if(bounds(v,'start','end',limit)&&(ordered||cloudReview)){row.start=v.start;row.end=v.end;prev=Math.max(prev,v.end);if(['groq-large','groq-turbo'].includes(raw.model)&&v.timingKind==='word-range')row.timingKind='word-range'}
  if(!ordered)allTimed=false;
  if(bounds(v,'sourceStart','sourceEnd',limit)){row.sourceStart=v.sourceStart;row.sourceEnd=v.sourceEnd}
  if(provenance&&Array.isArray(v.words)&&f(row.start)&&f(row.end)){
   const words=[];let lo=0,last=cloudReview?row.start:Math.max(row.start,prevWords),valid=true;
   for(const w of v.words){
    if(!w||!Number.isSafeInteger(w.lo)||!Number.isSafeInteger(w.hi)||w.lo<lo||w.hi<=w.lo||w.hi>row.text.length||!bounds(w,'start','end',limit)||w.start<last-.000001||w.start<row.start-.000001||w.end>row.end+.000001||w.end-w.start>2.501){valid=false;break}
    words.push({lo:w.lo,hi:w.hi,start:w.start,end:w.end});lo=w.hi;last=w.end;
   }
   if(valid&&words.length){row.words=words;prevWords=Math.max(prevWords,last)}
  }
  segments.push(row);
 }
 return {version:raw.version,state,draftReason,gaps,...(state==='draft'&&['groq-large','groq-turbo'].includes(raw.model)&&raw.audioProcessed===true?{audioProcessed:true}:{}),processedToEnd:raw.version===1||raw.processedToEnd,id:raw.id,createdAt:raw.createdAt,updatedAt:Math.max(raw.createdAt,raw.updatedAt),name:raw.name,language:raw.language,model:raw.model,sourceSize:raw.sourceSize,duration,wordTiming:provenance,timed:raw.timed===true&&allTimed,hasEnds:raw.hasEnds===true&&raw.timed===true&&allTimed,audioKey:keyOK(raw.audioKey)?raw.audioKey:null,segments};
}
function writeRequest(s,record,done,fail){try{const req=s.put(record);req.onsuccess=()=>done(true);req.onerror=()=>fail(req.error)}catch(e){fail(e)}}
function doSave(record,create,once=false){
 const clean=cleanRecord(record);
 if(!clean||(create&&!clean.segments.some(s=>s.text.trim())))throw Error('invalid-record');
 return access('readwrite',(s,done,fail)=>{
  const q=s.get(clean.id);q.onerror=()=>fail(q.error);q.onsuccess=()=>{
   const raw=q.result,old=cleanRecord(raw);
   // A tiny content-free tombstone prevents a delayed create/retry from
   // resurrecting an explicitly deleted record. Older readers ignore v0.
   if(raw?.version===0&&raw.deleted===true){done(false);return}
   if(once&&raw){done(false);return}
   if(!old){if(raw||!create){done(false);return}writeRequest(s,clean,done,fail);return}
   // Never let a stale working snapshot downgrade a completed result. Also
   // refuse an older cross-tab edit rather than silently losing newer text.
   if(old.state==='complete'&&clean.state==='draft'||old.updatedAt>clean.updatedAt||old.createdAt!==clean.createdAt){fail(Error('stale-history'));return}
   writeRequest(s,{...clean,audioKey:old.audioKey||clean.audioKey},done,fail);
  };
 });
}
export async function createRecord(record){return doSave(record,true)}
// A deterministic acknowledged-checkpoint ID cannot create a duplicate or
// overwrite an existing edited/tombstoned transcript.
export async function createRecordOnce(record){return doSave(record,true,true)}
export async function updateRecord(record){return doSave(record,false)}
export async function setFingerprint(id,key){
 if(!keyOK(key))return false;
 return access('readwrite',(s,done,fail)=>{const q=s.get(id);q.onerror=()=>fail(q.error);q.onsuccess=()=>{const old=cleanRecord(q.result);if(!old){done(false);return}writeRequest(s,{...old,audioKey:key},done,fail)}});
}
export async function getRecord(id){return access('readonly',(s,done,fail)=>{const q=s.get(id);q.onsuccess=()=>done(cleanRecord(q.result));q.onerror=()=>fail(q.error)})}
export async function listRecords(){return access('readonly',(s,done,fail)=>{const q=s.getAll();q.onsuccess=()=>done(q.result.map(cleanRecord).filter(Boolean).sort((a,b)=>b.createdAt-a.createdAt||b.id.localeCompare(a.id)));q.onerror=()=>fail(q.error)})}
export async function deleteRecord(id){if(!safeString(id)||!id||id.length>100)throw Error('invalid-record');return access('readwrite',(s,done,fail)=>writeRequest(s,{version:0,id,deleted:true},done,fail))}
// SHA-256 over fixed 8-MiB chunks, then a domain-separated digest of the
// ordered chunk hashes and exact byte length. Memory stays bounded for 1 GB.
export async function fingerprint(file,signal){
 if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>1_000_000_000||!crypto.subtle)throw Error('fingerprint-unavailable');
 const step=8*1024*1024,n=Math.ceil(file.size/step),prefix=new TextEncoder().encode('KotobaAudioKey1:'+file.size+':'+step+':'),all=new Uint8Array(prefix.length+32*n);all.set(prefix);
 for(let i=0;i<n;i++){if(signal?.aborted)throw new DOMException('Cancelled','AbortError');const data=await file.slice(i*step,Math.min(file.size,(i+1)*step)).arrayBuffer();all.set(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),prefix.length+i*32)}
 if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
 return 'km1:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',all)),x=>x.toString(16).padStart(2,'0')).join('');
}
