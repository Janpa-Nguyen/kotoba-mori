import {planSamples,mergeResults,HZ,MAX_SAMPLES} from './groq-plan.js';
const byteLimit=256_000_000, disclosure='groq-long-v3';
export const groqModel=m=>m==='groq-large'||m==='groq-turbo';
const language={auto:'',japanese:'ja',vietnamese:'vi',english:'en'};
const model={'groq-large':'whisper-large-v3','groq-turbo':'whisper-large-v3-turbo'};
let firebase;
function check(signal){if(signal.aborted)throw Error('groq-cancelled')}
export const eligible=(d,bytes)=>Number.isFinite(d)&&d>=.1&&d<=1500.1&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=byteLimit;
// One monotonic deadline covers SDK import, auth readiness and getIdToken.
// The underlying SDK Promise may finish later but no provider call follows
// a timed-out request; do not log credentials or clear dispatched markers.
function authStep(p,signal,deadline){
 return new Promise((resolve,reject)=>{
  const left=deadline-performance.now();if(signal.aborted||left<=0){Promise.resolve(p).catch(()=>{});reject(Error(signal.aborted?'groq-cancelled':'groq-auth-timeout'));return}
  let ended=false;const finish=(ok,v)=>{if(ended)return;ended=true;clearTimeout(timer);signal.removeEventListener('abort',abort);ok?resolve(v):reject(v)};
  const abort=()=>finish(false,Error('groq-cancelled')),timer=setTimeout(()=>finish(false,Error('groq-auth-timeout')),left);
  signal.addEventListener('abort',abort,{once:true});Promise.resolve(p).then(v=>finish(true,v),e=>finish(false,e));
 })
}
export async function token(signal,expectedUid){
 const conf=globalThis.KOTOBA_MORI_AUTH_SETTINGS?.firebase;
 if(!conf||!conf.apiKey||conf.authDomain!==conf.projectId+'.firebaseapp.com')throw Error('groq-auth');
 firebase ||= import('/km-firebase-auth-persistent.js').then(sdk=>{if(typeof sdk.initializeKotobaPersistentAuth!=='function')throw Error('groq-auth');return sdk.initializeKotobaPersistentAuth(conf)}).catch(e=>{firebase=null;throw e});
 const deadline=performance.now()+12000;
 try{
  const a=await authStep(firebase,signal,deadline);await authStep(a.authStateReady(),signal,deadline);check(signal);
  if(!a.currentUser||a.currentUser.isAnonymous||typeof a.currentUser.uid!=='string'||expectedUid&&a.currentUser.uid!==expectedUid)throw Error('auth');
  const uid=a.currentUser.uid,idToken=await authStep(a.currentUser.getIdToken(),signal,deadline);check(signal);
  if(a.currentUser?.uid!==uid||a.currentUser?.isAnonymous)throw Error('auth');
  return {uid,idToken,isCurrent:()=>a.currentUser?.uid===uid&&!a.currentUser?.isAnonymous};
 }catch(e){if(['groq-auth-timeout','groq-cancelled'].includes(e?.message))throw e;throw Error('groq-auth')}
}
// One zero-audio eligibility check on opening an authenticated Firebase tab,
// rechecked before each upload. No anonymous/guest POST, no polling, no
// Auth0 token substitution, no audio or credential logging.
export const INDEPENDENT_STATUS_GUARD='independent-run-v1';
export const MULTI_JOB_STATUS_GUARD='multi-slot-v1';
export const PCM130_STATUS_GUARD='pcm130-v2';
export const REACTIVE_STATUS_GUARD='reactive-slot-v1';
export async function cloudStatus(signal,expectedUid,requireIndependentRuns=false,requireMultiJobs=false,requirePcm130=false,requireReactive429=false){
 try{
  const auth=await token(signal,expectedUid);check(signal);if(!auth.isCurrent())throw Error('groq-auth');const {idToken}=auth;
  const r=await fetch('/api/groq-pilot',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),headers:{'Content-Type':'application/octet-stream','Authorization':'Bearer '+idToken,'x-km-action':'status','x-km-disclosure':'groq-pilot-status-v1'},body:new Uint8Array(0)});
  const data=r.ok?await r.json():null,code=data?.code;if(requireIndependentRuns&&data?.independentRuns!==true||requireMultiJobs&&data?.multiJobs!==true||requirePcm130&&data?.pcmPlan!==PCM130_STATUS_GUARD||requireReactive429&&data?.reactive429!=='v1')return null;if(code==='signed-in-queue-available'&&data.parallel===4)return data.shortParallel===true?'signed-in-queue-all-parallel-available':'signed-in-queue-parallel-available';return ['owner-pilot-available','signed-in-cloud-available','signed-in-queue-available'].includes(code)?code:null;
 }catch(e){if(expectedUid){if(['groq-auth-timeout','groq-auth','groq-cancelled'].includes(e?.message))throw e;throw Error('groq-connection')}return null}
}
export async function ownerCloudAvailable(signal){return ['owner-pilot-available','signed-in-cloud-available','signed-in-queue-available','signed-in-queue-parallel-available','signed-in-queue-all-parallel-available'].includes(await cloudStatus(signal))}
// Explicit owner setup only. Reuse existing Firebase session; token is never
// exposed to UI or clipboard. Server responses are narrowed to provisioning data.
const safeDigest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const safeInteger=x=>Number.isSafeInteger(x)&&x>=0;
const policyFields=['orgRpm','orgRpd','orgHour','orgDay','userHour','userDay','orgMonthMicros'];
// Private owner migration/diagnostic entrypoints are intentionally unavailable in the public source.
export function safeBootstrapResponse(){throw Error('private-owner-input-required')}
export async function ownerBootstrap(){throw Error('private-owner-input-required')}
export function wavChunk(pcm,ch){
 const n=ch.to-ch.from,ab=new ArrayBuffer(44+2*n),v=new DataView(ab);
 const ascii=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))};
 ascii(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,HZ,true);v.setUint32(28,HZ*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++)v.setInt16(44+i*2,pcm[ch.from+i],true);
 return ab;
}
export const digest=async ab=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ab)),b=>b.toString(16).padStart(2,'0')).join('');
async function decode(file,signal,progress){
 if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>byteLimit)throw Error('groq-limit');
 let src;const pcm=new Int16Array(MAX_SAMPLES);let n=0;
 try{
  const {openAudio}=await import('./long-audio.js');src=await openAudio(file,{signal,maxSeconds:1500,maxBytes:byteLimit});
  if(!eligible(src.duration,file.size))throw Error('groq-limit');
  for await(const frame of src.frames()){
   check(signal);if(frame.startSample!==n||n+frame.pcm.length>pcm.length)throw Error('groq-limit');
   for(let i=0;i<frame.pcm.length;i++){const x=Math.max(-1,Math.min(1,frame.pcm[i]));pcm[n++]=Math.round(x*(x<0?32768:32767))}
   if(n%HZ===0&&n%(HZ*10)===0)progress('Đang chuẩn bị âm thanh trên máy · '+Math.round(n/HZ)+'s, chưa gửi tệp.',0);
  }
  return pcm.subarray(0,n);
 }catch(e){check(signal);throw e.message==='groq-limit'?e:Error('groq-decode')}finally{src?.close()}
}
function pause(seconds,signal){return new Promise((resolve,reject)=>{if(signal.aborted){reject(Error('groq-cancelled'));return}const abort=()=>{clearTimeout(timer);reject(Error('groq-cancelled'))},timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},seconds*1000);signal.addEventListener('abort',abort,{once:true});})}
export async function runGroq({file,duration,chosenModel,lang,signal,progress=()=>{},onPartial=()=>{},onAttempt=()=>{},requestConsent=async()=>false,stillCurrent=()=>true,expectedCloudMode=null,onPhase=()=>{}}){
 if(!groqModel(chosenModel)||!Number.isSafeInteger(file.size)||file.size>byteLimit||Number.isFinite(duration)&&duration>1500.1)throw Error('groq-limit');
 const pcm=await decode(file,signal,progress);check(signal);
 const plan=planSamples(pcm.length);onPhase('Đang xác thực tài khoản…');const firstAuth=await token(signal);
 check(signal);if(!stillCurrent())throw Error('groq-cancelled');
 onPhase('Chờ bạn xác nhận gửi tệp…');if(await requestConsent({kind:'transcribe',fileName:file.name,model:chosenModel,duration:plan.duration,parts:1,requests:plan.chunks.length,billed:plan.billed,resume:false})!==true)throw Error('groq-cancelled');
 check(signal);if(!stillCurrent())throw Error('groq-cancelled');
 onPhase('Đang xác thực quyền gửi tệp…');await token(signal,firstAuth.uid);check(signal);
 if(expectedCloudMode&&await cloudStatus(signal,firstAuth.uid)!==expectedCloudMode)throw Error('groq-pilot-unavailable');
 check(signal);if(!stillCurrent())throw Error('groq-cancelled');onPhase('Đang chuẩn bị các đoạn âm thanh…');
 const hashes=[];for(const ch of plan.chunks){check(signal);hashes.push(await digest(wavChunk(pcm,ch)))}
 const job=crypto.randomUUID(),outputs=[];let attempted=false,terminal=false;
 async function call(action,body,index,ctl=signal){
  let response;if(action!=='cancel')onPhase('Đang xác thực '+(action==='chunk'?'đoạn '+(index+1)+' / '+plan.chunks.length:'lượt gửi')+'…');const auth=await token(ctl,firstAuth.uid);
  check(ctl);if(!auth.isCurrent())throw Error('groq-auth');const bearer=auth.idToken;if(action!=='cancel'&&!stillCurrent())throw Error('groq-cancelled');if(action==='chunk')onAttempt();
  try{const pending=fetch('/api/groq-pilot',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.any([ctl,AbortSignal.timeout(115000)]),headers:{'Content-Type':'application/octet-stream','Authorization':'Bearer '+bearer,'x-km-job':job,'x-km-disclosure':disclosure,'x-km-action':action,'x-km-index':String(index??0),'x-km-model':model[chosenModel],'x-km-language':language[lang]??''},body});if(action==='start')attempted=true;if(action!=='cancel')onPhase(action==='chunk'?'Đang gửi/chờ phản hồi máy chủ · đoạn '+(index+1)+' / '+plan.chunks.length+'…':'Đang kết nối máy chủ…');response=await pending;}catch{throw Error('groq-unknown')}
  try{return {ok:response.ok,data:await response.json()}}catch{throw Error('groq-unknown')}
 }
 try{
  const begin=await call('start',new TextEncoder().encode(JSON.stringify({samples:plan.samples,hashes})));
  if(!begin.ok||begin.data.code!=='reserved')throw Error('groq-'+String(begin.data.code||'unknown'));
  if(begin.data.count!==plan.chunks.length||begin.data.billedSeconds!==plan.billed)throw Error('groq-unknown');
  for(const ch of plan.chunks){
   check(signal);const bytes=wavChunk(pcm,ch);let replies=0;
   for(;;){
    check(signal);progress('Groq đang chép đoạn '+(ch.index+1)+' / '+plan.chunks.length+'…',(ch.coreA/plan.samples));
    const {ok,data}=await call('chunk',bytes,ch.index);
    // The only auto-wait is a definite server preflight RPM rejection before any upstream send.
    if(!ok&&data.code==='preflight-rpm'&&Number.isSafeInteger(data.retryAfter)&&data.retryAfter>=1&&data.retryAfter<=60&&replies++<3){progress('Đang chờ lượt · '+data.retryAfter+' giây. Tự tiếp tục.',(ch.coreA/plan.samples));await pause(data.retryAfter,signal);continue}
    if(!ok||data.code!=='chunk-complete'||data.index!==ch.index)throw Error('groq-'+String(data.code||'unknown'));
    outputs.push(data);terminal=data.terminal===true;progress('Đã xử lý '+outputs.length+' / '+plan.chunks.length+' đoạn.',ch.coreB/plan.samples);
    if(outputs.length<plan.chunks.length&&outputs.some(o=>o.segments?.some(row=>row.text?.trim())))onPartial({...mergeResults(plan,outputs),review:true,duration:plan.duration,hasSpeech:true,knownChunks:outputs.length,totalChunks:plan.chunks.length});
    if(terminal&&ch.index!==plan.chunks.length-1)throw Error('groq-cancelled');
    break;
   }
  }
  if(!terminal)throw Error('groq-unknown');
  progress('Đang đối chiếu mốc giữa các đoạn…',1);
  // Short unchunked case may legitimately have only segment timing.
  const hasSpeech=outputs.some(o=>o.segments?.some(row=>row.text?.trim()));
  if(!hasSpeech)throw Error('empty');
  if(outputs.length===1&&outputs[0].segments?.length&&outputs[0].wordTiming===null)return {...outputs[0],review:false,duration:plan.duration,hasSpeech};
  return {...mergeResults(plan,outputs),duration:plan.duration,hasSpeech};
 }catch(e){
  if(outputs.some(o=>o.segments?.some(row=>row.text?.trim()))&&!signal.aborted)return {...mergeResults(plan,outputs),review:true,reason:e.message,duration:plan.duration,hasSpeech:true};
  throw e;
 }finally{
  // Advisory control call only, no audio or provider call. A reserved in-flight
  // job stays locked until server has a known outcome; unknown holds org.
  if(attempted&&!terminal){try{await call('cancel',new Uint8Array(0),0,AbortSignal.timeout(5000))}catch{}}
 }
}

