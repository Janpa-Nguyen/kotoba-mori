// Durable client-side orchestration, with server-side per-part P3+ reservations.
// No audio bytes in journal; unknown billable outcome never retried.
import {planDurableQueue,mergeQueue,queueReview,recoveryGap} from './groq-queue-plan.js';
const states=['new','starting','active','abandoning','done','stopped'],uuid=/^[a-zA-Z0-9-]{32,64}$/,digest=/^[a-f0-9]{64}$/;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
export const INDEPENDENT_RUN_ENGINE_GUARD='independent-run-v1';
export const MULTI_JOB_ENGINE_GUARD='multi-slot-v1';
export const PCM130_ENGINE_GUARD='pcm130-v2';
export const REACTIVE_ENGINE_GUARD='reactive-slot-v1';
const runNonceOK=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
export const SAFE_WAIT=['budget-wait','key-wait','quota-wait','job-active'];
const waitReasonOK=x=>SAFE_WAIT.includes(x)||x==='stored-wait';
function validRow(row){return row&&typeof row.text==='string'&&row.text.length<=100000}
const knownIndices=p=>[...p.outputs.map((_,i)=>i),...(p.lane?.buffer||[]).map(o=>o.index)].sort((a,b)=>a-b);
const sameIndices=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const listOK=(xs,total)=>Array.isArray(xs)&&xs.every((x,i)=>int(x,0,total-1)&&(!i||x>xs[i-1]));
function validOutput(o,i,ch){return o?.code==='chunk-complete'&&o.index===i&&typeof o.terminal==='boolean'&&typeof o.timed==='boolean'&&(o.wordTiming===null||o.wordTiming==='groq-verbose-json-v1')&&
  Array.isArray(o.segments)&&o.segments.length<=10000&&o.segments.every(validRow)&&JSON.stringify(o).length<=1_000_000;
}
export function newQueue({id,owner,fileKey,samples,model,lang,runNonce,planVersion,scheduler,jobId,now=Date.now,previousJobs=[]}){
 const plan=planDurableQueue(samples,planVersion);return {...(scheduler===REACTIVE_ENGINE_GUARD?{version:2,scheduler}:{version:1}),...(planVersion!==undefined?{planVersion}:{}),id,owner,fileKey,samples,model,lang,...(runNonce!==undefined?{runNonce}:{}),createdAt:now(),parts:plan.parts.map((_,i)=>({id:jobId(),phase:'new',outputs:[],pending:null,waitUntil:0,reason:null,...(previousJobs[i]?{previousJob:previousJobs[i]}:{})}))};
}
export function validateQueue(q,{id,owner,fileKey,samples,model,lang,runNonce,planVersion,scheduler}){
 const reactive=scheduler===REACTIVE_ENGINE_GUARD;
 if(scheduler!==undefined&&(!reactive||planVersion!==PCM130_ENGINE_GUARD||runNonce===undefined))throw Error('queue-journal-invalid');
 if(!q||q.version!==(reactive?2:1)||q.scheduler!==scheduler||q.id!==id||q.owner!==owner||q.fileKey!==fileKey||q.samples!==samples||q.model!==model||q.lang!==lang||q.runNonce!==runNonce||q.planVersion!==planVersion||planVersion!==undefined&&(planVersion!==PCM130_ENGINE_GUARD||runNonce===undefined)||runNonce!==undefined&&!runNonceOK(runNonce)||
 !digest.test(id)||!digest.test(owner)||!/^km1:[a-f0-9]{64}$/.test(fileKey)||!int(q.createdAt,1,Number.MAX_SAFE_INTEGER))throw Error('queue-journal-invalid');
 const plan=planDurableQueue(samples,planVersion);
 if(!Array.isArray(q.parts)||q.parts.length!==plan.parts.length||new Set(q.parts.map(p=>p.id)).size!==q.parts.length)throw Error('queue-journal-invalid');
 for(let i=0;i<q.parts.length;i++){
  const p=q.parts[i],part=plan.parts[i],total=part.plan.chunks.length;
  if(!p||!uuid.test(p.id)||p.progressiveBudget!==undefined&&(p.progressiveBudget!==true||!p.lane||['new'].includes(p.phase))||p.previousJob!==undefined&&(runNonce!==undefined||!uuid.test(p.previousJob)||p.previousJob===p.id)||p.localOnly!==undefined&&(p.localOnly!==true||p.phase!=='stopped'||p.reason!=='abandoned'||p.outputs?.length!==0||p.pending!==null)||!states.includes(p.phase)||!Array.isArray(p.outputs)||p.outputs.length>total||
   !p.outputs.every((o,j)=>validOutput(o,j,part.plan.chunks[j])&&(p.lane||o.terminal===(j===total-1)))||
   !(p.pending===null||p.pending===p.outputs.length&&p.pending<total)||!int(p.waitUntil,0,Number.MAX_SAFE_INTEGER)||p.waitReason!==undefined&&(!waitReasonOK(p.waitReason)||p.phase!=='new'||!p.waitUntil)||
   (p.phase==='done'&&(p.outputs.length!==total||p.pending!==null))||
   (['new','starting'].includes(p.phase)&&(p.outputs.length!==0||p.pending!==null))||
   (p.phase!=='new'&&p.waitUntil!==0)||(p.phase==='active'&&p.outputs.length===total)||
   (i>0&&p.phase!=='new'&&q.parts[i-1].phase!=='done'))throw Error('queue-journal-invalid');
  if(p.lane!==undefined){
   const l=p.lane;if(!l||!int(l.limit,1,4)||!listOK(l.pending,total)||!Array.isArray(l.buffer)||p.pending!==null||
    !l.buffer.every((o,k)=>int(o?.index,p.outputs.length+1,total-1)&&(!k||o.index>l.buffer[k-1].index)&&validOutput(o,o.index,part.plan.chunks[o.index]))||
    l.pending.some(x=>x<p.outputs.length||l.buffer.some(o=>o.index===x))||l.pending.length>l.limit||
    [...p.outputs,...l.buffer].filter(o=>o.terminal).length>1||
    (p.phase==='done'&&(l.pending.length||l.buffer.length||p.outputs.filter(o=>o.terminal).length!==1))||
    (['new','starting'].includes(p.phase)&&(l.pending.length||l.buffer.length)))throw Error('queue-journal-invalid');
  }
  if(reactive){if(p.lane? !validReactiveLane(p,total):!['new','stopped'].includes(p.phase))throw Error('queue-journal-invalid')}else if(p.lane?.attempts!==undefined)throw Error('queue-journal-invalid');
   if(p.parallelRecovery!==undefined){
   const a=p.parallelRecovery,known=knownIndices(p);
   if(!p.lane||!a||Object.keys(a).length!==5||!digest.test(a.ticket)||!listOK(a.known,total)||!sameIndices(a.known,known)||!listOK(a.pending,total)||!listOK(a.missing,total)||a.known.some(x=>a.pending.includes(x))||a.missing.some(x=>!a.pending.includes(x))||typeof a.terminal!=='boolean'||
    (a.terminal?(p.phase!=='stopped'||p.reason!=='abandoned'||p.lane.pending.length):(p.phase!=='abandoning'||!sameIndices(p.lane.pending,a.pending))))throw Error('queue-journal-invalid');
  }
  if(p.recovery!==undefined){
   const r=p.recovery;if(!r||Object.keys(r).length!==5||!digest.test(r.ticket)||r.local!==p.outputs.length||!int(r.next,r.local,r.local+(r.pending===null?0:1))||(r.next>=total&&!(r.terminal===true&&r.next===total&&r.local===total-1&&r.pending===r.local))||!(r.pending===null||r.pending===r.local)||typeof r.terminal!=='boolean'||
    (r.terminal?(p.phase!=='stopped'||p.reason!=='abandoned'||p.pending!==null):(p.phase!=='abandoning'||p.pending!==r.pending)))throw Error('queue-journal-invalid');
  }
 }
 return plan;
}
// Version 2 journal only: every possibly dispatched nonce stays durable.
// First definite provider 429 or committed no-send deferral may authorize one retry/index, two per job.
// Disposable preflight records are removed ONLY on exact no-grant receipt.
const retryableAttempt=a=>a?.state==='rejected'||a?.state==='deferred';
function validReactiveLane(p,total){
 const l=p.lane,as=l.attempts;if(!Array.isArray(as)||as.length>total+2||as.filter(retryableAttempt).length>2||new Set(as.map(a=>a?.nonce)).size!==as.length)return false;
 const by=new Map(),known=knownIndices(p),recover=p.parallelRecovery;
 let retries=0;
 for(const a of as){
  if(!a||!int(a.index,0,total-1)||!runNonceOK(a.nonce)||!['pending','complete','rejected','deferred','closed'].includes(a.state)||
   !Object.hasOwn(a,'previous')||a.previous!==null&&!runNonceOK(a.previous))return false;
  const exact=retryableAttempt(a)?['index','nonce','previous','state','retryAfter','retryUntil']:a.state==='closed'?['index','nonce','previous','state','missing']:['index','nonce','previous','state'];
  if(Object.keys(a).length!==exact.length||exact.some(k=>!Object.hasOwn(a,k)))return false;
  const old=by.get(a.index);
  if(old){if(!retryableAttempt(old)||a.previous!==old.nonce||old.previous!==null||++retries>2)return false}
  else if(a.previous!==null)return false;
  if(retryableAttempt(a)&&(a.previous!==null||!int(a.retryAfter,1,31*86400)||!int(a.retryUntil,1,Number.MAX_SAFE_INTEGER)))return false;
  if(a.state==='closed'&&(!recover?.terminal||p.phase!=='stopped'||p.reason!=='abandoned'||!Array.isArray(recover.pending)||!Array.isArray(recover.missing)||!recover.pending.includes(a.index)||typeof a.missing!=='boolean'||a.missing!==recover.missing.includes(a.index)))return false;
  by.set(a.index,a);
 }
 const pend=[...by.values()].filter(a=>a.state==='pending').map(a=>a.index).sort((a,b)=>a-b),complete=[...by.values()].filter(a=>a.state==='complete').map(a=>a.index).sort((a,b)=>a-b);
 if(!sameIndices(pend,l.pending)||!sameIndices(complete,known))return false;
 for(const o of [...p.outputs,...l.buffer])if(by.get(o.index)?.nonce!==o.attempt)return false;
 if(['new','starting'].includes(p.phase)&&as.length)return false;
 return true;
}
const reactiveLane=l=>Array.isArray(l?.attempts);
const expectedScheduler=(v,p)=>v?.scheduler===(reactiveLane(p.lane)?REACTIVE_ENGINE_GUARD:undefined);
const latestAttempt=(l,i)=>l.attempts.filter(a=>a.index===i).at(-1);
function closeReactivePending(p,missing){
 if(!reactiveLane(p.lane))return;
 for(const a of p.lane.attempts)if(a.state==='pending'){a.state='closed';a.missing=missing.includes(a.index)}
}
// All child chunks have disjoint core intervals within a part. Intersect
// with exclusive global part ownership so 2 seconds at seams cannot count twice.
export function acknowledgedCoreSamples(plan,records){
 let n=0;
 for(let i=0;i<plan.parts.length;i++){
  const p=plan.parts[i],indices=knownIndices(records[i]||{outputs:[]});
  for(const ch of indices.map(k=>p.plan.chunks[k]))n+=Math.max(0,Math.min(p.coreB,p.from+ch.coreB)-Math.max(p.coreA,p.from+ch.coreA));
 }
 return n;
}
const check=s=>{if(s?.aborted)throw Error('queue-paused')};
const waitSecs=(n)=>int(n,1,31*86400)?n:null;
function waveBudget(v,total,next,limit,known){
 const q=v?.budgetWave;
 if(!q||typeof q!=='object'||Object.keys(q).length!==4||q.fundedCount!==known.length||!listOK(q.eligible,total)||q.eligible.length>limit||
  q.eligible.some(i=>i<next||i>=Math.min(total,next+limit)||known.includes(i))||
  (q.eligible.length?(q.retryAfter!==null||q.waitKind!==null):q.waitKind==='review'?q.retryAfter!==null:!['budget','turn','key','rpm','provider'].includes(q.waitKind)||!waitSecs(q.retryAfter)))return null;
 return q;
}
const resumableView=v=>v?.state==='active'||v?.state==='parked'&&v.parked===true&&v.budgetWave!==undefined;
function markFunded(p,v,total){
 if(reactiveLane(p.lane)&&v?.budgetWave===undefined)throw Error('queue-reconcile-required');
 if(v?.budgetWave!==undefined){
  if(!p.lane||!waveBudget(v,total,p.outputs.length,p.lane.limit,knownIndices(p)))throw Error('queue-reconcile-required');
  p.progressiveBudget=true;
 }else if(p.progressiveBudget===true)throw Error('queue-reconcile-required');
}
const waitText=k=>k==='provider'?'Groq yêu cầu chờ':k==='rpm'?'Chờ giới hạn 10 yêu cầu/phút':k==='budget'?'Chờ hạn mức âm thanh/chi phí dùng chung':k==='key'?'Chờ khung giờ tiếp theo của khóa API':k==='window'?'Chờ ô xử lý trống':'Chờ lượt dùng chung đang xử lý';
export async function runQueue({scope,load,save,create=save,jobId,call,prepareChunk=async()=>undefined,hashesFor,overlapsFor,parallelLimit=0,multiRun=false,bytesFor,signal,progress=()=>{},partial=()=>{},attemptNonce=()=>crypto.randomUUID(),now=Date.now,sleep=s=>new Promise(r=>setTimeout(r,s*1000))}){
 let q=await load();if(!q){q=newQueue({...scope,jobId,now});validateQueue(q,scope);await create(q)}const plan=validateQueue(q,scope);
 const known=()=>q.parts.reduce((n,p)=>n+knownIndices(p).length,0),state=(msg)=>progress(msg,acknowledgedCoreSamples(plan,q.parts)/plan.samples);
 const persist=async()=>{validateQueue(q,scope);await save(structuredClone(q))};
 const view=()=>attemptReceipt(q,queueReview(plan,q.parts,'incomplete'),plan);
 const initial=view();if(known())state('Đã lưu '+known()+'/'+plan.requests+' đoạn.');if(initial.hasSpeech)partial(initial);
 async function delay(p,seconds,reason=p.waitReason||'stored-wait'){
  if(!waitReasonOK(reason))throw Error('queue-reconcile-required');
  p.waitUntil=Math.max(p.waitUntil,now()+seconds*1000);p.waitReason=reason;p.phase='new';await persist();
  const why=({'budget-wait':'Chờ hạn mức an toàn của web','quota-wait':'Chờ theo phản hồi Groq trước đó','key-wait':'Chờ khung giờ tiếp theo của khóa API','job-active':'Chờ lượt đang chạy','stored-wait':'Chờ theo lượt đã lưu'})[reason];
  while(now()<p.waitUntil){check(signal);const left=Math.ceil((p.waitUntil-now())/1000);state('Đã lưu '+known()+'/'+plan.requests+' đoạn · '+why+' '+Math.floor(left/60)+' phút '+left%60+' giây. Tự tiếp tục.');await sleep(Math.min(5,left),signal)}
  check(signal);p.waitUntil=0;delete p.waitReason;await persist();
 }
 async function inspect(p){
  const a=await call(p.id,'inspect',new Uint8Array(0),0);
  if(a.status===404&&a.data.code==='job-not-found')return null;
  if(a.status!==200||a.data.code!=='job-view')throw Error('queue-reconcile-required');
  return a.data;
 }
 // Only exact local preflight rejects may wait/retry; upstream 429, 401,
 // ambiguous ACK, and all other failures STOP, preserving acknowledged data.
 for(let i=0;i<plan.parts.length;i++){
  check(signal);const p=q.parts[i],part=plan.parts[i],total=part.plan.chunks.length;
  if(p.phase==='done')continue;
  if(['stopped','abandoning'].includes(p.phase)||p.pending!==null||p.lane?.pending.length)throw Object.assign(Error(p.reason==='abandoned'?'queue-abandoned':'queue-reconcile-required'),{known:view()});
  if(p.phase==='starting'||p.phase==='active'){
   const v=await inspect(p);
   // A repeated start contains only hashes, no audio. A racing previous
   // start is serialized by the exact same job ID; duplicate is inspect-only.
   if(p.phase==='starting'&&!v){p.phase='new';await persist()}
   else if(resumableView(v)&&!v.recoveryRequired&&!v.inFlight&&!v.cancelPending&&v.next===p.outputs.length&&v.count===total&&v.planVersion===q.planVersion&&expectedScheduler(v,p)&&(!p.lane||v.parallel===p.lane.limit&&!v.closing&&sameIndices(v.completed,knownIndices(p))&&sameIndices(v.pending,[])) ){markFunded(p,v,total);p.phase='active';await persist()}
   else throw Object.assign(Error('queue-reconcile-required'),{known:view()});
  }
  if(p.phase==='new'){
   // A fresh explicit user Run (after file/account/model validation and
   // consent) may re-quote this known pre-start wait with the SAME job ID.
   // The persisted v10 all-part timer is not authoritative after a release;
   // only the server decides budget/cooldown, and no audio is sent here.
   // Active/starting/unknown checkpoints were fenced above, never reset.
   if(p.waitUntil){state('Đang kiểm tra lại lượt đã lưu…');p.waitUntil=0;delete p.waitReason;await persist()}
   state('Đang chuẩn bị âm thanh phần '+(i+1)+' / '+plan.parts.length+'…');const hashes=await hashesFor(part);check(signal);
   if(!Array.isArray(hashes)||hashes.length!==total||hashes.some(x=>!digest.test(x)))throw Error('queue-hashes');
   if(parallelLimit&&(multiRun||total>1)&&!p.lane)p.lane={limit:Math.min(4,parallelLimit,...(multiRun?[total]:[])),pending:[],buffer:[],...(q.scheduler===REACTIVE_ENGINE_GUARD?{attempts:[]}:{})};
   let overlaps=null;
   if(p.lane){
    if(!overlapsFor||parallelLimit<p.lane.limit)throw Error('queue-configuration-changed');
    overlaps=await overlapsFor(part);check(signal);if(!Array.isArray(overlaps)||overlaps.length!==total-1||overlaps.some(h=>!digest.test(h)))throw Error('queue-hashes');
   }
   const manifest=new TextEncoder().encode(JSON.stringify({samples:part.to-part.from,hashes,...(q.planVersion!==undefined?{planVersion:q.planVersion}:{}),...(p.previousJob?{previousJob:p.previousJob}:q.runNonce!==undefined?{independentRun:'v1'}:{}),...(p.lane?{parallel:p.lane.limit,overlaps,scheduler:q.scheduler===REACTIVE_ENGINE_GUARD?REACTIVE_ENGINE_GUARD:multiRun?'multi-slot-v1':'parked-slot-v1'}:{})}));
   for(;;){
    check(signal);p.phase='starting';await persist();state('Chuẩn bị phần '+(i+1)+' / '+plan.parts.length+'…');
    const a=await call(p.id,'start',manifest,0);
    if(a.status===200&&a.data.code==='reserved'&&a.data.count===total&&a.data.planVersion===q.planVersion&&expectedScheduler(a.data,p)&&a.data.billedSeconds===part.plan.billed&&(!p.lane||a.data.parallel===p.lane.limit)){markFunded(p,a.data,total);p.phase='active';await persist();break}
    if(a.status===409&&a.data.code==='client-update-required')throw Error('queue-preference-update');
    if(a.status===409&&a.data.code==='duplicate-job'){
     const v=await inspect(p);if(resumableView(v)&&!v.recoveryRequired&&!v.inFlight&&!v.cancelPending&&v.next===0&&v.count===total&&v.planVersion===q.planVersion&&expectedScheduler(v,p)&&(!p.lane||v.parallel===p.lane.limit&&!v.closing&&sameIndices(v.completed,[])&&sameIndices(v.pending,[]))){markFunded(p,v,total);p.phase='active';await persist();break}
     if(plan.parts.length===1&&!v){
      // The exact payload was already accepted under a different ID, but
      // no local/verified predecessor exists. No replay, no invented link.
      p.phase='stopped';p.reason='duplicate-job';await persist();throw Error('queue-duplicate-job');
     }
     throw Object.assign(Error('queue-reconcile-required'),{known:view()})
    }
    if(a.status===429&&SAFE_WAIT.includes(a.data.code)){
     const secs=a.data.code==='job-active'?(waitSecs(a.data.retryAfter)||60):waitSecs(a.data.retryAfter);
     p.phase='new';await persist();if(!secs)throw Object.assign(Error('queue-limit-wait'),{known:view()});
     await delay(p,secs,a.data.code);continue
    }
    throw Object.assign(Error('queue-'+String(a.data.code||'unknown')),{known:view()});
   }
  }
  if(p.lane){
   if(parallelLimit<p.lane.limit)throw Error('queue-configuration-changed');
   await runParallelPart({p,part,persist,call,prepareChunk,bytesFor,signal,progress:state,partial:()=>{const draft=view();if(draft.hasSpeech)partial(draft)},known:view,attemptNonce,now,sleep});
   continue;
  }
  while(p.outputs.length<total){
   check(signal);const ix=p.outputs.length;state('Đang mã hóa phần '+(i+1)+'/'+plan.parts.length+' · đoạn '+(ix+1)+'/'+total+'…');
   const body=await bytesFor(part,part.plan.chunks[ix]);check(signal);
   // Bounded auth happens BEFORE the pending checkpoint. A failure here
   // provably sends no chunk; a later uncertain dispatch still stays fenced.
   const prepared=await prepareChunk(part,ix);check(signal);
   p.pending=ix;await persist();
   // If the page crashes after the provider request, pending remains in
   // storage. It is intentionally never cleared by a mere status response.
   let a;try{a=await call(p.id,'chunk',body,ix,prepared)}catch{throw Object.assign(Error('queue-reconcile-required'),{known:view()})}
   if(a.status===429&&waitSecs(a.data.retryAfter)&&(a.data.code==='preflight-rpm'&&a.data.retryAfter<=60||a.data.code==='preflight-budget'&&a.data.notDispatched===true||a.data.code==='preflight-window'&&a.data.notDispatched===true&&a.data.retryAfter<=60)){
    // Proven no upstream attempt. Clear only on this explicit receipt.
    p.pending=null;await persist();const end=now()+a.data.retryAfter*1000;
    while(now()<end){check(signal);state('Đang chờ lượt · '+Math.ceil((end-now())/1000)+' giây. Tự tiếp tục.');await sleep(Math.min(5,Math.ceil((end-now())/1000)),signal)}continue
   }
   if(a.status!==200||!validOutput(a.data,ix,part.plan.chunks[ix])||a.data.terminal!==(ix===total-1)){
    p.phase='stopped';p.reason=String(a.data.code||'unknown');await persist();
    throw Object.assign(Error('queue-'+p.reason),{known:view()})
   }
   p.outputs.push(a.data);p.pending=null;if(a.data.terminal)p.phase='done';await persist();state('Đã xử lý '+known()+' / '+plan.requests+' đoạn.');
   const draft=view();if(draft.hasSpeech)partial(draft);
  }
 }
 state('Đang đối chiếu mốc giữa các phần…');return attemptReceipt(q,mergeQueue(plan,q.parts),plan);
}

