import {token,digest,wavChunk,groqModel,cloudStatus,INDEPENDENT_STATUS_GUARD,MULTI_JOB_STATUS_GUARD,PCM130_STATUS_GUARD,REACTIVE_STATUS_GUARD} from './groq-client.js';
import {fingerprint} from './history-store.js';
import {HZ,PCM130_PLAN} from './groq-plan.js';
import {planDurableQueue,QUEUE_MAX,queueReview} from './groq-queue-plan.js';
import {runQueue,recoverStoppedQueue,validateQueue,attemptReceipt,INDEPENDENT_RUN_ENGINE_GUARD,MULTI_JOB_ENGINE_GUARD,PCM130_ENGINE_GUARD,REACTIVE_ENGINE_GUARD} from './groq-queue-engine.js';
import {loadQueue,saveQueue,createQueue,lockQueue} from './groq-queue-store.js';
export const TURBO_ALTERNATE_GUARD='alternate-journal-v1';
export const NEW_RUN_GUARD=INDEPENDENT_STATUS_GUARD==='independent-run-v1'&&INDEPENDENT_RUN_ENGINE_GUARD==='independent-run-v1'&&MULTI_JOB_STATUS_GUARD==='multi-slot-v1'&&MULTI_JOB_ENGINE_GUARD==='multi-slot-v1'?'independent-run-v1':null;
export const PCM130_QUEUE_GUARD=PCM130_STATUS_GUARD===PCM130_PLAN&&PCM130_ENGINE_GUARD===PCM130_PLAN?PCM130_PLAN:null;
export const REACTIVE_QUEUE_GUARD=REACTIVE_STATUS_GUARD==='reactive-slot-v1'&&REACTIVE_ENGINE_GUARD==='reactive-slot-v1'?'reactive-slot-v1':null;
const LIMIT=256_000_000,enc=new TextEncoder(),language={auto:'',japanese:'ja',vietnamese:'vi',english:'en'},model={'groq-large':'whisper-large-v3','groq-turbo':'whisper-large-v3-turbo'};
const check=s=>{if(s.aborted)throw Error('queue-paused')};
function sleep(secs,signal){return new Promise((resolve,reject)=>{if(signal.aborted)return reject(Error('queue-paused'));const abort=()=>{clearTimeout(t);reject(Error('queue-paused'))},t=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},secs*1000);signal.addEventListener('abort',abort,{once:true})})}
async function decode(file,signal,progress){
 let src,n=0,pcm;
 try{
  const {openAudio}=await import('./long-audio.js');
  src=await openAudio(file,{signal,maxSeconds:3600,maxBytes:LIMIT});check(signal);
  // Decoder metadata is bounded but may differ from actual packets. Start
  // near its size, grow only if needed within the exact 60min ceiling.
  pcm=new Int16Array(Math.max(HZ,Math.min(QUEUE_MAX,Math.ceil((src.duration+3.1)*HZ))));
  for await(const frame of src.frames()){
   check(signal);const need=n+frame.pcm.length;if(frame.startSample!==n||need>QUEUE_MAX)throw Error('queue-duration');
   if(need>pcm.length){const grown=new Int16Array(Math.min(QUEUE_MAX,Math.max(need,Math.ceil(pcm.length*1.5))));grown.set(pcm.subarray(0,n));pcm=grown}
   for(let i=0;i<frame.pcm.length;i++){const x=Math.max(-1,Math.min(1,frame.pcm[i]));pcm[n++]=Math.round(x*(x<0?32768:32767))}
   if(n%(HZ*30)===0)progress('Đang chuẩn bị âm thanh trên thiết bị · '+Math.round(n/HZ)+'s; chưa gửi tệp.',0)
  }
  return pcm.subarray(0,n);
 }finally{src?.close()}
}
const validId=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const validNonce=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const legacyId=scope=>digest(enc.encode(JSON.stringify([scope.owner,scope.fileKey,scope.model,scope.lang])));
const runId=(scope,nonce,planVersion,scheduler)=>digest(enc.encode(JSON.stringify(['kotoba-independent-run-v1',scope.owner,scope.fileKey,scope.model,scope.lang,nonce,...(planVersion!==undefined?[planVersion]:[]),...(scheduler!==undefined?[scheduler]:[])])));
async function identify(file,chosenModel,lang,signal){
 const first=await token(signal),fileKey=await fingerprint(file,signal),owner=await digest(enc.encode('kotoba-groq-owner:'+first.uid));
 check(signal);if(!first.isCurrent?.())throw Error('groq-auth');return {first,owner,fileKey,model:chosenModel,lang};
}
async function validateRunIdentity(q,scope,id){
 if(!q||!validId(id)||q.id!==id||q.owner!==scope.owner||q.fileKey!==scope.fileKey||q.model!==scope.model||q.lang!==scope.lang)return false;
 if(q.runNonce===undefined)return id===await legacyId(scope);
 return validNonce(q.runNonce)&&id===await runId(scope,q.runNonce,q.planVersion,q.scheduler);
}
function resumableLocal(q){const p=q.parts.find(x=>x.phase!=='done');return !!p&&['new','starting','active'].includes(p.phase)&&p.pending===null&&!p.lane?.pending.length;}
function transport(first,chosenModel,lang,signal,onAttempt=()=>{},stillCurrent=()=>true,onPhase=()=>{}){
 return async (job,action,body,index,prepared)=>{
  check(signal);if(!stillCurrent())throw Error('queue-paused');
  if(action!=='chunk')onPhase('Đang xác thực và kết nối máy chủ…');
  const auth=action==='chunk'?prepared:await token(signal,first.uid);
  if(!auth||auth.uid!==first.uid||!auth.isCurrent?.())throw Error('groq-auth');
  const {idToken}=auth;check(signal);if(!stillCurrent())throw Error('queue-paused');
  if(action==='chunk'&&prepared?.attempt!==undefined&&(!validNonce(prepared.attempt)||prepared.previousAttempt!==null&&!validNonce(prepared.previousAttempt)))throw Error('queue-journal-invalid');
  const ctl=AbortSignal.timeout(115000);if(action==='chunk')onAttempt();
  const pending=fetch('/api/groq-pilot',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:ctl,headers:{'Content-Type':'application/octet-stream','Authorization':'Bearer '+idToken,'x-km-job':job,'x-km-disclosure':'groq-long-v3','x-km-action':action,'x-km-index':String(index),'x-km-model':model[chosenModel],'x-km-language':language[lang],...(action==='chunk'&&prepared?.attempt!==undefined?{'x-km-attempt':prepared.attempt,...(prepared.previousAttempt!==null?{'x-km-previous-attempt':prepared.previousAttempt}:{})}:{}),...((action==='recover-inspect'||action==='recover-abandon'||action==='restart-inspect'||action.startsWith('parallel-recover-'))?{'x-km-recovery-proof':prepared.proof,'x-km-recovery-pending':prepared.pending===null?'-':String(prepared.pending),'x-km-recovery-ticket':prepared.ticket,...(action.startsWith('parallel-recover-')?{'x-km-parallel-known':prepared.known.length?prepared.known.join(','):'-','x-km-parallel-pending':prepared.pending.length?prepared.pending.join(','):'-'}:{})}: {})},body});
  onPhase(action==='chunk'?'Đang gửi/chờ phản hồi máy chủ · '+prepared.label+'…':'Đang chờ phản hồi máy chủ…');const r=await pending;return {status:r.status,data:await r.json()};
 }
}
export async function abandonQueueGroq({file,chosenModel,lang,resumeId,signal,requestConsent=async()=>false,stillCurrent=()=>true}){
 if(NEW_RUN_GUARD!=='independent-run-v1'||!validId(resumeId)||!groqModel(chosenModel)||!Object.hasOwn(language,lang)||!file||file.size>LIMIT)throw Error('queue-not-found');
 const {first,...identity}=await identify(file,chosenModel,lang,signal);check(signal);
 return lockQueue(resumeId,async()=>{
  const saved=await loadQueue(resumeId);if(!await validateRunIdentity(saved,identity,resumeId)||!first.isCurrent?.()||!stillCurrent())throw Error('queue-not-found');
  const scope={...identity,id:resumeId,samples:saved.samples,runNonce:saved.runNonce,planVersion:saved.planVersion,scheduler:saved.scheduler};validateQueue(saved,scope);
  let pcm=null;
  return recoverStoppedQueue({scope,load:()=>loadQueue(resumeId),save:saveQueue,call:transport(first,chosenModel,lang,signal,()=>{},stillCurrent),
   proofFor:async part=>{
    pcm??=await decode(file,signal,()=>{});check(signal);if(pcm.length!==saved.samples||!stillCurrent())throw Error('queue-reconcile-required');
    const hashes=[];for(const ch of part.plan.chunks){check(signal);hashes.push(await digest(wavChunk(pcm.subarray(part.from,part.to),ch)))}
    // Same signature as server admission, independently proves exact decoded
    // audio part and model/lang, without sending any audio or hash list.
    return digest(enc.encode(JSON.stringify([...(part.plan.planVersion===PCM130_PLAN?[PCM130_PLAN]:[]),first.uid,model[chosenModel],language[lang],part.plan.samples,hashes])));
   },
   confirmAbandon:async details=>await requestConsent({kind:'abandon',fileName:file.name,model:chosenModel,...details})===true&&stillCurrent()});
 })
}
export async function runQueueGroq({file,duration,chosenModel,lang,resumeId=null,signal,progress=()=>{},onPartial=()=>{},onAttempt=()=>{},onRunIdentity=()=>{},requestConsent=async()=>false,stillCurrent=()=>true,expectedCloudMode=null,onPhase=()=>{}}){
 if(NEW_RUN_GUARD!=='independent-run-v1'||PCM130_QUEUE_GUARD!==PCM130_PLAN||REACTIVE_QUEUE_GUARD!=='reactive-slot-v1'||expectedCloudMode!=='signed-in-queue-all-parallel-available')throw Error('queue-preference-update');
 if(resumeId!==null&&!validId(resumeId))throw Error('queue-not-found');
 if(!groqModel(chosenModel)||!Object.hasOwn(language,lang)||!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>LIMIT||Number.isFinite(duration)&&duration>3600.1)throw Error('queue-duration');
 let pcm;try{pcm=await decode(file,signal,progress)}catch(e){check(signal);throw Error(e.message==='queue-duration'?'queue-duration':'queue-decode')}check(signal);
 if(pcm.length<HZ*.1)throw Error('queue-duration');
 onPhase('Đang xác thực tài khoản và đối chiếu tệp.');const {first,...identity}=await identify(file,chosenModel,lang,signal);
 const resuming=resumeId!==null,nonce=resuming?null:crypto.randomUUID(),id=resuming?resumeId:await runId(identity,nonce,PCM130_PLAN,REACTIVE_QUEUE_GUARD);
 check(signal);
 return lockQueue(id,async()=>{
  // New clicks do not consult any previous same-file journal. Only an
  // explicitly selected, verified ID may restore old state.
  const existing=await loadQueue(id);let scope={...identity,id,samples:pcm.length,runNonce:nonce,planVersion:PCM130_PLAN,scheduler:REACTIVE_QUEUE_GUARD};
  if(resuming){
   if(!await validateRunIdentity(existing,identity,id))throw Error('queue-not-found');
   scope={...scope,runNonce:existing.runNonce,planVersion:existing.planVersion,scheduler:existing.scheduler};validateQueue(existing,scope);
   if(!resumableLocal(existing))throw Error(existing.parts.every(p=>p.phase==='done')?'queue-already-done':'queue-reconcile-required');
  }else if(existing)throw Error('queue-storage');
  const plan=planDurableQueue(pcm.length,scope.planVersion);
  check(signal);if(!first.isCurrent?.()||!stillCurrent())throw Error('queue-paused');
  if(await requestConsent({kind:'transcribe',fileName:file.name,model:chosenModel,duration:plan.duration,parts:plan.parts.length,requests:plan.requests,billed:plan.billed,resume:resuming,restart:false,newRun:!resuming,queue:true})!==true)throw Error('queue-paused');
  check(signal);if(!stillCurrent())throw Error('queue-paused');await token(signal,first.uid);check(signal);
  if(await cloudStatus(signal,first.uid,true,true,true,true)!==expectedCloudMode)throw Error('queue-preference-update');
  check(signal);if(!first.isCurrent?.()||!stillCurrent())throw Error('queue-paused');
  const call=transport(first,chosenModel,lang,signal,onAttempt,stillCurrent,onPhase);
  const hashesFor=async(part)=>{const h=[];for(const ch of part.plan.chunks){check(signal);if(!stillCurrent())throw Error('queue-paused');h.push(await digest(wavChunk(pcm.subarray(part.from,part.to),ch)))}return h};
  const startKnown=existing?.parts.reduce((n,p)=>n+p.outputs.length+(p.lane?.buffer.length||0),0)||0;
  const suppressIfStale=r=>({...r,suppressHistory:r.knownChunks<=startKnown});
  try{
   const result=await runQueue({multiRun:true,parallelLimit:['signed-in-queue-parallel-available','signed-in-queue-all-parallel-available'].includes(expectedCloudMode)?4:0,overlapsFor:async part=>{const out=[];for(let i=0;i+1<part.plan.chunks.length;i++){check(signal);const a=part.plan.chunks[i],b=part.plan.chunks[i+1],from=Math.max(a.from,b.from),to=Math.min(a.to,b.to),pcmPart=pcm.subarray(part.from,part.to);if(to<=from)throw Error('queue-hashes');out.push(await digest(wavChunk(pcmPart,{from,to}).slice(44)))}return out},scope,load:async()=>{const q=await loadQueue(id);if(resuming&&!q)throw Error('queue-not-found');if(!resuming&&q)throw Error('queue-storage');return q},save:saveQueue,create:async q=>{await createQueue(q);if(stillCurrent())onRunIdentity(id)},jobId:()=>crypto.randomUUID(),call,prepareChunk:async(p,ix)=>{const label='phần '+(p.index+1)+'/'+plan.parts.length+' · đoạn '+(ix+1)+'/'+p.plan.chunks.length;onPhase('Đang xác thực tài khoản · '+label+'…');check(signal);if(!stillCurrent())throw Error('queue-paused');return {...await token(signal,first.uid),label}},
    bytesFor:(p,ch)=>wavChunk(pcm.subarray(p.from,p.to),ch),hashesFor,
    signal,progress,partial:r=>onPartial(suppressIfStale(r)),sleep});if(plan.parts.length===1&&!result.hasSpeech)throw Error('empty');return suppressIfStale(result);
  }catch(e){
   if(signal.aborted)throw Error('queue-paused');
   // Do not invent success. Preserve locally acknowledged text, if any.
   const saved=await loadQueue(id).catch(()=>null),review=e.known||(saved?attemptReceipt(saved,queueReview(plan,saved.parts,e.message),plan):null);
   if(review?.hasSpeech)return {...suppressIfStale(review),reason:e.message,review:true};
   throw e;
  }
 })
}
