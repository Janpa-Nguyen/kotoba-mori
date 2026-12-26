import {token,digest,wavChunk,groqModel,runGroq,cloudStatus} from './groq-client.js';
import {fingerprint} from './history-store.js';
import {HZ,MAX_SAMPLES} from './groq-plan.js';
import {planDurableQueue,QUEUE_MAX,queueReview} from './groq-queue-plan.js';
import {runQueue,recoverStoppedQueue,restartAllowed,restartQueue,validateQueue,attemptReceipt} from './groq-queue-engine.js';
import {loadQueue,saveQueue,lockQueue,replaceQueueAttempt} from './groq-queue-store.js';
export const TURBO_ALTERNATE_GUARD='alternate-journal-v1';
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
async function identify(file,chosenModel,lang,signal){
 const first=await token(signal),fileKey=await fingerprint(file,signal),owner=await digest(enc.encode('kotoba-groq-owner:'+first.uid)),
 id=await digest(enc.encode(JSON.stringify([owner,fileKey,chosenModel,lang])));
 return {first,id,owner,fileKey,model:chosenModel,lang};
}
function transport(first,chosenModel,lang,signal,onAttempt=()=>{},stillCurrent=()=>true,onPhase=()=>{}){
 return async (job,action,body,index,prepared)=>{
  check(signal);if(!stillCurrent())throw Error('queue-paused');
  if(action!=='chunk')onPhase('Đang xác thực và kết nối máy chủ…');
  const auth=action==='chunk'?prepared:await token(signal,first.uid);
  if(!auth||auth.uid!==first.uid||!auth.isCurrent?.())throw Error('groq-auth');
  const {idToken}=auth;check(signal);if(!stillCurrent())throw Error('queue-paused');
  const ctl=AbortSignal.timeout(115000);if(action==='chunk')onAttempt();
  const pending=fetch('/api/groq-pilot',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:ctl,headers:{'Content-Type':'application/octet-stream','Authorization':'Bearer '+idToken,'x-km-job':job,'x-km-disclosure':'groq-long-v3','x-km-action':action,'x-km-index':String(index),'x-km-model':model[chosenModel],'x-km-language':language[lang],...((action==='recover-inspect'||action==='recover-abandon'||action==='restart-inspect'||action.startsWith('parallel-recover-'))?{'x-km-recovery-proof':prepared.proof,'x-km-recovery-pending':prepared.pending===null?'-':String(prepared.pending),'x-km-recovery-ticket':prepared.ticket,...(action.startsWith('parallel-recover-')?{'x-km-parallel-known':prepared.known.length?prepared.known.join(','):'-','x-km-parallel-pending':prepared.pending.length?prepared.pending.join(','):'-'}:{})}: {})},body});
  onPhase(action==='chunk'?'Đang gửi/chờ phản hồi máy chủ · '+prepared.label+'…':'Đang chờ phản hồi máy chủ…');const r=await pending;return {status:r.status,data:await r.json()};
 }
}
export async function abandonQueueGroq({file,chosenModel,lang,signal,requestConsent=async()=>false,stillCurrent=()=>true}){
 if(!groqModel(chosenModel)||!Object.hasOwn(language,lang)||!file||file.size>LIMIT)throw Error('queue-not-found');
 const {first,...id}=await identify(file,chosenModel,lang,signal);check(signal);
 return lockQueue(id.id,async()=>{
  const saved=await loadQueue(id.id);if(!saved)throw Error('queue-not-found');
  const scope={...id,samples:saved.samples};
  let pcm=null;
  return recoverStoppedQueue({scope,load:()=>loadQueue(id.id),save:saveQueue,call:transport(first,chosenModel,lang,signal,()=>{},stillCurrent),
   proofFor:async part=>{
    pcm??=await decode(file,signal,()=>{});check(signal);if(pcm.length!==saved.samples||!stillCurrent())throw Error('queue-reconcile-required');
    const hashes=[];for(const ch of part.plan.chunks){check(signal);hashes.push(await digest(wavChunk(pcm.subarray(part.from,part.to),ch)))}
    // Same signature as server admission, independently proves exact decoded
    // audio part and model/lang, without sending any audio or hash list.
    return digest(enc.encode(JSON.stringify([first.uid,model[chosenModel],language[lang],part.plan.samples,hashes])));
   },
   confirmAbandon:async details=>await requestConsent({kind:'abandon',fileName:file.name,model:chosenModel,...details})===true&&stillCurrent()});
 })
}
export async function runQueueGroq({file,duration,chosenModel,lang,signal,progress=()=>{},onPartial=()=>{},onAttempt=()=>{},onShortFallback=()=>{},requestConsent=async()=>false,stillCurrent=()=>true,expectedCloudMode=null,onPhase=()=>{}}){
 if(!groqModel(chosenModel)||!Object.hasOwn(language,lang)||!Number.isSafeInteger(file.size)||file.size<1||file.size>LIMIT||Number.isFinite(duration)&&duration>3600.1)throw Error('queue-duration');
 let pcm;try{pcm=await decode(file,signal,progress)}catch(e){check(signal);throw Error(e.message==='queue-duration'?'queue-duration':'queue-decode')}check(signal);
 if(pcm.length<HZ*.1)throw Error('queue-duration');
 if(pcm.length<=MAX_SAMPLES&&expectedCloudMode!=='signed-in-queue-all-parallel-available'){onShortFallback();return runGroq({file,duration:pcm.length/HZ,chosenModel,lang,signal,progress,onPartial,onAttempt,requestConsent,stillCurrent,expectedCloudMode,onPhase})}
 onPhase('Đang xác thực tài khoản và đối chiếu tệp…');const plan=planDurableQueue(pcm.length),{first,...identity}=await identify(file,chosenModel,lang,signal),id=identity.id,scope={...identity,samples:pcm.length};
 check(signal);
 // Exact same signed-in owner/file bytes/language, with the other Groq
 // model. Lock BOTH model journals in deterministic order so an older tab
 // using the other model cannot race our local check. No text/audio upload.
 const alternate=chosenModel==='groq-turbo'?'groq-large':'groq-turbo',alternateId=await digest(enc.encode(JSON.stringify([identity.owner,identity.fileKey,alternate,lang]))),ordered=[id,alternateId].sort();
 check(signal);
 return lockQueue(ordered[0],()=>lockQueue(ordered[1],async()=>{
  let existing=await loadQueue(id);if(existing)validateQueue(existing,scope);if(plan.parts.length===1&&existing?.parts[0].phase==='stopped'&&existing.parts[0].reason==='duplicate-job')throw Error('queue-duplicate-job');const restarting=restartAllowed(existing);
  const other=await loadQueue(alternateId);
  if(other){
   try{validateQueue(other,{...scope,id:alternateId,model:alternate});}catch{throw Error('queue-reconcile-required')}
   const ownStarted=!!existing&&!restarting&&existing.parts.some(p=>p.phase==='active'||p.phase==='done'||p.outputs.length>0||p.lane?.buffer.length>0);
   // Never silently start/restart on the new preference when the exact
   // alternate-model attempt is unfinished. An already-started selected
   // journal may still reconcile/resume its own immutable ID, not reprocess.
   if(!restartAllowed(other)&&!ownStarted)throw Error(alternate==='groq-large'?'queue-resume-large':'queue-resume-turbo');
  }
  check(signal);if(!first.isCurrent?.()||!stillCurrent())throw Error('queue-paused');
  check(signal);if(!stillCurrent())throw Error('queue-paused');
  onPhase('Chờ bạn xác nhận gửi tệp…');if(await requestConsent({kind:'transcribe',fileName:file.name,model:chosenModel,duration:plan.duration,parts:plan.parts.length,requests:plan.requests,billed:plan.billed,resume:!!existing&&!restarting,restart:restarting,queue:expectedCloudMode==='signed-in-queue-all-parallel-available'})!==true)throw Error('queue-paused');
  check(signal);if(!stillCurrent())throw Error('queue-paused');onPhase('Đang xác thực quyền gửi tệp…');await token(signal,first.uid);check(signal);
  if(expectedCloudMode&&await cloudStatus(signal,first.uid)!==expectedCloudMode)throw Error('groq-pilot-unavailable');check(signal);if(!stillCurrent())throw Error('queue-paused');
  const call=transport(first,chosenModel,lang,signal,onAttempt,stillCurrent,onPhase);
  const hashesFor=async(part)=>{const h=[];for(const ch of part.plan.chunks){check(signal);if(!stillCurrent())throw Error('queue-paused');h.push(await digest(wavChunk(pcm.subarray(part.from,part.to),ch)))}return h};
  if(restarting){
   onPhase('Đang đối chiếu lượt cũ trước khi chép lại…');
   existing=await restartQueue({scope,old:existing,jobId:()=>crypto.randomUUID(),proofFor:async part=>digest(enc.encode(JSON.stringify([first.uid,model[chosenModel],language[lang],part.plan.samples,await hashesFor(part)]))),
    inspect:(prior,proof)=>call(prior,'restart-inspect',new Uint8Array(0),0,{proof,pending:null,ticket:''}),
    replace:async(old,next)=>{check(signal);if(!stillCurrent())throw Error('queue-paused');await replaceQueueAttempt(old,next,await digest(enc.encode('kotoba-groq-archive:'+id+':'+old.parts[0].id)))}
   });check(signal);
  }
  const startKnown=existing?.parts.reduce((n,p)=>n+p.outputs.length+(p.lane?.buffer.length||0),0)||0;
  const suppressIfStale=r=>({...r,suppressHistory:r.knownChunks<=startKnown});
  try{
   const result=await runQueue({parallelLimit:['signed-in-queue-parallel-available','signed-in-queue-all-parallel-available'].includes(expectedCloudMode)?4:0,overlapsFor:async part=>{const out=[];for(let i=0;i+1<part.plan.chunks.length;i++){check(signal);const a=part.plan.chunks[i],b=part.plan.chunks[i+1],from=Math.max(a.from,b.from),to=Math.min(a.to,b.to),pcmPart=pcm.subarray(part.from,part.to);if(to<=from)throw Error('queue-hashes');out.push(await digest(wavChunk(pcmPart,{from,to}).slice(44)))}return out},scope,load:()=>loadQueue(id),save:saveQueue,jobId:()=>crypto.randomUUID(),call,prepareChunk:async(p,ix)=>{const label='phần '+(p.index+1)+'/'+plan.parts.length+' · đoạn '+(ix+1)+'/'+p.plan.chunks.length;onPhase('Đang xác thực tài khoản · '+label+'…');check(signal);if(!stillCurrent())throw Error('queue-paused');return {...await token(signal,first.uid),label}},
    bytesFor:(p,ch)=>wavChunk(pcm.subarray(p.from,p.to),ch),hashesFor,
    signal,progress,partial:r=>onPartial(suppressIfStale(r)),sleep});if(plan.parts.length===1&&!result.hasSpeech)throw Error('empty');return suppressIfStale(result);
  }catch(e){
   if(signal.aborted)throw Error('queue-paused');
   // Do not invent success. Preserve locally acknowledged text, if any.
   const saved=await loadQueue(id).catch(()=>null),review=e.known||(saved?attemptReceipt(saved,queueReview(plan,saved.parts,e.message),plan):null);
   if(review?.hasSpeech)return {...suppressIfStale(review),reason:e.message,review:true};
   throw e;
  }
 }))
}