// User-initiated release of only a verified idle checkpoint. Never called
// automatically; it keeps all acknowledged text and the full reservation.
// An unacknowledged abandon is durable 'abandoning'; no repeat mutation.
export async function abandonKnownQueue({scope,load,save,call,confirmAbandon}){
 const q=await load();if(!q)throw Error('queue-not-found');const plan=validateQueue(q,scope);
 const p=q.parts.find(p=>p.phase!=='done');if(!p)throw Error('queue-already-done');
 if(p.lane&&p.phase!=='new')throw Error('queue-reconcile-required');
 if(!['new','active'].includes(p.phase)||p.pending!==null)throw Error('queue-reconcile-required');
 if(p.phase==='active'){
  const result=await call(p.id,'inspect',new Uint8Array(0),0),v=result.data;
  if(result.status!==200||v.code!=='job-view'||v.state!=='active'||v.inFlight||v.cancelPending||v.next!==p.outputs.length)
   throw Error('queue-reconcile-required');
 }
 if(!await confirmAbandon())throw Error('queue-abandon-declined');
 const localOnly=p.phase==='new';
 if(p.phase==='active'){
  p.phase='abandoning';await save(structuredClone(q));
  const r=await call(p.id,'abandon',new Uint8Array(0),p.outputs.length);
  if(r.status!==200||r.data.code!=='abandoned-known'||r.data.next!==p.outputs.length)throw Error('queue-reconcile-required');
 }
 p.phase='stopped';p.waitUntil=0;delete p.waitReason;p.reason='abandoned';if(localOnly)p.localOnly=true;await save(structuredClone(q));
 return attemptReceipt(q,queueReview(plan,q.parts,'abandoned'),plan);
}

// Explicit reconciliation of an exact stopped/pending journal. Server proof
// is derived from the locally re-decoded exact file (hashes only, no audio).
// No retries after uncertain abandonment. A later inspect can CLOSE ONLY the
// local record if the exact cancellation is already durably acknowledged.
export async function recoverStoppedQueue({scope,load,save,call,proofFor,confirmAbandon}){
 const q=await load();if(!q)throw Error('queue-not-found');const plan=validateQueue(q,scope);
 const i=q.parts.findIndex(p=>p.phase!=='done');if(i<0)throw Error('queue-already-done');const p=q.parts[i],part=plan.parts[i];
 if(p.phase==='new')return abandonKnownQueue({scope,load,save,call,confirmAbandon});
 if(p.lane)return recoverParallelQueue({q,p,part,plan,scope,save,call,proofFor,confirmAbandon});
 if(p.phase==='stopped'&&p.reason==='abandoned')throw Error('queue-abandoned');
 if(!['active','stopped','starting','abandoning'].includes(p.phase)||p.phase==='abandoning'&&!p.recovery)throw Error('queue-reconcile-required');
 const persist=async()=>{validateQueue(q,scope);await save(structuredClone(q))};
 const proof=await proofFor(part);if(!digest.test(proof))throw Error('queue-reconcile-required');
 const local=p.outputs.length,pending=p.pending,previous=p.recovery,total=part.plan.chunks.length;
 const meta={proof,pending,ticket:previous?.ticket||''};
 const a=await call(p.id,'recover-inspect',new Uint8Array(0),local,meta),v=a.data;
 const nextOK=v&&int(v.next,local,local+(pending===null?0:1))&&(v.next<total||v.code==='recovery-terminal-known'&&v.next===total&&pending===local)&&v.count===total;
 const finish=async()=>{
  p.recovery.terminal=true;p.pending=null;p.phase='stopped';p.waitUntil=0;delete p.waitReason;p.reason='abandoned';await persist();
  return attemptReceipt(q,queueReview(plan,q.parts,'abandoned'),plan);
 };
 if(previous){
  // Never repeat an uncertain mutation, even if the server still says active.
  if(a.status===200&&v.code==='recovery-terminal'&&nextOK&&v.next===previous.next)return finish();
  throw Error('queue-reconcile-required');
 }
 if(a.status!==200||!['recovery-view','recovery-terminal-known'].includes(v.code)||!nextOK||!digest.test(v.ticket))throw Error('queue-reconcile-required');
 const gap=recoveryGap(part,local,v.next);
 if(!await confirmAbandon({local,next:v.next,missing:gap,quarantined:v.quarantined===true,terminalKnown:v.code==='recovery-terminal-known'}))throw Error('queue-abandon-declined');
 if(v.code==='recovery-terminal-known'){
  // Server positively finished the original request. Close only local
  // checkpoint after confirmation, with exact lost response range. No
  // provider request, no cancel/abandon mutation, no invented text.
  p.phase='stopped';p.waitUntil=0;delete p.waitReason;p.reason='abandoned';p.recovery={local,next:v.next,pending,ticket:v.ticket,terminal:true};p.pending=null;await persist();
  return attemptReceipt(q,queueReview(plan,q.parts,'abandoned'),plan);
 }
 p.phase='abandoning';p.waitUntil=0;delete p.waitReason;p.recovery={local,next:v.next,pending,ticket:v.ticket,terminal:false};await persist();
 const r=await call(p.id,'recover-abandon',new Uint8Array(0),local,{...meta,ticket:v.ticket});
 if(r.status!==200||r.data.code!=='recovery-abandoned'||r.data.next!==v.next||r.data.count!==total)throw Error('queue-reconcile-required');
 return finish();
}

export const attemptReceipt=(q,out,plan)=>({...out,attemptId:q.parts[0].id,attemptCreatedAt:q.createdAt,knownChunks:q.parts.reduce((n,p)=>n+knownIndices(p).length,0),contiguousChunks:q.parts.reduce((n,p)=>n+p.outputs.length,0),totalChunks:plan.requests});
export function restartAllowed(q){
 if(!q)return false;
 const first=q.parts.find(p=>p.phase!=='done');
 return !first||first.phase==='stopped'&&first.reason==='abandoned';
}
// Explicit new attempt only after fresh consent and positive terminal checks.
// Each matching prior part gets its exact terminal predecessor; unused parts
// have no predecessor. Stale/unknown/unverified states never create a run.
export async function restartQueue({scope,old,proofFor,inspect,replace,jobId,now=Date.now}){
 const plan=validateQueue(old,scope);if(old.runNonce!==undefined||!restartAllowed(old))throw Error('queue-reconcile-required');
 const previousJobs=[];
 for(let i=0;i<old.parts.length;i++){
  const p=old.parts[i],part=plan.parts[i];let prior=p.phase==='new'||p.localOnly?p.previousJob:null;
  if(!prior&&(p.phase==='done'||p.phase==='stopped'&&!p.localOnly))prior=p.id;
  if(!prior){previousJobs.push(null);continue}
  const proof=await proofFor(part);
  if(!digest.test(proof))throw Error('queue-reconcile-required');
  let r=await inspect(prior,proof);
  // Legacy local-only abandon did not persist the marker. Only an exact
  // absent job and empty checkpoint may be treated as never submitted.
  if(r.status===404&&r.data.code==='job-not-found'&&prior===p.id&&p.phase==='stopped'&&!p.recovery&&p.outputs.length===0&&p.pending===null){
   prior=p.previousJob||null;if(prior)r=await inspect(prior,proof);else{previousJobs.push(null);continue}
  }
  if(r.status!==200||r.data.code!=='restart-terminal-known'||!['processed','cancelled'].includes(r.data.state)||r.data.count!==part.plan.chunks.length||
   !int(r.data.next,0,r.data.count)||prior===p.id&&r.data.next<p.outputs.length)throw Error('queue-restart-not-eligible');
  previousJobs.push(prior);
 }
 const next=newQueue({...scope,jobId,now,previousJobs});
 if(next.parts.some(p=>old.parts.some(x=>x.id===p.id)))throw Error('queue-storage');
 validateQueue(next,scope);await replace(old,next);return next;
}

// A bounded batch, not a fake progress animation. Each lane's pending marker
// is written before any fetch. Settlements are serialized into IndexedDB, then
// visible prefix/actual unique progress. No retry except exact preflight-only.
async function runParallelPart({p,part,persist,call,prepareChunk,bytesFor,signal,progress,partial,known,attemptNonce,now,sleep}){
 const l=p.lane,total=part.plan.chunks.length,reactive=reactiveLane(l);let width=l.limit;
 const stop=reason=>Object.assign(Error(reason),{known:known()});
 while(p.outputs.length<total){
  check(signal);if(l.pending.length||p.phase!=='active')throw stop('queue-reconcile-required');
  const first=p.outputs.length,indices=[];
  if(p.progressiveBudget===true){
   const a=await call(p.id,'inspect',new Uint8Array(0),0),v=a?.data,q=waveBudget(v,total,first,l.limit,knownIndices(p));
   if(a?.status!==200||v?.code!=='job-view'||!resumableView(v)||v.inFlight||v.cancelPending||v.recoveryRequired||v.next!==first||v.count!==total||v.planVersion!==part.plan.planVersion||!expectedScheduler(v,p)||v.parallel!==l.limit||v.closing||
    !sameIndices(v.completed,knownIndices(p))||!sameIndices(v.pending,[])||!q)throw stop('queue-reconcile-required');
   if(!q.eligible.length){
    const seconds=waitSecs(q.retryAfter);if(!seconds)throw stop('queue-limit-wait');
    const end=now()+seconds*1000;while(now()<end){check(signal);progress(waitText(q.waitKind)+' · '+Math.ceil((end-now())/1000)+' giây. Tự tiếp tục.');await sleep(Math.min(5,Math.ceil((end-now())/1000)),signal)}
    continue;
   }
   if(reactive){
     const ready=q.eligible.filter(i=>{const last=latestAttempt(l,i);return !last||retryableAttempt(last)&&last.retryUntil<=now()});
     if(!ready.length){
      // Only prior durable receipt with actual provider Retry-After imposes this floor;
      // server still checks the shared deadline.
      const times=q.eligible.map(i=>latestAttempt(l,i));if(times.some(a=>!retryableAttempt(a)||a.retryUntil<=now()))throw stop('queue-reconcile-required');
      const end=Math.min(...times.map(a=>a.retryUntil));while(now()<end){check(signal);progress(waitText('provider')+' · '+Math.ceil((end-now())/1000)+' giây. Tự tiếp tục.');await sleep(Math.min(5,Math.ceil((end-now())/1000)),signal)}continue;
     }indices.push(...ready.slice(0,width));
    }else indices.push(...q.eligible.slice(0,width));
  }else for(let i=first;i<Math.min(total,first+l.limit)&&indices.length<width;i++)if(!l.buffer.some(o=>o.index===i))indices.push(i);
  if(!indices.length)throw stop('queue-reconcile-required');
  progress('Chuẩn bị '+indices.length+' đoạn chạy đồng thời…');
  // Auth and encoding are bounded BEFORE marking any lane pending.
  const prepared=await Promise.all(indices.map(async i=>({i,body:await bytesFor(part,part.plan.chunks[i]),auth:await prepareChunk(part,i)})));
  check(signal);
  // Persist each exact nonce before any fetch. Lost ACK never authorizes retry.
  const batch=[];
  if(reactive){
   const used=new Set(l.attempts.map(a=>a.nonce));let retries=l.attempts.filter(a=>a.previous!==null).length;
   for(const row of prepared){
    const prior=latestAttempt(l,row.i);
    if(prior&&(!retryableAttempt(prior)||prior.previous!==null||prior.retryUntil>now()||++retries>2))throw stop('queue-reconcile-required');
    const nonce=attemptNonce();if(!runNonceOK(nonce)||used.has(nonce))throw stop('queue-storage');used.add(nonce);
    const a={index:row.i,nonce,previous:prior?.nonce??null,state:'pending'};batch.push(a);row.attempt=a;
   }
   l.attempts.push(...batch);
  }
  l.pending=indices.slice().sort((a,b)=>a-b);await persist();
  if(signal?.aborted){if(reactive)l.attempts=l.attempts.filter(a=>!batch.includes(a));l.pending=[];await persist();throw Error('queue-paused')}
  progress('Đang gửi/chờ '+indices.length+' đoạn đồng thời…');
  let wait=0,waitKind='turn',fatal=null,writeChain=Promise.resolve();
  const update=fn=>{const next=writeChain.then(async()=>{fn();await persist();progress('Đã nhận '+known().knownChunks+' / '+known().totalChunks+' đoạn · '+l.pending.length+' đang chờ.');partial()});writeChain=next;return next};
  const results=await Promise.allSettled(prepared.map(async ({i,body,auth,attempt})=>{
   let a;try{a=await call(p.id,'chunk',body,i,reactive?{...auth,attempt:attempt.nonce,previousAttempt:attempt.previous}:auth)}catch{
    return update(()=>{fatal??='queue-reconcile-required';p.phase='stopped';p.reason='unknown-no-retry'});
   }
   return update(()=>{
    const code=a.data?.code,seconds=waitSecs(a.data?.retryAfter);
    if(reactive){
     const exact=a.data?.attempt===attempt.nonce;
     const preflight=a.status===429&&seconds&&exact&&a.data.notDispatched===true&&a.data.notAccepted!==true&&((['preflight-rpm','preflight-window'].includes(code)&&seconds<=60)||['preflight-budget','preflight-turn','preflight-key','preflight-provider'].includes(code));
     if(preflight){
      // Definite no committed grant/no provider send. Prior real rejection stays.
      l.attempts=l.attempts.filter(x=>x!==attempt);l.pending=l.pending.filter(x=>x!==i);
      if(seconds>=wait){wait=seconds;waitKind=code==='preflight-provider'?'provider':code==='preflight-rpm'?'rpm':code==='preflight-window'?'window':code==='preflight-budget'?'budget':code==='preflight-key'?'key':'turn'}return;
     }
     const upstream429=a.status===429&&code==='provider-quota-retry'&&a.data.notAccepted===true&&a.data.notDispatched!==true;
     const deferred=a.status===409&&code==='provider-deferred-before-send'&&a.data.notDispatched===true&&!Object.hasOwn(a.data,'notAccepted');
     if((upstream429||deferred)&&exact&&seconds&&attempt.previous===null&&l.attempts.filter(retryableAttempt).length<2&&Number.isSafeInteger(now()+seconds*1000)){
      // Exact durable upstream rejection OR admitted-before-send deferral; retain nonce/deadline and drain siblings.
      attempt.state=deferred?'deferred':'rejected';attempt.retryAfter=seconds;attempt.retryUntil=now()+seconds*1000;l.pending=l.pending.filter(x=>x!==i);
      if(seconds>=wait){wait=seconds;waitKind='provider'}return;
     }
     if(a.status===200&&!exact||code==='provider-quota-retry'||code==='provider-deferred-before-send'){fatal??='queue-reconcile-required';p.phase='stopped';p.reason='unknown-no-retry';return}
    }else if(a.status===429&&seconds&&(['preflight-rpm','preflight-window'].includes(code)&&seconds<=60||(code==='preflight-budget'||p.progressiveBudget===true&&['preflight-turn','preflight-key'].includes(code))&&a.data.notDispatched===true)){
     l.pending=l.pending.filter(x=>x!==i);if(seconds>=wait){wait=seconds;waitKind=code==='preflight-rpm'?'rpm':code==='preflight-window'?'window':code==='preflight-budget'?'budget':code==='preflight-key'?'key':'turn'}return;
    }
    if(a.status!==200||!validOutput(a.data,i,part.plan.chunks[i])){
     fatal??='queue-'+String(code||'unknown');p.phase='stopped';p.reason=String(code||'unknown');return;
    }
    if(reactive)attempt.state='complete';l.pending=l.pending.filter(x=>x!==i);l.buffer.push(a.data);l.buffer.sort((a,b)=>a.index-b.index);
    while(l.buffer[0]?.index===p.outputs.length)p.outputs.push(l.buffer.shift());
    if([...p.outputs,...l.buffer].filter(o=>o.terminal).length>1){fatal??='queue-reconcile-required';p.phase='stopped';p.reason='unknown-no-retry';}
    if(p.outputs.length===total&&!l.pending.length&&!l.buffer.length&&!fatal){
     if(p.outputs.filter(o=>o.terminal).length!==1){fatal='queue-reconcile-required';p.phase='stopped';p.reason='unknown-no-retry';}
     else p.phase='done';
    }
   })
  }));
  if(results.some(r=>r.status==='rejected'))throw stop('queue-storage');
  if(fatal)throw stop(fatal);
  if(l.pending.length)throw stop('queue-reconcile-required');
  if(p.phase==='done')return;
  check(signal);
  if(wait){width=Math.max(1,width-1);const end=now()+wait*1000;while(now()<end){check(signal);progress(waitText(waitKind)+' · '+Math.ceil((end-now())/1000)+' giây. Tự tiếp tục.');await sleep(Math.min(5,Math.ceil((end-now())/1000)),signal)}}
  else width=Math.min(l.limit,width+1);
 }
 if(p.phase!=='done')throw stop('queue-reconcile-required');
}

// Parallel explicit abandon is zero-audio and requires exactly the known
// server completion set plus matching local pending indices. All buffered
// acknowledged outputs remain intact, and lost ACK ranges stay marked.
async function recoverParallelQueue({q,p,part,plan,scope,save,call,proofFor,confirmAbandon}){
 if(p.phase==='stopped'&&p.reason==='abandoned')throw Error('queue-abandoned');
 if(!['active','stopped','starting','abandoning'].includes(p.phase)||p.phase==='abandoning'&&!p.parallelRecovery)throw Error('queue-reconcile-required');
 const persist=async()=>{validateQueue(q,scope);await save(structuredClone(q))};
 const proof=await proofFor(part);if(!digest.test(proof))throw Error('queue-reconcile-required');
 const known=knownIndices(p),pending=p.lane.pending.slice(),prev=p.parallelRecovery,total=part.plan.chunks.length;
 const meta={proof,known,pending,ticket:prev?.ticket||''};
 const a=await call(p.id,'parallel-recover-inspect',new Uint8Array(0),0,meta),v=a.data;
 const checkView=x=>x&&x.count===total&&listOK(x.completed,total)&&listOK(x.missing,total)&&known.every(i=>x.completed.includes(i))&&sameIndices(x.missing,x.completed.filter(i=>!known.includes(i)))&&x.missing.every(i=>pending.includes(i));
 const finish=async()=>{p.parallelRecovery.terminal=true;closeReactivePending(p,p.parallelRecovery.missing);p.lane.pending=[];p.phase='stopped';p.waitUntil=0;delete p.waitReason;p.reason='abandoned';await persist();return attemptReceipt(q,queueReview(plan,q.parts,'abandoned'),plan)};
 if(prev){if(a.status===200&&v.code==='parallel-recovery-terminal'&&checkView(v)&&sameIndices(v.missing,prev.missing))return finish();throw Error('queue-reconcile-required')}
 if(a.status===409&&v.code==='parked-key-busy')throw Error('queue-parked-key-busy');
 if(a.status!==200||!['parallel-recovery-view','parallel-recovery-terminal-known'].includes(v.code)||!checkView(v)||!digest.test(v.ticket))throw Error('queue-reconcile-required');
 const gaps=v.missing.map(i=>recoveryGap(part,i,i+1)).filter(Boolean);
 if(!await confirmAbandon({local:known.length,next:v.completed.length,missing:gaps[0]||null,missingRanges:gaps,terminalKnown:v.code==='parallel-recovery-terminal-known'}))throw Error('queue-abandon-declined');
 if(v.code==='parallel-recovery-terminal-known'){
  p.phase='stopped';p.waitUntil=0;delete p.waitReason;p.reason='abandoned';p.parallelRecovery={known,pending,missing:v.missing,ticket:v.ticket,terminal:true};closeReactivePending(p,p.parallelRecovery.missing);p.lane.pending=[];await persist();
  return attemptReceipt(q,queueReview(plan,q.parts,'abandoned'),plan);
 }
 const priorPhase=p.phase;p.phase='abandoning';p.waitUntil=0;delete p.waitReason;p.parallelRecovery={known,pending,missing:v.missing,ticket:v.ticket,terminal:false};await persist();
 const r=await call(p.id,'parallel-recover-abandon',new Uint8Array(0),0,{...meta,ticket:v.ticket});
 if(r.status===409&&r.data.code==='parked-key-busy'&&r.data.notMutated===true){p.phase=priorPhase;delete p.parallelRecovery;await persist();throw Error('queue-parked-key-busy');}
 if(r.status!==200||r.data.code!=='parallel-recovery-abandoned'||!checkView(r.data)||!sameIndices(r.data.missing,v.missing))throw Error('queue-reconcile-required');
 return finish();
}
