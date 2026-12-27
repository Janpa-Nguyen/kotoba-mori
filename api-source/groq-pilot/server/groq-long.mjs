import {createHash} from 'node:crypto';
import {validateWav,normalize,MODELS,validPolicy,MAX_SECONDS,MAX_BYTES,PCM130_MAX_SECONDS,PCM130_MAX_BYTES} from './groq-core.mjs';
import {planSamples,HZ,PCM130_PLAN} from '../site/transcribe/groq-plan.js';
import {FIXTURE_MANIFEST,FIXTURE_HASHES,ARMS,MODEL,LANG,SECONDS,REQUESTS,MICROS,BENCH_ID,OUTPUT_MAX_BYTES,verifiedFixture,validBenchmarkAuthorization,sameAuthorization,waveIndices,BENCHMARK_STALE_MS} from './groq-benchmark-fixed.mjs';
const HOUR=3600000,DAY=24*HOUR,MONTH=31*DAY;
// Whole UTC hour boundaries equal whole ICT hour boundaries (UTC+7).
// This is slot scheduling only; the shared org/user quotas remain rolling.
export const nextHourBoundary=now=>(Math.floor(now/HOUR)+1)*HOUR;
const sha=b=>createHash('sha256').update(b).digest('hex');
const idPattern=/^[a-zA-Z0-9-]{32,64}$/;
const hex=/^[a-f0-9]{64}$/;
export const policyDigest=(c)=>sha(JSON.stringify([c.epoch,c.enabled,c.binding,c.policy.orgRpm,c.policy.orgRpd,c.policy.orgHour,c.policy.orgDay,c.policy.userHour,c.policy.userDay,c.policy.orgMonthMicros]));
export const LOCAL_LEDGER_ID='groq-kotoba-single-org-v1';
// Nonsecret immutable prior release pins. No key values or user identifiers.
export const REBIND_V260=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
// Exact nonsecret V260 canonical deployment, binding and terminal benchmark receipt.
export const REBIND_V261=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
// Exact nonsecret V262 incumbent; same policy, existing ledger only.
export const REBIND_V263=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
export const REBIND_V264=Object.freeze({"previousDeployment":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkOriginDeployment":"__PRIVATE_RELEASE_PIN_REQUIRED__","previousBinding":"__PRIVATE_RELEASE_PIN_REQUIRED__","previousSeal":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkBinding":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkDigest":"__PRIVATE_RELEASE_PIN_REQUIRED__"});
export const REBIND_V265=Object.freeze({"previousDeployment":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkOriginDeployment":"__PRIVATE_RELEASE_PIN_REQUIRED__","previousBinding":"__PRIVATE_RELEASE_PIN_REQUIRED__","previousSeal":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkBinding":"__PRIVATE_RELEASE_PIN_REQUIRED__","benchmarkDigest":"__PRIVATE_RELEASE_PIN_REQUIRED__"});
export const REBIND_V266=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
export const REBIND_V267=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
export const REBIND_V268=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
export const REBIND_V269=Object.freeze({previousDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkOriginDeployment:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',previousSeal:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkBinding:'__PRIVATE_RELEASE_PIN_REQUIRED__',benchmarkDigest:'__PRIVATE_RELEASE_PIN_REQUIRED__'});
const parkedEpoch=e=>e===20||e===22||e===24||e===26||e===28||e===30||e===32||e===34||e===36||e===38;
// Fixed application-local scope, NOT a fabricated provider organization ID.
// One durable shared quota ledger for every approved same-project key and model.
export const configBinding=({authProject,database,ownerUid,origin,keys,wif,admission='owner-only',benchmarkAuthorization=null})=>{
 const parts=[LOCAL_LEDGER_ID,authProject,database,ownerUid,origin,keys.slice().sort(),wif];
 // The former P2 owner-only binding must be byte-for-byte reproducible.
 if(admission==='signed-in-password')parts.push('signed-in-password');
 else if(admission==='signed-in-queue')parts.push('signed-in-password','long-queue-v1');
 else if(admission==='signed-in-queue-dialog')parts.push('signed-in-password','long-queue-v1','consent-ui-v1');
 else if(admission==='signed-in-queue-restart')parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1');
 else if(admission==='signed-in-queue-parallel')parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1','parallel-v1');
 else if(admission==='signed-in-queue-all-parallel')parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1','parallel-v1','short-queue-v1');
 else if(admission==='signed-in-queue-all-parallel-bench'){
  if(!validBenchmarkAuthorization(benchmarkAuthorization)||MICROS>10000)throw Error('invalid-benchmark-authorization');
  parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1','parallel-v1','short-queue-v1','fixed-one-shot-benchmark-wave-v1',
   FIXTURE_MANIFEST,MODEL,LANG,ARMS,REQUESTS,SECONDS,MICROS,10000,benchmarkAuthorization.id,benchmarkAuthorization.notBefore,benchmarkAuthorization.expires);
 }
 else if(admission==='signed-in-queue-all-parallel-retired')parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1','parallel-v1','short-queue-v1','fixed-one-shot-benchmark-retired-v1');
 else if(admission==='signed-in-queue-all-parallel-retired-parked')parts.push('signed-in-password','long-queue-v1','consent-ui-v1','restart-v1','parallel-v1','short-queue-v1','fixed-one-shot-benchmark-retired-v1','bounded-parked-slot-v1');
 else if(admission!=='owner-only')throw Error('invalid-admission');
 return sha(JSON.stringify(parts));
};
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const configOK=c=>object(c)&&int(c.epoch,1,Number.MAX_SAFE_INTEGER)&&typeof c.enabled==='boolean'&&typeof c.binding==='string'&&hex.test(c.binding)&&validPolicy(c.policy);
export const initialLong=(config,version=3)=>{
 if(!configOK(config)||![3,4,5,6,7,8,9,10,11].includes(version))throw Error('invalid-configuration');
 return {version,...([10,11].includes(version)?{benchmark:null}:{}),config:structuredClone(config),policyHighWater:config.epoch,policySeal:policyDigest(config),policyFault:false,active:null,hold:false,blockUntil:0,keys:{},jobs:{},signatures:{},reservations:[],requests:[],clock:0}
};
const totalCost=(plan,m)=>plan.chunks.reduce((sum,c)=>sum+Math.ceil(c.billed*MODELS[m]/3600),0);
const langOK=x=>['','ja','vi','en'].includes(x);
const terminalStates=['processed','cancelled','unknown','429','401','spend'];
const sourceSignature=j=>j.sourceSignature||j.signature;
const successor=(base,prior)=>sha(JSON.stringify(['restart-v1',base,prior]));
// Only a fresh, explicitly selected run gets a distinct signature; exact
// source remains available for signed recovery, quota and per-index dedup.
const independentSignature=(base,id)=>sha(JSON.stringify(['independent-run-v1',base,id]));
const independentEpoch=e=>e===26||e===28||e===30||e===32||e===34||e===36||e===38;
const runUUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const P_LIMIT=4,slotOutcomes=['pending','complete','cancelled','429','401','spend','unknown'];
const rank={cancelled:1,'429':2,'401':3,spend:4,unknown:5};
const parallelPending=j=>j.parallel.slots.filter(x=>x.state==='pending').map(x=>x.index).sort((a,b)=>a-b);
const parallelComplete=j=>j.parallel.slots.filter(x=>x.state==='complete').map(x=>x.index).sort((a,b)=>a-b);
const prefixOf=indices=>{const xs=new Set(indices);let n=0;while(xs.has(n))n++;return n};
const resumable=j=>j?.state==='active'||j?.state==='parked';
// Future E28 runtime only. Existing V263/E26 states and all old migrations
// keep their original single-dispatch semantics until separately rebound.
// The scalar active field remains a deterministic summary/fence; ownership
// is derived from the exact validated active jobs and unique key leases.
const multiJobs=s=>s?.version===11&&[28,30,32,34,36,38].includes(s.config?.epoch);
const pcm130=s=>s?.version===11&&[30,32,34,36,38].includes(s.config?.epoch);
// E32 candidate only: preserve all historical grant/debt records.
export const REACTIVE='reactive-slot-v1', RETRY_PER_JOB=2;
const reactiveEpoch=s=>s?.version===11&&[32,34,36,38].includes(s.config?.epoch);
const reactiveJob=j=>j?.scheduler===REACTIVE;
const multiScheduler=j=>['multi-slot-v1',REACTIVE].includes(j?.scheduler);
const safeRejected=x=>x?.retryEligible===true&&(x.state==='429'||x.state==='cancelled'&&x.deferred===true&&x.dispatchAt===null);
const knownSettled=(j,x)=>x.state==='complete'||reactiveJob(j)&&safeRejected(x);
const knownIndices=j=>reactiveJob(j)?[...parallelComplete(j),...parallelPending(j)]:j.parallel.slots.map(x=>x.index);
const latestAttempt=(j,i)=>j.parallel.slots.findLast(x=>x.index===i);
const attemptMax=(j,n)=>n+(reactiveJob(j)?RETRY_PER_JOB:0);
// Every attempt (incl. known 429/non-dispatch) retains conservative audio,
// cost and RPD debt. Only rolling RPM excludes durably proven non-dispatch.
// Pending grants and dispatch marker races count as possible dispatch.
function requestTimes(s,now,rpm=false){
 if(!reactiveEpoch(s))return s.requests;
 const times=s.benchmark?.slots.map(x=>x.at)||[];
 for(const j of Object.values(s.jobs)){
  if(!j.parallel){times.push(...j.attempts.map((at,k)=>j.inFlight!==null&&k===j.attempts.length-1?Math.max(at,now):at));continue}
  for(const x of j.parallel.slots){
   if(reactiveJob(j)){
    if(x.dispatchAt===null){if(x.state==='pending')times.push(now);else if(!rpm)times.push(x.at)}
    else times.push(x.dispatchAt);
   }else times.push(x.state==='pending'?Math.max(x.at,now):x.settledAt);
  }
 }
 return times;
}
const actualMinute=(s,now)=>requestTimes(s,now,true).filter(t=>t>now-60000);
const providerDay=(s,now)=>requestTimes(s,now,false).filter(t=>t>now-DAY);
const retryEcho=j=>reactiveJob(j)?{scheduler:REACTIVE}:{};
// The stored shared deadline must have been caused by a real, durably
// settled 429 after this grant, never a local timer or a deferred record.
// A possible/unknown send or an ordinary user cancellation cannot defer.
function hasActual429Cause(s,grantAt,until,observedAt){
 if(!int(grantAt,0,s.clock)||!int(until,grantAt,Number.MAX_SAFE_INTEGER)||!int(observedAt,grantAt,Number.MAX_SAFE_INTEGER))return false;
 return Object.values(s.jobs).some(j=>Array.isArray(j?.parallel?.slots)&&j.parallel.slots.some(x=>x?.state==='429'&&x.retryUntil===until&&int(x.settledAt,grantAt,observedAt)&&(!reactiveJob(j)||int(x.dispatchAt,x.at,x.settledAt))));
}
const jobPlan=j=>planSamples(j.samples,j.planVersion);
const sourceDigest=(uid,model,lang,samples,hashes,planVersion)=>sha(JSON.stringify(planVersion===PCM130_PLAN?[PCM130_PLAN,uid,model,lang,samples,hashes]:[uid,model,lang,samples,hashes]));
const versionView=j=>j.planVersion===PCM130_PLAN?{planVersion:PCM130_PLAN}:{};
const activeRows=s=>Object.values(s.jobs||{}).filter(j=>j?.state==='active');
const activeAnchor=s=>activeRows(s).map(j=>j.id).sort()[0]??null;
const currentActive=(s,j)=>j?.state==='active'&&(multiJobs(s)||s.active===j.id);
const keyBusy=(s,j)=>multiJobs(s)?activeRows(s).some(x=>x.id!==j.id&&x.key===j.key):!!(s.active&&s.active!==j.id&&s.jobs[s.active]?.key===j.key);
const turnBusy=(s,j)=>multiJobs(s)?keyBusy(s,j):!!(s.active&&s.active!==j.id);
const claimActive=(s,j)=>{s.active=multiJobs(s)?activeAnchor(s):j.id};
const releaseActive=s=>{s.active=multiJobs(s)?activeAnchor(s):null};
// Whole reservations of jobs actually holding a dispatch lease remain
// counted until the job settles. Otherwise an expired open reservation
// could appear as free headroom while another run spends it, then be
// reanchored by the first job's later settlement.
const heldActive=(s,r)=>multiJobs(s)&&typeof r.id==='string'&&s.jobs[r.id]?.state==='active';
const pendingGrants=s=>activeRows(s).reduce((n,j)=>n+(j.parallel?parallelPending(j).length:Number(j.inFlight!==null)),0);
// Previous full-job reservations included the entire planned RPD because
// there was only one active job. Retain that guarantee without overpromising
// future request slots to multiple ordinary jobs; funded waves reserve only
// their actually admitted indices.
const futureFullRequests=s=>multiJobs(s)?activeRows(s).filter(j=>!j.funded).reduce((n,j)=>n+jobPlan(j).chunks.length-j.attempts.length,0):0;

// Structural quota is the existing one-document history limit, NOT a
// provider quota or a new per-user limit. Commit maximum future records
// for every open job before admission. The actual ledger is never padded.
// Existing JSON guard 750000B; Firestore Standard document max 1MiB.
// Conservative documented UTF8/int/map/array sizes + field overhead:
// https://firebase.google.com/docs/firestore/storage-size
// https://firebase.google.com/docs/firestore/quotas
const STRUCT_REQ_MAX=3360,STRUCT_JSON_MAX=750000,STRUCT_FIRESTORE_MAX=1048576,MAXNUM=Number.MAX_SAFE_INTEGER,MAXHASH='f'.repeat(64);
const firestoreSizeUpper=(v,depth=0)=>{
 if(depth>20)throw Error('structure-depth');
 if(v===null||typeof v==='boolean')return 1;
 if(typeof v==='number'&&Number.isFinite(v))return 8;
 if(typeof v==='string')return Buffer.byteLength(v)+1;
 if(Array.isArray(v))return 16+v.reduce((n,x)=>n+firestoreSizeUpper(x,depth+1),0);
 if(object(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return 48+Object.entries(v).reduce((n,[k,x])=>n+Buffer.byteLength(k)+1+firestoreSizeUpper(x,depth+1),0);
 throw Error('unsupported-structure');
};
export function structuralCapacity(s){
 try{
  if(!object(s)||!object(s.jobs)||!object(s.keys)||!Array.isArray(s.requests)||!Array.isArray(s.reservations)||Object.keys(s.jobs).length>120||s.requests.length>STRUCT_REQ_MAX||s.reservations.length>120)return null;
  const p=structuredClone(s),opens=Object.values(p.jobs).filter(resumable);
  const plans=opens.map(j=>{const count=attemptMax(j,jobPlan(j).chunks.length);if(!Array.isArray(j.attempts)||j.attempts.length>count)throw Error('structure-plan');return {j,count}});
  const future=plans.reduce((n,{j,count})=>n+count-j.attempts.length,0);
  if(p.requests.length+future>STRUCT_REQ_MAX)return {ok:false,requests:p.requests.length+future,jsonBytes:null,firestoreUpperBytes:null,reservationRows:p.reservations.length};
  for(const {j,count} of plans){
   // Keep hashes + overlaps, all immutable/extra fields. These maxima cover
   // pending and terminal slots/status/retry fields before hashes are removed.
   j.attempts=Array(count).fill(MAXNUM);j.state='cancelled';j.next=count;j.inFlight=MAXNUM;j.prevOverlap=MAXHASH;j.closedAt=MAXNUM;j.cancel=false;
   if(j.parallel){
    if(!Array.isArray(j.parallel.slots)||j.parallel.slots.length>count)return null;
    const worst={index:count-1,at:MAXNUM,state:'cancelled',settledAt:MAXNUM,retryUntil:MAXNUM,...(reactiveJob(j)?{nonce:'ffffffff-ffff-4fff-8fff-ffffffffffff',previous:'ffffffff-ffff-4fff-8fff-ffffffffffff',dispatchAt:MAXNUM,retryEligible:true,deferred:true}:{})};
    j.parallel.slots=[...j.parallel.slots.map(x=>({...x,...worst})),...Array.from({length:count-j.parallel.slots.length},()=>({...worst}))];
    j.parallel.closing='cancelled';
   }
   if(j.funded)j.funded={...j.funded,at:MAXNUM,parkedClosed:true};
   let row=p.reservations.find(x=>x.id===j.id);
   if(!row){row={id:j.id,uid:j.uid,at:MAXNUM,seconds:j.billed,micros:j.micros};p.reservations.push(row)}
   else Object.assign(row,{at:MAXNUM,seconds:Math.max(row.seconds,j.billed),micros:Math.max(row.micros,j.micros)});
    if(reactiveJob(j)){row.seconds=Math.max(row.seconds,j.billed+264);row.micros=Math.max(row.micros,j.micros+Math.ceil(132*MODELS[j.model]/3600)*RETRY_PER_JOB);}
   p.keys[j.key]=MAXNUM;
  }
  p.requests.push(...Array(future).fill(MAXNUM));
  for(const k of Object.keys(p.keys))p.keys[k]=MAXNUM;
  if(opens.length)p.active=MAXHASH;
  p.clock=MAXNUM;p.blockUntil=MAXNUM;p.hold=false;
  const jsonBytes=Buffer.byteLength(JSON.stringify(p)),firestoreUpperBytes=firestoreSizeUpper(p)+16+Buffer.byteLength('km_private_cloud_asr_ledger')+1+Buffer.byteLength(LOCAL_LEDGER_ID)+1;
  return {ok:p.requests.length<=STRUCT_REQ_MAX&&p.reservations.length<=120&&jsonBytes<=STRUCT_JSON_MAX&&firestoreUpperBytes<=STRUCT_FIRESTORE_MAX,requests:p.requests.length,jsonBytes,firestoreUpperBytes,reservationRows:p.reservations.length};
 }catch{return null}
}

const restartable=j=>j&&['processed','cancelled'].includes(j.state)&&j.inFlight===null&&
 (j.parallel?Array.isArray(j.parallel.slots)&&j.parallel.slots.every(x=>['complete','cancelled'].includes(x.state)):j.attempts.length===j.next);
function validReactiveParallel(s,j,plan){
 const p=j.parallel,n=plan.chunks.length;
 if(!object(p)||!int(p.limit,1,P_LIMIT)||!Array.isArray(p.slots)||p.slots.length!==j.attempts.length||p.slots.length>attemptMax(j,n)||j.inFlight!==null||!(p.closing===null||Object.hasOwn(rank,p.closing)))return false;
 let derived=j.cancel?'cancelled':null,retries=0,authorizations=0;const nonces=new Set(),byIndex=new Map();
 for(let k=0;k<p.slots.length;k++){
  const x=p.slots[k],prior=byIndex.get(x?.index),settled=x?.state!=='pending',allowed=['index','at','state','nonce','dispatchAt',...(prior?['previous']:[]),...(settled?['settledAt']:[]),...(x?.state==='429'||x?.deferred===true?['retryUntil']:[]),...(x?.retryEligible===true?['retryEligible']:[]),...(x?.deferred===true?['deferred']:[])];
  if(!sameFields(x,allowed)||!int(x.index,0,n-1)||x.at!==j.attempts[k]||!slotOutcomes.includes(x.state)||!runUUID.test(x.nonce)||nonces.has(x.nonce)||!(x.dispatchAt===null||int(x.dispatchAt,x.at,s.clock))||settled&&!int(x.settledAt,x.dispatchAt??x.at,s.clock)||settled&&x.dispatchAt===null&&x.state!=='cancelled')return false;
  if(prior){if(prior.previous!==undefined||!safeRejected(prior)||x.previous!==prior.nonce||x.at<prior.retryUntil||++retries>RETRY_PER_JOB)return false}
  if(x.retryEligible===true&&(!safeRejected(x)||prior||++authorizations>RETRY_PER_JOB))return false;
  if(x.state==='429'&&(!int(x.retryUntil,x.settledAt,Number.MAX_SAFE_INTEGER)||s.blockUntil<x.retryUntil))return false;
  if(x.deferred===true&&(!safeRejected(x)||x.state!=='cancelled'||x.dispatchAt!==null||!int(x.retryUntil,x.at,s.blockUntil)||!hasActual429Cause(s,x.at,x.retryUntil,x.settledAt)))return false;
  const previous=p.slots.slice(0,k),definitelyOpen=previous.filter(a=>a.state==='pending'||a.settledAt>x.at).length,possiblyComplete=prefixOf(previous.filter(a=>a.state==='complete'&&a.settledAt<=x.at).map(a=>a.index));
  if(definitelyOpen>=p.limit||x.index>=possiblyComplete+p.limit)return false;
  if(Object.hasOwn(rank,x.state)&&!safeRejected(x)&&(!derived||rank[x.state]>rank[derived]))derived=x.state;
  if(['unknown','401','spend'].includes(x.state)&&!s.hold)return false;
  byIndex.set(x.index,x);nonces.add(x.nonce);
 }
 const pending=parallelPending(j),complete=parallelComplete(j);
 if(j.next!==prefixOf(complete)||pending.length>p.limit||p.closing!==derived||new Set([...pending,...complete]).size!==pending.length+complete.length)return false;
 if(resumable(j)){
  if(j.prevOverlap!==null||!Array.isArray(p.overlaps)||p.overlaps.length!==n-1||p.overlaps.some(h=>typeof h!=='string'||!hex.test(h))||p.closing&&pending.length===0||j.next>=n)return false;
 }else if(p.overlaps!==undefined||pending.length||j.prevOverlap!==undefined||j.state==='processed'&&(p.closing!==null||complete.length!==n)||j.state!=='processed'&&p.closing!==j.state)return false;
 return true;
}
function validParallel(s,j,plan){
 if(reactiveJob(j))return validReactiveParallel(s,j,plan);
 const p=j.parallel,n=plan.chunks.length;
 if(![8,9,10,11].includes(s.version)||!object(p)||!int(p.limit,1,P_LIMIT)||!Array.isArray(p.slots)||p.slots.length!==j.attempts.length||p.slots.length>n||j.inFlight!==null||
 !(p.closing===null||Object.hasOwn(rank,p.closing))||new Set(p.slots.map(x=>x?.index)).size!==p.slots.length)return false;
 let derived=j.cancel?'cancelled':null;
 for(let k=0;k<p.slots.length;k++){
  const x=p.slots[k];
  if(!object(x)||!int(x.index,0,n-1)||x.at!==j.attempts[k]||!slotOutcomes.includes(x.state)||(x.state==='pending'?x.settledAt!==undefined:!int(x.settledAt,x.at,s.clock)))return false;
  // Conservative historical bounds (same-millisecond settlement/admit
  // ordering is not inferable). Every current outstanding lane is exact.
  const previous=p.slots.slice(0,k),definitelyOpen=previous.filter(a=>a.state==='pending'||a.settledAt>x.at).length,
   possiblyComplete=prefixOf(previous.filter(a=>a.state==='complete'&&a.settledAt<=x.at).map(a=>a.index));
  if(definitelyOpen>=p.limit||x.index>=possiblyComplete+p.limit)return false;
  if(x.state==='429'){if(!int(x.retryUntil,x.settledAt,Number.MAX_SAFE_INTEGER)||s.blockUntil<x.retryUntil)return false}
  else if(x.retryUntil!==undefined)return false;
  if(Object.hasOwn(rank,x.state)&&(!derived||rank[x.state]>rank[derived]))derived=x.state;
  if(['unknown','401','spend'].includes(x.state)&&!s.hold)return false;
 }
 const pending=parallelPending(j),complete=parallelComplete(j);
 if(j.next!==prefixOf(complete)||pending.length>p.limit||p.closing!==derived)return false;
 if(resumable(j)){
  if(j.prevOverlap!==null||!Array.isArray(p.overlaps)||p.overlaps.length!==n-1||p.overlaps.some(h=>typeof h!=='string'||!hex.test(h))||p.closing&&pending.length===0||j.next>=n)return false;
 }else{
  if(p.overlaps!==undefined||pending.length||j.prevOverlap!==undefined||j.state==='processed'&&(p.closing!==null||complete.length!==n)||j.state!=='processed'&&p.closing!==j.state)return false;
 }
 return true;
}
const hasChild=(s,prior)=>Object.values(s.jobs).some(j=>j.previous===prior);
const sameSource=(j,uid,model,lang,samples,base)=>j?.uid===uid&&j.model===model&&j.lang===lang&&j.samples===samples&&sourceSignature(j)===base;
function valid(s,now){
 if(!object(s)||![3,4,5,6,7,8,9,10,11].includes(s.version)||!int(now,0,Number.MAX_SAFE_INTEGER)||!int(s.clock,0,now)||!configOK(s.config)||!int(s.policyHighWater,1,Number.MAX_SAFE_INTEGER)||typeof s.policySeal!=='string'||!hex.test(s.policySeal)||typeof s.policyFault!=='boolean'||
 typeof s.hold!=='boolean'||!int(s.blockUntil,0,Number.MAX_SAFE_INTEGER)||!object(s.keys)||
 Object.entries(s.keys).some(([id,t])=>!(/^[a-f0-9]{32}$/.test(id))||!int(t,0,Number.MAX_SAFE_INTEGER))||
 !object(s.jobs)||!object(s.signatures)||Object.keys(s.jobs).length>120||Object.keys(s.signatures).length!==Object.keys(s.jobs).length||
 !Array.isArray(s.reservations)||s.reservations.length>120||!Array.isArray(s.requests)||s.requests.length>3360||s.requests.some(t=>!int(t,0,s.clock)))return false;
 const b=[10,11].includes(s.version)?s.benchmark:null;
 if((![10,11].includes(s.version)&&Object.hasOwn(s,'benchmark'))||([10,11].includes(s.version)&&!Object.hasOwn(s,'benchmark'))||b!==null&&!validBenchmark(s,b,now))return false;
 const seen=new Set();
 for(const r of s.reservations){
  if(!r||typeof r.id!=='string'||!hex.test(r.id)||seen.has(r.id)||!(s.jobs[r.id]||b?.id===r.id)||!int(r.at,0,s.clock)||!int(r.seconds,10,reactiveJob(s.jobs[r.id])?Math.min(1864,s.config.policy.orgHour):1600)||!int(r.micros,1,1000000)||typeof r.uid!=='string')return false;
  seen.add(r.id);
 }
 let activeCount=0,parkedCount=0,fundedOpen=0,parkedNoRow=0;const admitted=b?b.slots.map(x=>x.at):[],cooldowns={},activeKeys=new Set(),activeIds=[];
 if(b?.state!=='active'&&b)cooldowns[b.key]=nextHourBoundary(b.closedAt);
 for(const [id,j] of Object.entries(s.jobs)){
  if(!object(j)||!hex.test(id)||j.id!==id||typeof j.signature!=='string'||!hex.test(j.signature)||s.signatures[j.signature]!==id||
   typeof j.uid!=='string'||!j.uid||typeof j.key!=='string'||!(/^[a-f0-9]{32}$/.test(j.key))||!Object.hasOwn(MODELS,j.model)||!langOK(j.lang)||!int(j.at,0,s.clock)||!int(j.epoch,1,s.policyHighWater)||typeof j.configDigest!=='string'||!hex.test(j.configDigest)||typeof j.cancel!=='boolean')return false;
  if(j.independentRun!==undefined){
   if(j.independentRun!==true||s.version!==11||!independentEpoch(j.epoch)||j.previous!==undefined||typeof j.sourceSignature!=='string'||!hex.test(j.sourceSignature)||j.signature!==independentSignature(j.sourceSignature,j.id))return false;
  }else if(j.previous!==undefined||j.sourceSignature!==undefined){
   const prior=s.jobs[j.previous];
   if(![7,8,9,10,11].includes(s.version)||typeof j.previous!=='string'||!hex.test(j.previous)||typeof j.sourceSignature!=='string'||!hex.test(j.sourceSignature)||!restartable(prior)||!sameSource(prior,j.uid,j.model,j.lang,j.samples,j.sourceSignature)||
    j.signature!==successor(j.sourceSignature,j.previous)||j.at<prior.closedAt||j.epoch<prior.epoch||j.id===j.previous)return false;
  }
  let plan;try{plan=jobPlan(j)}catch{return false}
  if(j.billed!==plan.billed||j.micros!==totalCost(plan,j.model)||!int(j.next,0,plan.chunks.length)||!Array.isArray(j.attempts)||j.attempts.length>attemptMax(j,plan.chunks.length)||j.attempts.some((t,i)=>!int(t,j.at,s.clock)||i>0&&t<j.attempts[i-1]))return false;
  admitted.push(...j.attempts);
  const reservation=s.reservations.find(r=>r.id===id);
  const parallel=j.parallel!==undefined;if(parallel&&!validParallel(s,j,plan))return false;
  // Only opted-in v11 progressive jobs may park. The charge is the
  // exact set of admitted indices (including failed/unknown attempts), not
  // a quote of future chunks. No reservation exists before the first grant.
  const funded=j.funded,open=resumable(j),parked=j.state==='parked';
  if(j.planVersion!==undefined&&(j.planVersion!==PCM130_PLAN||![30,32,34,36,38].includes(j.epoch)||s.version!==11||j.independentRun!==true||!funded||!parallel||!multiScheduler(j)))return false;
  if(j.scheduler!==undefined&&(!multiScheduler(j)||![28,30,32,34,36,38].includes(j.epoch)||s.version!==11||!funded||!parallel||reactiveJob(j)&&(![32,34,36,38].includes(j.epoch)||j.planVersion!==PCM130_PLAN)))return false;
  if(funded!==undefined){
   if(s.version!==11||!parkedEpoch(j.epoch)||open&&(j.epoch!==s.config.epoch||j.configDigest!==s.policySeal||!s.config.enabled)||!parallel||plan.chunks.length<2&&!multiScheduler(j)||!sameFields(funded,open?['at']:funded.parkedClosed===true?['at','parkedClosed']:['at'])||
    !int(funded.at,j.at,open?s.clock:j.closedAt)||j.attempts.some(t=>t>funded.at)||
    (funded.parkedClosed===true&&(open||j.state!=='cancelled'||j.parallel.slots.some(x=>!knownSettled(j,x))||j.parallel.slots.some(x=>x.settledAt>funded.at))))return false;
   if(open){fundedOpen++;if(parked){parkedCount++;if(!j.attempts.length)parkedNoRow++;if(s.active===id||parallelPending(j).length||j.parallel.closing||j.cancel||j.parallel.slots.some(x=>!knownSettled(j,x)||x.settledAt>funded.at))return false}
    else if(!parallelPending(j).length)return false;}
  }else if(parked)return false;
  const expectedCharge=funded?slotCharge(plan,j.model,j.parallel.slots.map(x=>x.index)):{seconds:j.billed,micros:j.micros};
  if(open){
   if(!parked){activeCount++;if(multiJobs(s)){if(activeKeys.has(j.key))return false;activeKeys.add(j.key);activeIds.push(id)}else if(s.active!==id)return false;}
   if(j.next>=plan.chunks.length||j.closedAt!==undefined||!parallel&&j.attempts.length!==j.next+(j.inFlight!==null?1:0)||
    !Array.isArray(j.hashes)||j.hashes.length!==plan.chunks.length||j.hashes.some(h=>typeof h!=='string'||!hex.test(h))||
    sourceSignature(j)!==sourceDigest(j.uid,j.model,j.lang,j.samples,j.hashes,j.planVersion)||
    (expectedCharge.seconds?(!reservation||reservation.at!==(funded?funded.at:j.at)):reservation!==undefined)||
    !parallel&&(j.cancel&&j.inFlight===null||(j.inFlight!==null&&j.inFlight!==j.next)||!(j.next===0&&j.inFlight===null||j.inFlight===plan.chunks.length-1?j.prevOverlap===null:typeof j.prevOverlap==='string'&&hex.test(j.prevOverlap))))return false;
  }else{
   if(!terminalStates.includes(j.state)||!int(j.closedAt,j.at,s.clock)||j.inFlight!==null||j.hashes!==undefined||j.prevOverlap!==undefined||
    j.state==='processed'&&j.next!==plan.chunks.length||j.attempts.some(t=>t>j.closedAt)||
    !parallel&&!(j.attempts.length===j.next||j.state!=='processed'&&j.attempts.length===j.next+1)||
    (!expectedCharge.seconds?reservation!==undefined:(funded?.parkedClosed?funded.at:j.closedAt)>now-MONTH&&!reservation||reservation&&reservation.at!==(funded?.parkedClosed?funded.at:j.closedAt)))return false;
   // A never-dispatched parked cancellation did not use the key. All other
   // terminal jobs retain the existing next-clock-hour cooldown.
   if(!(funded?.parkedClosed&&j.attempts.length===0)){
    const boundary=nextHourBoundary(j.closedAt);if(!int(boundary,0,Number.MAX_SAFE_INTEGER))return false;
    cooldowns[j.key]=Math.max(cooldowns[j.key]||0,boundary);
   }
  }
  if(reservation&&(reservation.uid!==j.uid||reservation.seconds!==expectedCharge.seconds||reservation.micros!==expectedCharge.micros))return false;
 }
 for(const j of Object.values(s.jobs)){const seen=new Set([j.id]);let p=j;
  while(p.previous!==undefined){if(seen.has(p.previous))return false;seen.add(p.previous);p=s.jobs[p.previous];if(!p)return false;}
 }
 admitted.sort((a,b)=>a-b);if(admitted.length!==s.requests.length||admitted.some((t,i)=>t!==s.requests[i]))return false;
 // Cooldown is derived from terminal history, never an independently editable slot quota.
 if(Object.keys(cooldowns).length!==Object.keys(s.keys).length||Object.entries(cooldowns).some(([id,t])=>s.keys[id]!==t))return false;
 const leaseOK=multiJobs(s)?activeCount<=4&&pendingGrants(s)<=P_LIMIT&&s.active===(activeIds.sort()[0]??null):parkedCount<=1&&fundedOpen<=1&&(s.active===null&&activeCount===0||typeof s.active==='string'&&activeCount===1);
 return leaseOK&&s.reservations.length+parkedNoRow<=120&&(!(b?.state==='active')||s.active===null&&parkedCount===0)&&(!multiJobs(s)||structuralCapacity(s)?.ok===true);
}
// Canonical ledger digest only for owner-admin migration. Never return the
// actual ledger fields (UIDs, key slots, signatures, requests or reservations).
export function ledgerStateDigest(value){
 function canon(v){
  if(v===null||typeof v==='string'||typeof v==='boolean'||Number.isSafeInteger(v))return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(canon).join(',')+']';
  if(v&&[Object.prototype,null].includes(Object.getPrototypeOf(v)))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
  throw Error('invalid ledger digest value');
 }
 return sha(canon(value));
}
const policyFields=['orgRpm','orgRpd','orgHour','orgDay','userHour','userDay','orgMonthMicros'];
const sameFields=(v,names)=>object(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
const migrationMeta=new Set(['version','config','policyHighWater','policySeal','policyFault']);
export const ledgerHistoryDigest=s=>ledgerStateDigest(Object.fromEntries(Object.entries(s).filter(([k])=>!migrationMeta.has(k))));
function knownMigrationShape(s,now){
 return valid(s,now)&&sameFields(s,Object.keys(initialLong(s.config)))&&sameFields(s.config,['epoch','binding','enabled','policy'])&&sameFields(s.config.policy,policyFields)&&
 !s.hold&&!s.policyFault&&s.blockUntil<=now&&s.policyHighWater===s.config.epoch&&s.policySeal===policyDigest(s.config)&&
 Object.keys(s.jobs).length>0&&s.requests.length>0&&Object.values(s.jobs).some(j=>j.state==='processed')&&Object.values(s.jobs).every(j=>['processed','cancelled','429','active'].includes(j.state));
}
function idleKnown(s,now){return knownMigrationShape(s,now)&&s.active===null}
// A single intact, settled, still-active job may be quarantined only by an
// explicitly selected recovery migration; no attempt is ever rebound.
function activeKnown(s,now,old){
 if(!knownMigrationShape(s,now)||!configOK(old)||!old.enabled||!s.active)return false;
 const j=s.jobs[s.active];return j?.state==='active'&&j.inFlight===null&&!j.cancel&&j.attempts.length===j.next&&j.epoch===old.epoch&&j.configDigest===policyDigest(old);
}
export function migrationPreview(s,expected,previousBinding,now=Date.now(),sourceVersion=3,recovery=false){
 // First CAS: old v3 owner epoch -> v4 DISABLED epoch, with all history
 // preserved. Every stale v3 transaction fails before callback/tx.update.
 // New customer config is the following epoch; cannot open before readback.
 if(!configOK(expected)||!expected.enabled||!(recovery?sourceVersion===5&&activeKnown(s,now,s.config):idleKnown(s,now))||![3,4,5,6,7,8].includes(sourceVersion)||s.version!==sourceVersion||s.config.enabled!==true||
 !sameFields(expected.policy,policyFields)||expected.epoch!==s.config.epoch+2||s.config.binding!==previousBinding||expected.binding===previousBinding||
 !policyFields.every(k=>s.config.policy[k]===expected.policy[k]))return null;
 const disabled={...structuredClone(expected),epoch:expected.epoch-1,enabled:false};
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,
 previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),
 migrationFieldsOnly:{version:sourceVersion+1,config:disabled,policyHighWater:disabled.epoch,policySeal:policyDigest(disabled),policyFault:false},
 activationFieldsOnly:{config:structuredClone(expected),policyHighWater:expected.epoch,policySeal:policyDigest(expected),policyFault:false}};
}
export function migrationActivationPreview(s,expected,now=Date.now(),targetVersion=4,recoveryPrevious=null){
 // Second CAS only after exact migrated disabled state was read back.
 // Operator must match first CAS receipt history/state digests.
 if(!configOK(expected)||!expected.enabled||!(recoveryPrevious?targetVersion===6&&expected.epoch===recoveryPrevious.epoch+2&&activeKnown(s,now,recoveryPrevious):idleKnown(s,now))||![4,5,6,7,8,9].includes(targetVersion)||s.version!==targetVersion||s.config.enabled!==false||
 !sameFields(expected.policy,policyFields)||expected.epoch!==s.config.epoch+1||expected.binding!==s.config.binding||
 !policyFields.every(k=>s.config.policy[k]===expected.policy[k]))return null;
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,
 previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),
 activationFieldsOnly:{config:structuredClone(expected),policyHighWater:expected.epoch,policySeal:policyDigest(expected),policyFault:false}};
}
function authoritative(s,expected,now){
 if(!valid(s,now))return unavailable();
 const seal=policyDigest(s.config);
 // V11 same-schema releases never self-repair or mark faults on stale requests.
 if(s.version===11)return s.config.enabled&&s.policyHighWater===s.config.epoch&&s.policySeal===seal&&!s.policyFault&&configOK(expected)&&expected.enabled&&seal===policyDigest(expected)?null:unavailable();
 if(s.config.epoch<s.policyHighWater){s.policyFault=true;return unavailable();}
 if(s.config.epoch===s.policyHighWater&&s.policySeal!==seal){s.policyFault=true;return result(503,'configuration-changed');}
 if(s.config.epoch>s.policyHighWater){s.policyHighWater=s.config.epoch;s.policySeal=seal;s.policyFault=false;}
 if(s.policyFault)return result(503,'configuration-changed');
 if(!s.config.enabled)return result(503,'pilot-disabled');
 if(!configOK(expected)||!expected.enabled||policyDigest(s.config)!==policyDigest(expected))return result(503,'configuration-changed');
 return null;
}
function within(s,p,now,uid,extraSec=0,extraCost=0){
 const recent=s.reservations.filter(r=>heldActive(s,r)||r.at>now-MONTH);
 const used=(ms,owner)=>recent.filter(r=>(heldActive(s,r)||r.at>now-ms)&&(!owner||r.uid===owner)).reduce((sum,r)=>sum+r.seconds,0);
 return used(HOUR)+extraSec<=p.orgHour&&used(DAY)+extraSec<=p.orgDay&&used(HOUR,uid)+extraSec<=p.userHour&&used(DAY,uid)+extraSec<=p.userDay&&recent.reduce((sum,r)=>sum+r.micros,0)+extraCost<=p.orgMonthMicros;
}
// Exact lower bound from this application's OWN rolling ledger. Provider may
// still reject; that rejection latches the whole organization. No quota division.
export function budgetReadyAt(s,p,now,uid,seconds,micros,requestCount){
 const bounds=[];
 function window(rows,span,cap,extra,weight){
  if(extra>cap)return false;
  const fixed=rows.filter(x=>heldActive(s,x)).reduce((n,x)=>n+weight(x),0);
  if(fixed+extra>cap)return false;
  const keep=rows.filter(x=>!heldActive(s,x)&&x.at>now-span).sort((a,b)=>a.at-b.at);
  let used=fixed+keep.reduce((n,x)=>n+weight(x),0);
  if(used+extra<=cap){bounds.push(now);return true}
  for(const x of keep){used-=weight(x);if(used+extra<=cap){bounds.push(x.at+span);return true}}
  return false;
 }
 const all=s.reservations,own=all.filter(x=>x.uid===uid),size=x=>x.seconds;
 if(!window(all,HOUR,p.orgHour,seconds,size)||!window(all,DAY,p.orgDay,seconds,size)||
 !window(own,HOUR,p.userHour,seconds,size)||!window(own,DAY,p.userDay,seconds,size)||
 !window(all,MONTH,p.orgMonthMicros,micros,x=>x.micros)||
 !window(requestTimes(s,now,false).map(at=>({at})),DAY,p.orgRpd,requestCount+futureFullRequests(s),()=>1))return null;
 return Math.max(...bounds);
}
// Exact charge of every admitted index, using existing overlap, minimum
// duration and per-request rounding. Never reserve a speculative quote.
function slotCharge(plan,model,indices){
 return indices.reduce((a,i)=>{const c=plan.chunks[i];return {seconds:a.seconds+c.billed,micros:a.micros+Math.ceil(c.billed*MODELS[model]/3600)}},{seconds:0,micros:0});
}
function capacityRecheck(s,p,seconds,micros){
 return multiJobs(s)&&s.reservations.some(r=>heldActive(s,r))&&seconds<=Math.min(p.orgHour,p.orgDay,p.userHour,p.userDay)&&micros<=p.orgMonthMicros?5:null;
}
function slotQuote(s,p,now,uid,model,plan,known,next,limit,excludeId=null,dispatchLimit=limit,charged=known){
 const other=excludeId?{...s,reservations:s.reservations.filter(r=>r.id!==excludeId)}:s;
 const dayCount=providerDay(s,now).length+futureFullRequests(s),eligible=[],window=[];
 for(let i=next;i<Math.min(plan.chunks.length,next+limit);i++)if(!known.includes(i))window.push(i);
 for(const i of window){if(eligible.length>=dispatchLimit)break;const debt=slotCharge(plan,model,[...charged,...eligible,i]);
  if(dayCount+eligible.length+1>p.orgRpd||!within(other,p,now,uid,debt.seconds,debt.micros))break;
  eligible.push(i);
 }
 if(eligible.length)return {fundedCount:known.length,eligible,retryAfter:null,waitKind:null};
 const first=window[0];if(first===undefined)return {fundedCount:known.length,eligible:[],retryAfter:null,waitKind:'review'};
 const debt=slotCharge(plan,model,[...charged,first]);
 const at=budgetReadyAt(other,p,now,uid,debt.seconds,debt.micros,1);
 const recheck=at===null?capacityRecheck(other,p,debt.seconds,debt.micros):wait(at,now);
 return {fundedCount:known.length,eligible:[],retryAfter:recheck,waitKind:recheck===null?'review':'budget'};
}
function fundedView(s,j,now){
 const known=knownIndices(j);
 if(s.hold||j.cancel||j.parallel.closing)return {fundedCount:known.length,eligible:[],retryAfter:null,waitKind:'review'};
 if(s.blockUntil>now)return {fundedCount:known.length,eligible:[],retryAfter:reactiveJob(j)?wait(s.blockUntil,now):null,waitKind:reactiveJob(j)?'provider':'review'};
 if(turnBusy(s,j))return {fundedCount:known.length,eligible:[],retryAfter:5,waitKind:'turn'};
 if(multiJobs(s)&&pendingGrants(s)>=P_LIMIT)return {fundedCount:known.length,eligible:[],retryAfter:1,waitKind:'turn'};
 if(j.state==='parked'&&(s.keys[j.key]||0)>now)return {fundedCount:known.length,eligible:[],retryAfter:wait(s.keys[j.key],now),waitKind:'key'};
 const modernRPM=pcm130(s)&&j.planVersion===PCM130_PLAN;
 const minute=modernRPM?actualMinute(s,now):[];
 if(modernRPM&&minute.length>=s.config.policy.orgRpm)return {fundedCount:known.length,eligible:[],retryAfter:wait(Math.min(...minute)+60000,now),waitKind:'rpm'};
 const limit=multiJobs(s)?Math.min(j.parallel.limit,P_LIMIT-pendingGrants(s),reactiveJob(j)?s.config.policy.orgRpm-minute.length:P_LIMIT):j.parallel.limit;
 return slotQuote(s,s.config.policy,now,j.uid,j.model,jobPlan(j),known,j.next,j.parallel.limit,j.id,limit,j.parallel.slots.map(x=>x.index));
}
function wait(t,now){return Math.max(1,Math.ceil((t-now)/1000))}
const result=(status,code,more={})=>({status,body:{code,...more}});
const unavailable=()=>result(503,'pilot-unavailable');
function terminal(s,j,out,now,retry=0){
 const parked=j.state==='parked',reservation=s.reservations.find(r=>r.id===j.id);
 if(parked){
  if(!j.funded||out!=='cancelled'||parallelPending(j).length||s.active===j.id||keyBusy(s,j))throw Error('park-close-unsafe');
  if(j.attempts.length?!reservation:reservation!==undefined)throw Error('missing-reservation');
  // No new dispatch: keep original debt timestamp. Reanchoring here could
  // exceed headroom already used by another job. No debt is deleted/refunded.
  j.funded={...j.funded,parkedClosed:true};
 }else{if(!currentActive(s,j)||!reservation)throw Error('missing-reservation');reservation.at=now;}
 j.state=out;j.closedAt=now;j.inFlight=null;delete j.hashes;delete j.prevOverlap;if(j.parallel)delete j.parallel.overlaps;
 if(!parked)releaseActive(s);
 if(!parked||j.attempts.length)s.keys[j.key]=Math.max(s.keys[j.key]||0,nextHourBoundary(now));s.clock=now;
 if(out==='unknown'||out==='401'||out==='spend')s.hold=true;
 if(out==='429')s.blockUntil=Math.max(s.blockUntil,now+retry*1000);
}
function start(s,r,config,keys,now){
 const denied=authoritative(s,config,now);if(denied)return denied;const policy=s.config.policy;
 if(s.jobs[r.id]||s.signatures[r.signature]||[10,11].includes(s.version)&&r.id===BENCH_ID)return result(409,'duplicate-job');
 if(pcm130(s)&&(r.planVersion!==PCM130_PLAN||r.independentRun!==true||r.previous)||!pcm130(s)&&r.planVersion!==undefined)return result(409,'client-update-required');
 if(r.independentRun===true){
  if(s.version!==11||!independentEpoch(config.epoch)||r.previous||typeof r.sourceSignature!=='string'||!hex.test(r.sourceSignature)||r.signature!==independentSignature(r.sourceSignature,r.id))return result(409,'invalid-manifest');
 }
 if(r.previous){
  const prior=s.jobs[r.previous];
  if(![7,8,9,10,11].includes(s.version)||!restartable(prior)||!sameSource(prior,r.uid,r.model,r.lang,r.samples,r.sourceSignature)||hasChild(s,r.previous)||r.signature!==successor(r.sourceSignature,r.previous))return result(409,'restart-not-eligible');
 }
 if(s.hold)return result(429,'review-required');
 // Known idle expiration only; never resolve possibly sent work here.
 retireKnownBenchmark(s,s.benchmark,now);
 if(!multiJobs(s)&&s.active||s.benchmark?.state==='active')return result(429,'job-active');
 if(s.blockUntil>now)return result(429,'quota-wait',{retryAfter:wait(s.blockUntil,now)});
 if(Object.keys(s.jobs).length>=120||[10,11].includes(s.version)&&(s.reservations.filter(r=>r.at>now-MONTH).length>=120||s.requests.length+jobPlan(r).chunks.length>3360||Buffer.byteLength(JSON.stringify(s))>750000))return result(429,'review-required');
 const plan=jobPlan(r),cost=totalCost(plan,r.model);
 const reservations=s.reservations.filter(a=>heldActive(s,a)||a.at>now-MONTH||s.jobs[a.id]?.state==='parked');
 const fullFits=providerDay(s,now).length+futureFullRequests(s)+plan.chunks.length<=policy.orgRpd&&within(s,policy,now,r.uid,plan.billed,cost);
 const parkingAvailable=multiJobs(s)||!Object.values(s.jobs).some(j=>j.funded&&resumable(j));
 const heldRow=Object.values(s.jobs).filter(j=>j.state==='parked'&&!j.attempts.length).length;
 if(reservations.length+heldRow>=120)return result(429,'review-required');
 const multiStart=multiJobs(s)&&r.scheduler===(reactiveEpoch(s)?REACTIVE:'multi-slot-v1')&&r.parallel;
 if(multiJobs(s)&&!multiStart)return result(409,'client-update-required');
 const progressive=multiStart||!fullFits&&s.version===11&&parkedEpoch(s.config.epoch)&&r.scheduler==='parked-slot-v1'&&r.parallel&&plan.chunks.length>1&&parkingAvailable;
 let funded=null;
 if(progressive){
  const q=slotQuote(s,policy,now,r.uid,r.model,plan,[],0,r.parallel);
  if(!q.eligible.length)return result(429,'budget-wait',q.retryAfter===null?{}:{retryAfter:q.retryAfter});
  funded={at:now};
 }else if(!fullFits){
  const until=budgetReadyAt(s,policy,now,r.uid,plan.billed,cost,plan.chunks.length);
  const retry=until===null?capacityRecheck(s,policy,plan.billed,cost):wait(until,now);
  return result(429,'budget-wait',retry===null?{}:{retryAfter:retry});
 }
 // A parked job does not own a dispatch key lease. Prefer another eligible
 // key for an ordinary job to reduce waits, but do not block its only key.
 // The same parked key is always rechecked on reacquire; never hop keys.
 const parkedKeys=new Set(Object.values(s.jobs).filter(j=>j.state==='parked').map(j=>j.key));
 const leased=multiJobs(s)?new Set(activeRows(s).map(j=>j.key)):new Set();
 const idleKeys=keys.filter(k=>!leased.has(k));
 if(!idleKeys.length)return result(429,'job-active',{retryAfter:5});
 const free=idleKeys.filter(k=>(s.keys[k]||0)<=now).sort((a,b)=>Number(parkedKeys.has(a))-Number(parkedKeys.has(b))||(s.keys[a]||0)-(s.keys[b]||0)||a.localeCompare(b));
 if(!free.length){const seconds=wait(Math.min(...idleKeys.map(k=>s.keys[k])),now);return result(429,'key-wait',{retryAfter:leased.size?Math.min(seconds,5):seconds})}
 const newJob={id:r.id,uid:r.uid,signature:r.signature,model:r.model,lang:r.lang,samples:r.samples,hashes:r.hashes,
 ...versionView(r),...(r.previous?{previous:r.previous,sourceSignature:r.sourceSignature}:r.independentRun?{independentRun:true,sourceSignature:r.sourceSignature}:{}),...(r.parallel?{parallel:{limit:r.parallel,overlaps:r.overlaps,slots:[],closing:null}}:{}),...(funded?{funded}:{}),...(multiStart?{scheduler:r.scheduler}:{}),epoch:s.config.epoch,configDigest:policyDigest(s.config),key:free[0],state:funded?'parked':'active',next:0,inFlight:null,attempts:[],prevOverlap:null,cancel:false,at:now,billed:plan.billed,micros:cost};
 const newReservations=funded?reservations:[...reservations,{id:r.id,at:now,uid:r.uid,seconds:plan.billed,micros:cost}];
 if(multiJobs(s)){
  // No mutation on denied prospective capacity: store.atomic only receives
  // the original state until the entire worst-case commitment fits.
  const trial={...s,jobs:{...s.jobs,[r.id]:newJob},signatures:{...s.signatures,[r.signature]:r.id},reservations:newReservations,clock:now};
  if(!structuralCapacity(trial)?.ok)return result(429,'ledger-capacity',{notDispatched:true});
 }
 s.jobs[r.id]=newJob;s.signatures[r.signature]=r.id;s.reservations=newReservations;if(!funded)claimActive(s,newJob);s.clock=now;
 return result(200,'reserved',{...versionView(newJob),...retryEcho(newJob),count:plan.chunks.length,billedSeconds:plan.billed,estimatedMicros:cost,...(r.parallel?{parallel:r.parallel}:{}),...(funded?{parked:true,budgetWave:fundedView(s,s.jobs[r.id],now)}:{})});
}
function overlapHash(body,ch,other){
 if(!other)return null;
 const a=Math.max(ch.from,other.from),b=Math.min(ch.to,other.to);
 return b>a?sha(body.subarray(44+2*(a-ch.from),44+2*(b-ch.from))):null;
}
function admit(s,id,uid,i,body,config,keys,now,attempt,previous){
 if(!multiJobs(s))return admitTransition(s,id,uid,i,body,config,keys,now,attempt,previous);
 // Independent safety fence even if an older/malformed source arrived with
 // more committed history than can fit. No provider grant or ledger write.
 if(s.requests.length>=STRUCT_REQ_MAX||structuralCapacity(s)?.ok!==true)return result(429,'ledger-capacity',{notDispatched:true});
 const trial=structuredClone(s),out=admitTransition(trial,id,uid,i,body,config,keys,now,attempt,previous);
 if(!out.internal)return out;
 if(!valid(trial,now))return result(429,'ledger-capacity',{notDispatched:true});
 Object.assign(s,trial);return out;
}
function admitTransition(s,id,uid,i,body,config,keys,now,attempt,previous){
 const denied=authoritative(s,config,now);if(denied)return denied;const policy=s.config.policy;
 const j=s.jobs[id];
 if(!j||j.uid!==uid||!resumable(j)||j.state==='active'&&!currentActive(s,j)||j.state==='parked'&&!j.funded)return result(409,'job-not-active');
 if(j.inFlight!==null)return result(409,'in-flight-no-retry');
 if(j.epoch!==s.config.epoch||j.configDigest!==policyDigest(s.config))return result(503,'configuration-changed');
 if(reactiveJob(j)){
  const last=latestAttempt(j,i);
  if(!runUUID.test(attempt||'')||(previous&&!runUUID.test(previous))||i<j.next||j.parallel.slots.some(x=>x.nonce===attempt)||(!last?!!previous:!safeRejected(last)||last.previous!==undefined||previous!==last.nonce))return result(409,'duplicate-or-out-of-order');
 }else if(attempt||previous||j.parallel&&(i<j.next||j.parallel.slots.some(x=>x.index===i)))return result(409,'duplicate-or-out-of-order');
 if(!j.funded&&!within(s,policy,now,uid)){
  if(!multiJobs(s))return result(429,'budget-wait');
  const at=budgetReadyAt(s,policy,now,uid,0,0,0),retry=at===null?capacityRecheck(s,policy,0,0):wait(at,now);
  return retry===null?result(429,'review-required'):result(429,'preflight-budget',{notDispatched:true,retryAfter:retry});
 }
 if(j.cancel||s.hold||!keys.includes(j.key)||!reactiveJob(j)&&s.blockUntil>now)return result(429,'review-required');
 if(j.parallel){
  if(j.parallel.closing)return result(409,'job-closing');
  if(parallelPending(j).length>=j.parallel.limit||i>=j.next+j.parallel.limit)return result(429,'preflight-window',{retryAfter:1,...(reactiveJob(j)?{notDispatched:true}:{})});
 }else if(i!==j.next)return result(409,'duplicate-or-out-of-order');
 const plan=jobPlan(j),ch=plan.chunks[i];
 if(!ch||body.length!==ch.bytes||validateWav(body,j.planVersion===PCM130_PLAN?PCM130_MAX_SECONDS:MAX_SECONDS)!==ch.samples/HZ||sha(body)!==j.hashes[i])return result(400,'chunk-mismatch');
 if(j.parallel){
  // Both adjacent copies must match the SAME precommitted seam digest,
  // independent of admission/settlement order. Refuse before provider.
  if(i&&overlapHash(body,ch,plan.chunks[i-1])!==j.parallel.overlaps[i-1]||i+1<plan.chunks.length&&overlapHash(body,ch,plan.chunks[i+1])!==j.parallel.overlaps[i])return result(400,'overlap-mismatch');
 }else if(i&&overlapHash(body,ch,plan.chunks[i-1])!==j.prevOverlap)return result(400,'overlap-mismatch');
 const requests=providerDay(s,now),minute=actualMinute(s,now);
 if(multiJobs(s)&&pendingGrants(s)>=P_LIMIT)return result(429,'preflight-window',{notDispatched:true,retryAfter:1});
 if(j.funded){
  // Duplicate/ownership/bytes/overlap fences already verified above. Only
  // this exact atomic pre-dispatch rejection can clear a client pending lane.
  const q=fundedView(s,j,now);
  if(!q.eligible.includes(i)){
   if(q.waitKind==='review')return result(429,'review-required');
   const code=q.waitKind==='turn'?'preflight-turn':q.waitKind==='key'?'preflight-key':q.waitKind==='rpm'?'preflight-rpm':q.waitKind==='provider'?'preflight-provider':'preflight-budget';
   return result(429,code,{notDispatched:true,retryAfter:q.retryAfter??1});
  }
 }
 if(requests.length>=policy.orgRpd)return j.funded||multiJobs(s)?result(429,'preflight-budget',{notDispatched:true,retryAfter:wait(Math.min(...requests)+DAY,now)}):result(429,'budget-wait');
 if(minute.length>=policy.orgRpm)return result(429,'preflight-rpm',{notDispatched:true,retryAfter:wait(Math.min(...minute)+60000,now)});
 if(j.funded){
  // Reacquire one global dispatch slot and charge this exact index in the
  // SAME transaction as the pending receipt. No speculative reservation.
  if(turnBusy(s,j)||j.state==='parked'&&(s.keys[j.key]||0)>now)throw Error('turn-fence');
  const debt=slotCharge(plan,j.model,[...j.parallel.slots.map(x=>x.index),i]);
  const other={...s,reservations:s.reservations.filter(x=>x.id!==id)};
  if(!within(other,policy,now,uid,debt.seconds,debt.micros))throw Error('budget-fence');
  let r=s.reservations.find(x=>x.id===id);if(!r&&s.reservations.length>=120)return result(429,'review-required');if(!r){r={id,at:now,uid,...debt};s.reservations.push(r)}else Object.assign(r,{at:now,...debt});
  j.funded={at:now};j.state='active';claimActive(s,j);
 }
 s.requests.push(now);j.attempts.push(now);if(j.parallel)j.parallel.slots.push({index:i,at:now,state:'pending',...(reactiveJob(j)?{nonce:attempt,...(previous?{previous}:{}),dispatchAt:null}:{})});else{j.inFlight=i;j.prevOverlap=overlapHash(body,ch,plan.chunks[i+1])}s.clock=now;
 return {status:200,body:{code:'admitted'},internal:{key:j.key,model:j.model,language:j.lang,duration:ch.samples/HZ,last:i===plan.chunks.length-1,reactive:reactiveJob(j)}};
}
// Atomic marker immediately before I/O. An ambiguous marker ACK never sends.
function markDispatch(s,id,uid,i,attempt,config,now){
 const denied=authoritative(s,config,now);if(denied)throw Error('dispatch-fenced');
 const j=s.jobs[id],a=j?.parallel?.slots.find(x=>x.index===i&&x.nonce===attempt);
 if(!reactiveJob(j)||j.uid!==uid||!currentActive(s,j)||a?.state!=='pending'||a.dispatchAt!==null)throw Error('dispatch-fenced');
 if(j.cancel||j.parallel.closing||s.hold)return false;
 if(s.blockUntil>now)return hasActual429Cause(s,a.at,s.blockUntil,now)?{deferUntil:s.blockUntil}:false;
 if(actualMinute(s,now).length>s.config.policy.orgRpm||providerDay(s,now).length>s.config.policy.orgRpd)return false;
 const trial=structuredClone(s),slot=trial.jobs[id].parallel.slots.find(x=>x.nonce===attempt);slot.dispatchAt=now;trial.clock=now;
 if(!valid(trial,now))throw Error('dispatch-fenced');
 Object.assign(s,trial);return true;
}
function strictRetrySeconds(v,now){
 if(typeof v!=='string')return null;
 let d;if(/^\d{1,12}$/.test(v)){const seconds=Number(v);return int(seconds,0,31*86400)?Math.max(1,seconds):null}
 d=Date.parse(v);return Number.isFinite(d)&&new Date(d).toUTCString()===v&&int(Math.max(1,Math.ceil((d-now)/1000)),1,31*86400)?Math.max(1,Math.ceil((d-now)/1000)):null;
}
function closeParallel(s,j,out,now,retry=0){
 // Admission closes on the first known failure, while already-granted
 // siblings drain. An ambiguous result holds the entire organization.
 if(!j.parallel.closing||rank[out]>rank[j.parallel.closing])j.parallel.closing=out;
 if(['unknown','401','spend'].includes(out))s.hold=true;
 if(out==='429')s.blockUntil=Math.max(s.blockUntil,now+retry*1000);
}
function settle(s,id,i,out,now,retry=0,attempt=null,retryProven=false,deferUntil=null){
 if(!multiJobs(s))return settleTransition(s,id,i,out,now,retry,attempt,retryProven,deferUntil);
 const trial=structuredClone(s),answer=settleTransition(trial,id,i,out,now,retry,attempt,retryProven,deferUntil);
 if(!valid(trial,now))throw Error('structural-settlement-fence');
 Object.assign(s,trial);return answer;
}
function settleTransition(s,id,i,out,now,retry=0,attempt=null,retryProven=false,deferUntil=null){
 if(!valid(s,now))throw Error('bad-ledger');
 const j=s.jobs[id];
 if(j?.parallel){
  if(!currentActive(s,j))throw Error('unknown-state');
  const slot=j.parallel.slots.find(x=>x.index===i&&(!reactiveJob(j)||x.nonce===attempt));
  if(!slot||slot.state!=='pending')throw Error('unknown-state');
  if(reactiveJob(j)&&slot.dispatchAt===null&&out!=='cancelled')throw Error('unknown-state');
   slot.state=out;slot.settledAt=now;
   const deferred=reactiveJob(j)&&out==='cancelled'&&slot.dispatchAt===null&&int(deferUntil,slot.at,s.blockUntil)&&hasActual429Cause(s,slot.at,deferUntil,now);
   const eligible=reactiveJob(j)&&(out==='429'&&retryProven===true||deferred)&&slot.previous===undefined&&!j.cancel&&!j.parallel.closing&&!s.hold&&j.parallel.slots.filter(safeRejected).length<RETRY_PER_JOB;
   if(out==='429'){slot.retryUntil=now+retry*1000;s.blockUntil=Math.max(s.blockUntil,slot.retryUntil);if(eligible)slot.retryEligible=true;if(reactiveJob(j)&&!retryProven)s.hold=true}
   if(eligible&&deferred){slot.deferred=true;slot.retryUntil=deferUntil;slot.retryEligible=true}
   if(out!=='complete'&&!eligible)closeParallel(s,j,out,now,retry);
  j.next=prefixOf(parallelComplete(j));s.clock=now;
  if(parallelPending(j).length===0){
   if(j.parallel.closing||j.next===jobPlan(j).chunks.length){terminal(s,j,j.parallel.closing||'processed',now);return reactiveJob(j)?{terminal:true,retryEligible:false,deferred:false}:true;}
   if(j.funded){
    const r=s.reservations.find(x=>x.id===id);if(!r)throw Error('missing-reservation');
    // Last known settlement releases the slot, retaining exact charge.
    // Active reservation remained counted even if old while another key ran.
    r.at=now;j.funded={at:now};j.state='parked';releaseActive(s);
   }
  }
   return reactiveJob(j)?{terminal:false,retryEligible:eligible,deferred:eligible&&deferred,...(eligible&&deferred?{retryAfter:wait(Math.max(deferUntil,s.blockUntil),now)}:{})}:false;
  }
  if(!currentActive(s,j)||j.inFlight!==i||j.next!==i)throw Error('unknown-state');
 if(out!=='complete'){terminal(s,j,out,now,retry);return false;}
 j.next++;j.inFlight=null;s.clock=now;
 if(j.cancel||j.next===jobPlan(j).chunks.length){terminal(s,j,j.cancel?'cancelled':'processed',now);return true;}
 return false;
}
function cancel(s,id,uid,now,expected=null){
 if(!valid(s,now))return unavailable();
 // P5 cannot use normal cancellation to mutate a quarantined P4 job.
 if(expected){const denied=authoritative(s,expected,now);if(denied)return denied;}
 const j=s.jobs[id];
 if(!j||j.uid!==uid)return result(404,'job-not-found');
 if(!resumable(j))return result(200,'already-terminal');
 if(j.state==='parked'&&keyBusy(s,j))return result(409,'abandon-not-safe');
 if(expected&&(j.epoch!==expected.epoch||j.configDigest!==policyDigest(expected)))return result(409,'recovery-required');
 if(j.parallel){
  j.cancel=true;closeParallel(s,j,'cancelled',now);s.clock=now;
  if(parallelPending(j).length)return result(200,'cancel-pending');
  terminal(s,j,j.parallel.closing,now);return result(200,'cancelled');
 }
 if(j.inFlight!==null){j.cancel=true;s.clock=now;return result(200,'cancel-pending')}
 terminal(s,j,'cancelled',now);return result(200,'cancelled');
}
const head=(r,k)=>typeof r.headers?.[k]==='string'?r.headers[k]:'';
function retryAfter(v,now){
 if(/^\d+$/.test(v||'')){const n=Number(v);return int(n,1,31536000)?n:31536000}
 const d=Date.parse(v);return Number.isFinite(d)?Math.max(1,Math.ceil((d-now)/1000)):3600;
}
// Best-effort per-runtime status coalescing only (not a distributed quota).
// No completed result/auth caching; same exact bearer+binding may share ONE
// concurrent revocation/ledger read. Distinct probes bounded in memory.
const statusInFlight=new Map();
function coalescedStatus(config,bearer,fn){
 const fingerprint=sha(JSON.stringify([config.binding,config.epoch,sha(bearer)]));
 if(statusInFlight.has(fingerprint))return statusInFlight.get(fingerprint);
 if(statusInFlight.size>=256)return result(429,'status-busy');
 const pending=Promise.resolve().then(fn).finally(()=>{if(statusInFlight.get(fingerprint)===pending)statusInFlight.delete(fingerprint)});
 statusInFlight.set(fingerprint,pending);return pending;
}
export function makeLongHandler({ownerUid,origin,keys,config,mode='owner-only',recoveryPrevious=null,previousRuntime=null,verify,store,send,now=Date.now,benchmarkVersion=null,retiredBenchmark=null,retiredBenchmarkOrigin=null,progressiveBudget=false,requiredBenchmarkDigest=null}={}){
 const ledgerVersion=progressiveBudget===true&&mode==='signed-in-queue-all-parallel'?11:benchmarkVersion===FIXTURE_MANIFEST&&mode==='signed-in-queue-all-parallel'?10:mode==='signed-in-queue-all-parallel'?9:mode==='signed-in-queue-parallel'?8:mode==='signed-in-queue-restart'?7:mode==='signed-in-queue-dialog'?6:mode==='signed-in-queue'?5:mode==='signed-in-password'?4:3;
 const allowsIndependentRun=ledgerVersion===11&&mode==='signed-in-queue-all-parallel'&&independentEpoch(config?.epoch);
 const atomic=fn=>store.atomic(s=>{if(s.version!==ledgerVersion)throw Error('ledger-version');if(retiredBenchmark&&!knownRetiredBenchmark(s.benchmark,retiredBenchmarkOrigin||previousRuntime,retiredBenchmark))throw Error('retired-benchmark-receipt-required');if(progressiveBudget&&(!configOK(s.config)||!s.config.enabled||s.policyFault||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||s.policySeal!==policyDigest(config)||requiredBenchmarkDigest&&ledgerStateDigest(s.benchmark)!==requiredBenchmarkDigest))throw Error('sealed-ledger-binding-required');return fn(s)});
 const ready=['owner-only','signed-in-password','signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)&&ownerUid&&typeof origin==='string'&&origin.startsWith('https://')&&Array.isArray(keys)&&keys.length>=1&&keys.length<=4&&new Set(keys.map(k=>k.id)).size===keys.length&&keys.every(k=>/^[a-f0-9]{32}$/.test(k.id))&&configOK(config)&&config.enabled&&(!progressiveBudget||ledgerVersion===11&&parkedEpoch(config.epoch)&&configOK(previousRuntime)&&previousRuntime.epoch===config.epoch-2&&configOK(retiredBenchmarkOrigin)&&retiredBenchmark&&(config.epoch===20||hex.test(requiredBenchmarkDigest||'')))&&verify&&store?.atomic&&send;
 return async req=>{
  if(!ready)return unavailable();if(req.method!=='POST')return result(405,'method');
  const statusOnly=head(req,'x-km-action')==='status';
  if(head(req,'origin')!==origin||head(req,'x-km-disclosure')!==(statusOnly?'groq-pilot-status-v1':'groq-long-v3'))return result(403,'consent-required');
  const auth=head(req,'authorization');if(!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(auth))return result(401,'auth-required');
  // A status probe has a zero-byte contract. Reject malformed probes before
  // Firebase revocation lookup and store read. No provider or quota side effect.
  if(statusOnly){if(head(req,'content-type')!=='application/octet-stream')return result(400,'invalid-request');try{if((await req.readBody(0)).length!==0)return result(400,'invalid-request')}catch{return unavailable()}}
  async function authenticate(){
   try{const principal=await verify(auth.slice(7));if(typeof principal?.uid!=='string'||!principal.uid||principal.uid.length>128||principal.anonymous===true||mode==='owner-only'&&principal.uid!==ownerUid)return result(403,'owner-only');return {uid:principal.uid}}catch{return result(401,'auth-required')}
  }
  if(statusOnly){
   const check=async()=>{const p=await authenticate();if(!p.uid)return p;
    // No admission, upload, charge, lease or quota mutation. Exact enabled
    // epoch/version via durable read, never cache success after response.
    try{return await atomic(s=>authoritative(s,config,now())||result(200,['signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?'signed-in-queue-available':mode==='signed-in-password'?'signed-in-cloud-available':'owner-pilot-available',mode==='signed-in-queue-all-parallel'?{parallel:P_LIMIT,shortParallel:true,...(allowsIndependentRun?{independentRuns:true}:{}) ,...(multiJobs(s)?{multiJobs:true}:{}),...(pcm130(s)?{pcmPlan:PCM130_PLAN}:{}),...(reactiveEpoch(s)?{reactive429:'v1'}:{})}:mode==='signed-in-queue-parallel'?{parallel:P_LIMIT}:{}))}catch{return unavailable()}
   };
   return mode!=='owner-only'?coalescedStatus(config,auth,check):check();
  }
  const principal=await authenticate();if(!principal.uid)return principal;const uid=principal.uid;
  const raw=head(req,'x-km-job'),action=head(req,'x-km-action');
  if(!idPattern.test(raw)||!['start','chunk','cancel',...(['signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?['inspect','abandon']:[]),...(['signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?['recover-inspect','recover-abandon']:[]),...(['signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?['restart-inspect']:[]),...(['signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?['parallel-recover-inspect','parallel-recover-abandon']:[])].includes(action)||head(req,'content-type')!=='application/octet-stream')return result(400,'invalid-request');
  const id=sha(uid+'\0'+raw);
  if(action==='restart-inspect'){
   // Exact same UID/file proof. Read-only terminal predecessor inspection;
   // never attempts a provider call, reserves budget or admits a new run.
   const proof=head(req,'x-km-recovery-proof');
   if(!hex.test(proof))return result(400,'invalid-request');
   try{if((await req.readBody(0)).length!==0||req.signal?.aborted)return result(400,'invalid-request');
    return await atomic(s=>{
     const t=now();if(!valid(s,t)||s.hold||s.policyFault||!s.config.enabled||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||s.policySeal!==policyDigest(config))return unavailable();
     const j=s.jobs[id];if(!j||j.uid!==uid)return result(404,'job-not-found');
     if(sourceSignature(j)!==proof||j.model!==head(req,'x-km-model')||j.lang!==head(req,'x-km-language')||!restartable(j)||hasChild(s,id))return result(409,'restart-not-eligible');
     return result(200,'restart-terminal-known',{state:j.state,next:j.next,count:jobPlan(j).chunks.length});
    })
   }catch{return unavailable()}
  }
  if(action==='parallel-recover-inspect'||action==='parallel-recover-abandon'){
   const proof=head(req,'x-km-recovery-proof'),ticket=head(req,'x-km-recovery-ticket');
   const parse=v=>{if(v==='-')return [];if(!/^(?:\d{1,2})(?:,\d{1,2}){0,27}$/.test(v))return null;const xs=v.split(',').map(Number);return xs.every((x,i)=>i===0||x>xs[i-1])?xs:null};
   const known=parse(head(req,'x-km-parallel-known')),pending=parse(head(req,'x-km-parallel-pending'));
   if(!hex.test(proof)||!known||!pending||known.some(x=>pending.includes(x))||action==='parallel-recover-abandon'&&!hex.test(ticket))return result(400,'invalid-request');
   try{if((await req.readBody(0)).length!==0||req.signal?.aborted)return result(400,'invalid-request');
    return await atomic(s=>{
     const t=now();if(!valid(s,t)||s.hold||s.policyFault||!s.config.enabled||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||s.policySeal!==policyDigest(config))return unavailable();
     const j=s.jobs[id];if(!j||j.uid!==uid||!j.parallel||sourceSignature(j)!==proof||j.model!==head(req,'x-km-model')||j.lang!==head(req,'x-km-language'))return result(404,'job-not-found');
     const count=jobPlan(j).chunks.length,done=parallelComplete(j),missing=done.filter(i=>!known.includes(i));
     if([...known,...pending].some(i=>!int(i,0,count-1))||known.some(i=>!done.includes(i))||missing.some(i=>!pending.includes(i))||parallelPending(j).length||j.parallel.slots.some(x=>!knownSettled(j,x)))return result(409,'abandon-not-safe');
     const fence=sha(JSON.stringify([j.id,j.signature,j.epoch,j.configDigest,j.parallel.slots,s.policySeal,known,pending]));
     // Positively processed terminal with exact missing local ACKs: only a
     // read-only receipt, never an abandon mutation of a processed job.
     if(mode==='signed-in-queue-all-parallel'&&action==='parallel-recover-inspect'&&j.state==='processed'&&done.length===count&&missing.length>0)return result(200,'parallel-recovery-terminal-known',{completed:done,missing,count,ticket:fence});
     if(mode==='signed-in-queue-all-parallel'&&previousRuntime&&configOK(previousRuntime)&&previousRuntime.enabled&&previousRuntime.epoch===config.epoch-2&&j.epoch<=previousRuntime.epoch&&j.state==='cancelled'&&action==='parallel-recover-inspect'){
      // A lost acknowledgement of an already committed prior parallel
      // abandonment can reconcile read-only under the exact former seal.
      const priorFence=sha(JSON.stringify([j.id,j.signature,j.epoch,j.configDigest,j.parallel.slots,policyDigest(previousRuntime),known,pending]));
      if(ticket===priorFence)return result(200,'parallel-recovery-terminal',{completed:done,missing,count});
     }
     if(j.state==='cancelled'&&action==='parallel-recover-inspect'&&ticket===fence)return result(200,'parallel-recovery-terminal',{completed:done,missing,count});
     if(!resumable(j)||j.state==='active'&&!currentActive(s,j)||j.cancel||j.parallel.closing||j.epoch!==config.epoch||j.configDigest!==s.policySeal)return result(409,'abandon-not-safe');
     const parkedKeyBusy=j.state==='parked'&&keyBusy(s,j);
     if(action==='parallel-recover-inspect')return parkedKeyBusy?result(409,'parked-key-busy'):result(200,'parallel-recovery-view',{completed:done,missing,count,ticket:fence});
     if(ticket!==fence||req.signal?.aborted)return result(409,'abandon-not-safe');
     // Exact reviewed ticket and same known parked state: the only safe
     // no-mutation abandon retry receipt, if another job borrowed its key.
     if(parkedKeyBusy)return result(409,'parked-key-busy',{notMutated:true});
     j.cancel=true;closeParallel(s,j,'cancelled',t);terminal(s,j,'cancelled',t);return result(200,'parallel-recovery-abandoned',{completed:done,missing,count});
    })
   }catch{return unavailable()}
  }
  if(action==='recover-inspect'||action==='recover-abandon'){
   // Exact file-derived signature, same authenticated user and reviewed
   // acknowledgement boundary. The body MUST be zero bytes. No provider send.
   const proof=head(req,'x-km-recovery-proof'),ticket=head(req,'x-km-recovery-ticket'),ix=head(req,'x-km-index'),pending=head(req,'x-km-recovery-pending');
   if(!hex.test(proof)||!/^\d{1,2}$/.test(ix)||!(pending==='-'||pending===ix)||action==='recover-abandon'&&!hex.test(ticket))return result(400,'invalid-request');
   try{if((await req.readBody(0)).length!==0||req.signal?.aborted)return result(400,'invalid-request');
    return await atomic(s=>{
     const t=now();
     // Exact read-only authority: do not repair config/seal or mark faults in
     // either preview or commit. A moved policy, hold or unknown is a stop.
     if(!valid(s,t)||s.hold||s.policyFault||!s.config.enabled||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||s.policySeal!==policyDigest(config))return unavailable();
     const j=s.jobs[id];if(!j||j.uid!==uid||sourceSignature(j)!==proof||j.model!==head(req,'x-km-model')||j.lang!==head(req,'x-km-language'))return result(404,'job-not-found');
     if(j.parallel)return result(409,'parallel-recovery-required');
     const local=Number(ix),count=jobPlan(j).chunks.length,old=!!recoveryPrevious&&configOK(recoveryPrevious)&&recoveryPrevious.enabled&&recoveryPrevious.epoch===config.epoch-2&&j.epoch===recoveryPrevious.epoch&&j.configDigest===policyDigest(recoveryPrevious);
     const current=j.epoch===config.epoch&&j.configDigest===s.policySeal;
     if(local>=count||j.next<local||j.next>local+(pending==='-'?0:1)||j.inFlight!==null||j.cancel||j.attempts.length!==j.next)return result(409,'abandon-not-safe');
     if(mode==='signed-in-queue-all-parallel'&&action==='recover-inspect'&&j.state==='processed'&&j.next===count&&local+1===count&&pending===ix){
      const ticket=sha(JSON.stringify([j.id,j.signature,j.epoch,j.configDigest,j.next,j.attempts,s.policySeal,local,pending]));
      return result(200,'recovery-terminal-known',{next:j.next,count,ticket});
     }
     // Old v6 terminal ACK may be reconciled read-only after the idle v7
     // metadata migration. The old policy seal comes from the exact prior
     // deployment binding; no old active operation is authorized.
     if(['signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)&&previousRuntime&&configOK(previousRuntime)&&previousRuntime.enabled&&previousRuntime.epoch===config.epoch-2&&j.epoch<=previousRuntime.epoch&&j.state==='cancelled'&&action==='recover-inspect'){
      const priorFence=sha(JSON.stringify([j.id,j.signature,j.epoch,j.configDigest,j.next,j.attempts,policyDigest(previousRuntime),local,pending]));
      if(ticket===priorFence)return result(200,'recovery-terminal',{next:j.next,count});
     }
     if(!current&&!old)return result(409,'abandon-not-safe');
     // Digest binds only this exact job/account/ledger epoch and reviewed
     // boundary; unchanged after successful cancellation, permitting read-
     // only reconciliation of lost abandonment ACK without repeating writes.
     const fence=sha(JSON.stringify([j.id,j.signature,j.epoch,j.configDigest,j.next,j.attempts,s.policySeal,local,pending]));
     if(j.state==='cancelled'&&action==='recover-inspect'&&ticket===fence)return result(200,'recovery-terminal',{next:j.next,count});
     if(!currentActive(s,j)||j.next>=count)return result(409,'abandon-not-safe');
     if(action==='recover-inspect')return result(200,'recovery-view',{next:j.next,count,ticket:fence,quarantined:old});
     if(ticket!==fence||req.signal?.aborted)return result(409,'abandon-not-safe');
     terminal(s,j,'cancelled',t);return result(200,'recovery-abandoned',{next:j.next,count});
    })
   }catch{return unavailable()}
  }
  if(action==='inspect'){
   // Zero-audio, same user, read-only. No key slot IDs/output/text ever leave.
   try{if((await req.readBody(0)).length!==0)return result(400,'invalid-request');
    return await atomic(s=>{
     if(!valid(s,now())||s.policyFault||!s.config.enabled||
      s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||
      s.policySeal!==policyDigest(config))return unavailable();
     const j=s.jobs[id];if(!j||j.uid!==uid)return result(404,'job-not-found');
     return result(200,'job-view',{...versionView(j),...retryEcho(j),state:j.state,next:j.next,count:jobPlan(j).chunks.length,
      inFlight:j.parallel?parallelPending(j).length>0:j.inFlight!==null,cancelPending:j.cancel,...(j.parallel?{parallel:j.parallel.limit,completed:parallelComplete(j),pending:parallelPending(j),closing:j.parallel.closing}:{}),...(resumable(j)&&(j.epoch!==s.config.epoch||j.configDigest!==s.policySeal)?{recoveryRequired:true}:{}),...(j.state==='parked'?{parked:true}:{}),...(resumable(j)&&j.funded?{budgetWave:fundedView(s,j,now())}:{})});
    })
   }catch{return unavailable()}
  }
  if(action==='abandon'){
   // Exact known checkpoint only. Never turn a pending/unknown request into
   // a refund or retry. No provider send; full reservation and cooldown stay.
   const ix=head(req,'x-km-index');if(!/^\d{1,2}$/.test(ix))return result(400,'invalid-index');
   try{if((await req.readBody(0)).length!==0)return result(400,'invalid-request');
    return await atomic(s=>{
     const t=now(),denied=authoritative(s,config,t);if(denied)return denied;
     const j=s.jobs[id];if(!j||j.uid!==uid)return result(404,'job-not-found');
     if(j.parallel||s.hold||!currentActive(s,j)||j.inFlight!==null||j.cancel||j.next!==Number(ix)||j.epoch!==s.config.epoch||j.configDigest!==policyDigest(s.config))
       return result(409,'abandon-not-safe');
     terminal(s,j,'cancelled',t);return result(200,'abandoned-known',{next:j.next})
    })
   }catch{return unavailable()}
  }
  if(action==='cancel'){try{return await atomic(s=>cancel(s,id,uid,now(),['signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)?config:null))}catch{return unavailable()}}
  if(req.signal?.aborted)return result(499,'cancelled-before-send');
  if(action==='start'){
   let manifest,plan;try{const bytes=await req.readBody(4096);if(bytes.length>4096)throw Error();manifest=JSON.parse(bytes.toString('utf8'));plan=planSamples(manifest.samples,manifest.planVersion)}catch{return result(400,'invalid-manifest')}
   const model=head(req,'x-km-model'),lang=head(req,'x-km-language');
   if(!Object.hasOwn(MODELS,model)||!['','ja','vi','en'].includes(lang)||!Array.isArray(manifest.hashes)||manifest.hashes.length!==plan.chunks.length||manifest.hashes.some(h=>typeof h!=='string'||!hex.test(h)))return result(400,'invalid-manifest');
   const largePlan=[30,32,34,36,38].includes(config.epoch)&&ledgerVersion===11;
   if(largePlan&&manifest.planVersion!==PCM130_PLAN||!largePlan&&manifest.planVersion!==undefined)return result(409,'client-update-required');
   const base=sourceDigest(uid,model,lang,manifest.samples,manifest.hashes,manifest.planVersion);
   let previous=null;if(manifest.previousJob!==undefined){
    if(!['signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)||typeof manifest.previousJob!=='string'||!idPattern.test(manifest.previousJob)||manifest.previousJob===raw)return result(400,'invalid-manifest');
    previous=sha(uid+'\0'+manifest.previousJob);
   }
   const independentRun=manifest.independentRun!==undefined;
   if(independentRun&&(manifest.independentRun!=='v1'||!allowsIndependentRun||previous||!runUUID.test(raw)))return result(400,'invalid-manifest');
   const signature=previous?successor(base,previous):independentRun?independentSignature(base,id):base;
   const parallel=manifest.parallel,overlaps=manifest.overlaps;
   if(parallel!==undefined||overlaps!==undefined){
    if(!['signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)||!int(parallel,1,P_LIMIT)||!Array.isArray(overlaps)||overlaps.length!==plan.chunks.length-1||overlaps.some(h=>typeof h!=='string'||!hex.test(h)))return result(400,'invalid-manifest');
   }
      // Exact E28 capability and new scheduler marker: old cached starts are
   // rejected before any reservation or PCM admission. Existing job inspect/
   // chunk/recovery continues through its unchanged durable identity.
   const multi=[28,30,32,34,36,38].includes(config.epoch)&&ledgerVersion===11;
   if(largePlan&&(!independentRun||previous))return result(409,'client-update-required');
   if(multi&&(manifest.scheduler!==([32,34,36,38].includes(config.epoch)?REACTIVE:'multi-slot-v1')||!int(parallel,1,Math.min(P_LIMIT,plan.chunks.length))))return result(409,'client-update-required');
   if(!multi&&manifest.scheduler!==undefined&&(manifest.scheduler!=='parked-slot-v1'||!parallel||plan.chunks.length<2))return result(400,'invalid-manifest');
   try{return await atomic(s=>start(s,{id,signature,uid,model,lang,samples:manifest.samples,hashes:manifest.hashes,...versionView(manifest),...(previous?{previous,sourceSignature:base}:independentRun?{independentRun:true,sourceSignature:base}:{}),...(parallel?{parallel,overlaps}:{}) ,...(manifest.scheduler?{scheduler:manifest.scheduler}:{})},config,keys.map(k=>k.id),now()))}catch{return unavailable()}
  }
  const ix=head(req,'x-km-index');if(!/^\d{1,2}$/.test(ix))return result(400,'invalid-index');const i=Number(ix);
  let body;try{const larger=[30,32,34,36,38].includes(config.epoch)&&ledgerVersion===11;body=await req.readBody(larger?PCM130_MAX_BYTES:MAX_BYTES);if(!validateWav(body,larger?PCM130_MAX_SECONDS:MAX_SECONDS))throw Error()}catch{return result(400,'invalid-wav')}
  if(req.signal?.aborted)return result(499,'cancelled-before-send');
  const attempt=head(req,'x-km-attempt'),previous=head(req,'x-km-previous-attempt');
   let grant;try{grant=await atomic(s=>admit(s,id,uid,i,body,config,keys.map(k=>k.id),now(),attempt,previous))}catch{return unavailable()}
   if(!grant.internal){if([32,34,36,38].includes(config.epoch)&&runUUID.test(attempt)&&grant.body.notDispatched===true)grant.body.attempt=attempt;return grant}
   let outcome='unknown',answer=result(502,'unknown-no-retry'),after=0,retryProven=false,deferUntil=null,mark=true;
  try{
   if(req.signal?.aborted){outcome='cancelled';answer=result(499,'cancelled-before-send')}
    else if(grant.internal.reactive&&(mark=await atomic(s=>markDispatch(s,id,uid,i,attempt,config,now())))!==true){outcome='cancelled';answer=result(499,'cancelled-before-send');if(Number.isSafeInteger(mark?.deferUntil)&&!req.signal?.aborted)deferUntil=mark.deferUntil}
    else{
     const res=await send({keyId:grant.internal.key,model:grant.internal.model,language:grant.internal.language,body,signal:req.signal});
    if(res.status===400&&res.blockedSpend===true){outcome='spend';answer=result(429,'provider-spend-limit');}
    else if(res.status===429){outcome='429';const strict=grant.internal.reactive?strictRetrySeconds(res.retryAfter,now()):null;retryProven=strict!==null;after=strict??(grant.internal.reactive?Math.max(3600,retryAfter(res.retryAfter,now())):retryAfter(res.retryAfter,now()));answer=result(429,'provider-quota',grant.internal.reactive&&strict===null?{}:{retryAfter:after})}
    else if(res.status===401||res.status===403){outcome='401';answer=result(503,'credential-review')}
    else if(res.status===200&&!req.signal?.aborted){const parsed=normalize(res.body,grant.internal.duration);outcome='complete';answer=result(200,'chunk-complete',{index:i,...parsed});}
   }
  }catch{}
  try{const ended=await atomic(s=>settle(s,id,i,outcome,now(),after,attempt,retryProven,deferUntil));if(grant.internal.reactive){if(answer.status===200){answer.body.terminal=ended.terminal;answer.body.attempt=attempt}if(outcome==='429'&&ended.retryEligible)answer=result(429,'provider-quota-retry',{retryAfter:after,attempt,notAccepted:true});else if(ended.deferred)answer=result(409,'provider-deferred-before-send',{retryAfter:ended.retryAfter,attempt,notDispatched:true});}else if(answer.status===200)answer.body.terminal=ended}catch{return result(503,'unknown-no-retry')}
  return answer;
 }
}



// Fixed one-shot owner benchmark. Exact ordinary ledger, no separate quota.
const benchPending=(b,a)=>b.slots.filter(x=>x.state==='pending'&&(a===undefined||Math.floor(x.index/10)===a));
const benchCompleted=(b,a)=>b.slots.filter(x=>x.state==='complete'&&(a===undefined||Math.floor(x.index/10)===a));
const activeAuthorization=(a,t)=>validBenchmarkAuthorization(a)&&t>=a.notBefore&&t<=a.expires;
const sameWave=(x,i)=>x.wave===Math.floor((i%10)/ARMS[Math.floor(i/10)]);
const validTransport=x=>object(x)&&sameFields(x,['startUs','endUs'])&&int(x.startUs,0,120000000)&&int(x.endUs,x.startUs,120000000);
function validBenchmark(s,b,t){
 if(!object(b)||b.id!==BENCH_ID||s.jobs[BENCH_ID]||typeof b.uid!=='string'||!b.uid||b.uid.length>128||
  !/^[a-f0-9]{32}$/.test(b.key||'')||b.fixture!==FIXTURE_MANIFEST||!int(b.epoch,1,s.policyHighWater)||!hex.test(b.configDigest||'')||
  !validBenchmarkAuthorization(b.authorization)||!int(b.at,b.authorization.notBefore,Math.min(s.clock,b.authorization.expires))||
  !Array.isArray(b.armStarts)||b.armStarts.length>3||b.armStarts.some((v,i)=>!int(v,i?b.armStarts[i-1]:b.at,Math.min(s.clock,b.authorization.expires)))||
  !Array.isArray(b.slots)||b.slots.length>30||!Array.isArray(b.peaks)||b.peaks.length!==3||b.peaks.some((v,i)=>!int(v,0,ARMS[i]))||
  !(b.closing===null||Object.hasOwn(rank,b.closing))||typeof b.cancel!=='boolean')return false;
 if(b.closing!==null&&!int(b.closingAt,b.at,s.clock)||b.closing===null&&b.closingAt!==undefined)return false;
 const r=s.reservations.filter(r=>r.id===BENCH_ID);
 if(r.length>1||((b.state==='active'||b.closedAt>t-MONTH)&&r.length!==1)||
  r.some(r=>r.uid!==b.uid||r.seconds!==SECONDS||r.micros!==MICROS||r.at!==(b.state==='active'?b.at:b.closedAt)))return false;
 let derived=b.cancel?'cancelled':null;
 for(let k=0;k<b.slots.length;k++){
  const x=b.slots[k],a=Math.floor(k/10);
  if(!object(x)||x.index!==k||!sameWave(x,k)||a>=b.armStarts.length||!int(x.at,b.armStarts[a],Math.min(s.clock,b.authorization.expires))||
   !int(x.arrival,b.armStarts[a],x.at)||!slotOutcomes.includes(x.state)||b.closingAt!==undefined&&x.at>b.closingAt)return false;
  const group=waveIndices(a,x.wave),seed=b.slots[group[0]];
  if(!group.every(i=>b.slots[i]?.wave===x.wave&&b.slots[i]?.at===x.at&&b.slots[i]?.arrival===x.arrival)||seed.at!==x.at||b.peaks[a]<group.length)return false;
  const previous=b.slots.slice(0,group[0]);if(previous.some(y=>y.state!=='complete'||y.settledAt>x.at))return false;
  const prevArm=previous.filter(y=>Math.floor(y.index/10)<a);
  if(prevArm.length!==a*10||prevArm.some(y=>y.settledAt>b.armStarts[a]))return false;
  if(x.state==='pending'){if(x.settledAt!==undefined||x.transport!==undefined||x.admissionUs!==undefined||x.output!==undefined||x.retryUntil!==undefined||x.staleResolved!==undefined)return false}
  else{
   if(!int(x.settledAt,x.at,s.clock))return false;
   if(x.staleResolved===true){
    if(x.state!=='unknown'||x.settledAt<x.at+BENCHMARK_STALE_MS||x.transport!==undefined||x.admissionUs!==undefined)return false;
   }else if(x.staleResolved!==undefined||!int(x.admissionUs,0,120000000)||x.transport!==undefined&&!validTransport(x.transport))return false;
   if(x.state==='complete'){
    if(!validTransport(x.transport)||typeof x.output!=='string'||Buffer.byteLength(x.output)>OUTPUT_MAX_BYTES)return false;
    try{const y=JSON.parse(x.output);if(!y||!Array.isArray(y.segments)||typeof y.timed!=='boolean'||![null,'groq-verbose-json-v1'].includes(y.wordTiming))return false}catch{return false}
   }else if(x.output!==undefined)return false;
   if(['429','401','spend'].includes(x.state)&&!validTransport(x.transport))return false;
   if(x.state==='429'){if(!int(x.retryUntil,x.settledAt,Number.MAX_SAFE_INTEGER)||s.blockUntil<x.retryUntil)return false}
   else if(x.retryUntil!==undefined)return false;
   if(Object.hasOwn(rank,x.state)&&(!derived||rank[x.state]>rank[derived]))derived=x.state;
   if(['unknown','401','spend'].includes(x.state)&&!s.hold)return false;
  }
 }
 for(let a=0;a<b.armStarts.length;a++)if(a>0&&(benchCompleted(b,a-1).length!==10||benchCompleted(b,a-1).some(x=>x.settledAt>b.armStarts[a])))return false;
 const pending=benchPending(b);
 if(derived!==b.closing||pending.length&&new Set(pending.map(x=>Math.floor(x.index/10)+':'+x.wave)).size!==1||ARMS.some((n,a)=>benchPending(b,a).length>n||b.peaks[a]<benchPending(b,a).length))return false;
 if(b.state==='active')return b.closedAt===undefined&&s.active===null&&!(b.closing&&pending.length===0)&&benchCompleted(b).length!==30&&b.epoch===s.config.epoch&&b.configDigest===s.policySeal;
 return terminalStates.includes(b.state)&&int(b.closedAt,b.at,s.clock)&&pending.length===0&&b.slots.every(x=>x.settledAt<=b.closedAt)&&(b.state==='processed'?b.closing===null&&benchCompleted(b).length===30:b.closing===b.state);
}
function benchAuthority(s,c,t){
 if(s.version!==10||!valid(s,t)||!configOK(c)||!c.enabled||!s.config.enabled||s.policyFault||
  s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||s.policySeal!==policyDigest(c))return unavailable();return null;
}
const knownIdleDeadline=b=>Math.max(b.at,...b.armStarts,...b.slots.map(x=>x.settledAt??b.at))+BENCHMARK_STALE_MS;
function retireKnownBenchmark(s,b,t){
 if(!b||b.state!=='active'||b.closing||benchPending(b).length||!(t>b.authorization.expires||t>=knownIdleDeadline(b)))return false;
 b.cancel=true;benchStop(s,b,'cancelled',t);benchClose(s,b,'cancelled',t);return true;
}
function benchClose(s,b,out,t){
 const r=s.reservations.find(r=>r.id===BENCH_ID);if(!r)throw Error('missing-benchmark-reservation');
 r.at=t;b.state=out;b.closedAt=t;s.clock=t;s.keys[b.key]=Math.max(s.keys[b.key]||0,nextHourBoundary(t));
}
function benchStop(s,b,out,t){
 if(b.closing===null)b.closingAt=t;
 if(!b.closing||rank[out]>rank[b.closing])b.closing=out;
 if(['unknown','401','spend'].includes(out))s.hold=true;s.clock=t;
}
function benchPreflight(s,keys,uid,t,auth){
 const p=s.config.policy;
 if(!activeAuthorization(auth,t))return result(403,'benchmark-expired');
 if(s.benchmark!==null)return result(409,'benchmark-ever-reserved');
 if(s.active||s.hold||s.policyFault||s.blockUntil>t)return result(429,'review-required');
 if(Object.keys(s.jobs).length>=120||s.reservations.filter(r=>r.at>t-MONTH).length>=120||s.requests.length+REQUESTS>3360||Buffer.byteLength(JSON.stringify(s))>450000)return result(429,'review-required');
 if(p.orgRpm!==10||p.orgRpd!==100||p.orgHour!==1800||p.orgDay!==7200||MICROS>10000)return result(503,'unverified-benchmark-policy');
 if(s.requests.filter(x=>x>t-DAY).length+REQUESTS>p.orgRpd||!within(s,p,t,uid,SECONDS,MICROS)){
  const at=budgetReadyAt(s,p,t,uid,SECONDS,MICROS,REQUESTS);return result(429,'budget-wait',at===null?{}:{retryAfter:wait(at,t)});
 }
 // Do not hold customers while waiting for first-arm capacity.
 const minute=s.requests.filter(x=>x>t-60000);if(minute.length)return result(429,'preflight-rpm',{retryAfter:wait(Math.max(...minute)+60000,t)});
 if(!keys.some(k=>(s.keys[k]||0)<=t))return result(429,'key-wait',{retryAfter:wait(Math.min(...keys.map(k=>s.keys[k])),t)});
 return null;
}
function benchReserve(s,c,keys,uid,t,auth){
 const denied=benchAuthority(s,c,t)||benchPreflight(s,keys,uid,t,auth);if(denied)return denied;
 const free=keys.filter(k=>(s.keys[k]||0)<=t).sort((a,b)=>(s.keys[a]||0)-(s.keys[b]||0)||a.localeCompare(b));
 if(!free.length)return result(429,'key-wait',{retryAfter:wait(Math.min(...keys.map(k=>s.keys[k])),t)});
 const b={id:BENCH_ID,fixture:FIXTURE_MANIFEST,authorization:structuredClone(auth),uid,key:free[0],epoch:c.epoch,configDigest:s.policySeal,at:t,state:'active',armStarts:[],peaks:[0,0,0],slots:[],closing:null,cancel:false};
 s.benchmark=b;s.reservations=s.reservations.filter(r=>r.at>t-MONTH);s.reservations.push({id:BENCH_ID,at:t,uid,seconds:SECONDS,micros:MICROS});s.clock=t;
 return result(200,'benchmark-reserved',{requests:REQUESTS,billedSeconds:SECONDS,estimatedMicros:MICROS,arms:ARMS,fixture:FIXTURE_MANIFEST});
}
function benchBegin(s,c,uid,a,t,auth){
 const denied=benchAuthority(s,c,t);if(denied)return denied;const b=s.benchmark,p=s.config.policy;
 if(!b||b.uid!==uid||b.state!=='active'||b.closing||s.hold||s.blockUntil>t)return result(409,'benchmark-not-active');
 if(!sameAuthorization(auth,b.authorization))return result(403,'benchmark-expired');
 if(retireKnownBenchmark(s,b,t))return result(409,'benchmark-idle-expired');
 if(!activeAuthorization(auth,t))return result(403,'benchmark-expired');
 if(a!==b.armStarts.length||(a>0&&benchCompleted(b,a-1).length!==10))return result(409,'benchmark-arm-order');
 if(!within(s,p,t,uid)||s.requests.filter(x=>x>t-DAY).length+(30-b.slots.length)>p.orgRpd)return result(429,'budget-wait');
 const minute=s.requests.filter(x=>x>t-60000);if(minute.length)return result(429,'preflight-rpm',{retryAfter:wait(Math.max(...minute)+60000,t)});
 b.armStarts.push(t);s.clock=t;return result(200,'benchmark-arm-ready',{arm:a,lanes:ARMS[a]});
}
function benchAdmitWave(s,c,uid,a,wave,arrival,bodies,t,auth,keys){
 const denied=benchAuthority(s,c,t);if(denied)return denied;const b=s.benchmark,p=s.config.policy,indices=waveIndices(a,wave);
 if(!indices||!b||b.uid!==uid||b.state!=='active')return result(409,'benchmark-not-active');
 if(!sameAuthorization(auth,b.authorization)||!keys.includes(b.key))return result(403,'benchmark-expired');
 if(retireKnownBenchmark(s,b,t))return result(409,'benchmark-idle-expired');
 if(!activeAuthorization(auth,t))return result(403,'benchmark-expired');
 if(indices.some(i=>b.slots.some(x=>x.index===i)))return result(409,'benchmark-no-replay');
 if(a!==b.armStarts.length-1||b.closing||s.hold||s.blockUntil>t||benchPending(b).length||b.slots.length!==indices[0]||b.slots.some(x=>x.state!=='complete'))return result(409,'benchmark-wave-closed');
 if(!within(s,p,t,uid)||s.requests.filter(x=>x>t-DAY).length+indices.length>p.orgRpd)return result(429,'budget-wait');
 if(bodies.length!==indices.length||bodies.some((body,j)=>sha(body)!==FIXTURE_HASHES[indices[j]%10]||validateWav(body)!==10))return result(400,'fixture-mismatch');
 const minute=s.requests.filter(x=>x>t-60000);if(minute.length+indices.length>p.orgRpm)return result(429,'preflight-rpm',{retryAfter:wait(Math.min(...minute)+60000,t)});
 for(const index of indices){b.slots.push({index,wave,arrival:Math.max(b.armStarts[a],Math.min(t,arrival)),at:t,state:'pending'});s.requests.push(t)}
 b.peaks[a]=Math.max(b.peaks[a],indices.length);s.clock=t;return {...result(200,'benchmark-wave-admitted'),internal:{key:b.key}};
}
function benchSettle(s,c,uid,index,out,admissionUs,transport,output,t,retry=0){
 const denied=benchAuthority(s,c,t);if(denied)throw Error('benchmark-fence');
 const b=s.benchmark,x=b?.slots.find(x=>x.index===index);if(!b||b.uid!==uid||b.state!=='active'||!x||x.state!=='pending')throw Error('benchmark-unknown');
 x.state=out;x.settledAt=t;x.admissionUs=admissionUs;if(transport)x.transport=transport;
 if(out==='complete')x.output=output;
 else{benchStop(s,b,out,t);if(out==='429'){x.retryUntil=t+retry*1000;s.blockUntil=Math.max(s.blockUntil,x.retryUntil)}}
 s.clock=t;if(!benchPending(b).length&&(b.closing||benchCompleted(b).length===30))benchClose(s,b,b.closing||'processed',t);return b.state;
}
const staleIndices=(b,t)=>benchPending(b).filter(x=>x.at+BENCHMARK_STALE_MS<=t).map(x=>x.index);
const stopTicket=(b,s,t)=>sha(JSON.stringify([b.id,b.authorization.id,b.epoch,b.configDigest,b.state,b.cancel,b.closing,b.slots.map(x=>[x.index,x.at,x.state,x.settledAt??null]),staleIndices(b,t),s.policySeal]));
function benchStopConfirmed(s,c,uid,auth,ticket,t){
 const denied=benchAuthority(s,c,t);if(denied)return denied;const b=s.benchmark;
 if(!b||b.uid!==uid||!sameAuthorization(auth,b.authorization)||b.state!=='active'||stopTicket(b,s,t)!==ticket)return result(409,'benchmark-review-changed');
 b.cancel=true;benchStop(s,b,'cancelled',t);
 for(const i of staleIndices(b,t)){const x=b.slots[i];x.state='unknown';x.settledAt=t;x.staleResolved=true;benchStop(s,b,'unknown',t)}
 if(!benchPending(b).length)benchClose(s,b,b.closing,t);
 return result(200,'benchmark-stop-requested',{pending:benchPending(b).length,hold:s.hold});
}
function transportPeak(xs){
 // Every wave is measured inside ONE invocation / one monotonic clock.
 // End-before-start tie means only positively overlapping HTTP intervals.
 const events=xs.filter(x=>validTransport(x.transport)&&x.transport.endUs>x.transport.startUs).flatMap(x=>[[x.transport.startUs,1],[x.transport.endUs,-1]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 let active=0,peak=0;for(const [,n] of events){active+=n;peak=Math.max(active,peak)}return peak;
}
function benchView(s,c,uid,t,auth,keys){
 const denied=benchAuthority(s,c,t);if(denied)return denied;const b=s.benchmark;
 if(!b){const why=benchPreflight(s,keys,uid,t,auth);
  return result(200,activeAuthorization(auth,t)?'benchmark-unused':'benchmark-expired',{fixture:FIXTURE_MANIFEST,requests:REQUESTS,billedSeconds:SECONDS,arms:ARMS,expires:auth.expires,canReserve:!why,...(why?{reviewCode:why.body.code,...(why.body.retryAfter?{retryAfter:why.body.retryAfter}:{})}:{})});
 }
 if(b.uid!==uid||!sameAuthorization(auth,b.authorization))return unavailable();
 const arm=b.armStarts.length,admissibleArm=b.state==='active'&&!b.closing&&arm<3&&(arm===0||benchCompleted(b,arm-1).length===10);
 const readyAt=admissibleArm?Math.max(t,...s.requests.filter(x=>x>t-60000).map(x=>x+60000)):null;
 return result(200,'benchmark-view',{state:b.state,closing:b.closing,hold:s.hold,nextArm:admissibleArm?arm:null,readyAt,serverNow:t,processed:benchCompleted(b).length,attempted:b.slots.length,pending:benchPending(b).map(x=>x.index),
  ...(b.state==='active'?{stopTicket:stopTicket(b,s,t),stalePending:staleIndices(b,t),knownIdleExpiresAt:benchPending(b).length||b.closing?null:Math.min(b.authorization.expires,knownIdleDeadline(b))}:{}),
  arms:ARMS.map((lanes,a)=>{
   const xs=b.slots.filter(x=>Math.floor(x.index/10)===a),done=b.armStarts[a]!==undefined&&xs.length===10&&xs.every(x=>x.state==='complete');
   const end=xs.length?Math.max(...xs.map(x=>x.settledAt||x.at)):null,prior=a?b.slots.filter(x=>Math.floor(x.index/10)===a-1):[];
   const waves=[];for(let q=0;q<Math.ceil(10/lanes);q++){
    const group=xs.filter(x=>x.wave===q);if(!group.length)continue;
    waves.push({wave:q,observedHttpPeak:transportPeak(group),traceComplete:group.every(x=>validTransport(x.transport)),count:group.length});
   }
   return {lanes,admittedPeak:b.peaks[a],started:b.armStarts[a]!==undefined,complete:done,
    verifiedHttpPeak:done&&waves.every(w=>w.traceComplete)?Math.max(...waves.map(w=>w.observedHttpPeak)):null,waves,
    armWallMs:done?end-b.armStarts[a]:null,interArmGapMs:b.armStarts[a]===undefined?null:b.armStarts[a]-(a?Math.max(...prior.map(x=>x.settledAt)):b.at),
    providerSumMs:xs.reduce((sum,x)=>sum+(validTransport(x.transport)?(x.transport.endUs-x.transport.startUs)/1000:0),0),
    results:xs.map(x=>({clip:x.index%10+1,wave:x.wave,state:x.state,admissionMs:x.admissionUs===undefined?null:x.admissionUs/1000,
     httpStartUs:x.transport?.startUs??null,httpEndUs:x.transport?.endUs??null,httpMs:validTransport(x.transport)?(x.transport.endUs-x.transport.startUs)/1000:null,result:x.output===undefined?null:JSON.parse(x.output)}))};
  })});
}
// Owner-only, body exactly zero; server-owned immutable fixtures. Wave
// number is a fixed route index; no caller control of number of lanes/files.
export function makeFixedBenchmarkHandler({authorization,ownerUid,origin,keys,config,verify,store,send,now=Date.now,mono=()=>performance.now()}={}){
 const ready=validBenchmarkAuthorization(authorization)&&origin==='https://kotoba-mori.vercel.app'&&ownerUid&&configOK(config)&&config.enabled&&config.epoch===16&&
  Array.isArray(keys)&&keys.length>=1&&keys.length<=4&&new Set(keys.map(k=>k.id)).size===keys.length&&keys.every(k=>/^[a-f0-9]{32}$/.test(k.id))&&typeof verify==='function'&&typeof send==='function'&&store?.atomic;
 return async req=>{
  if(!ready||req.method!=='POST'||head(req,'origin')!==origin||head(req,'x-km-disclosure')!=='groq-fixed-public-benchmark-v1'||
   head(req,'x-km-fixture')!==FIXTURE_MANIFEST||head(req,'content-type')!=='application/octet-stream'||!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(head(req,'authorization'))||req.signal?.aborted)return unavailable();
  const arrival=now(),entryMono=mono(),action=head(req,'x-km-action'),ix=head(req,'x-km-index'),ticket=head(req,'x-km-benchmark-ticket');
  if(!['benchmark-view','benchmark-reserve','benchmark-begin','benchmark-wave','benchmark-stop'].includes(action)||
   !(action==='benchmark-begin'?/^[0-2]$/.test(ix):action==='benchmark-wave'?/^(?:[0-9]|1[0-2]|20)$/.test(ix):ix==='')||
   (action==='benchmark-stop'?!hex.test(ticket):ticket!==''))return result(400,'benchmark-invalid');
  try{if((await req.readBody(0)).length!==0||req.signal?.aborted)return result(400,'benchmark-invalid');
   const principal=await verify(head(req,'authorization').slice(7));if(principal?.uid!==ownerUid||principal?.anonymous===true||req.signal?.aborted)return unavailable();
   const uid=principal.uid,keys0=keys.map(k=>k.id),atomic=store.atomic,auth=authorization;
   if(action==='benchmark-view')return await atomic(s=>benchView(s,config,uid,now(),auth,keys0));
   if(action==='benchmark-reserve'){
    for(let i=0;i<10;i++)await verifiedFixture(i);if(req.signal?.aborted)return unavailable();
    return await atomic(s=>benchReserve(s,config,keys0,uid,now(),auth));
   }
   if(action==='benchmark-begin')return await atomic(s=>benchBegin(s,config,uid,Number(ix),now(),auth));
   if(action==='benchmark-stop')return await atomic(s=>benchStopConfirmed(s,config,uid,auth,ticket,now()));
   const a=Math.floor(Number(ix)/10),wave=Number(ix)%10,indices=waveIndices(a,wave);if(!indices)return result(400,'benchmark-invalid');
   const bodies=await Promise.all(indices.map(i=>verifiedFixture(i%10)));if(req.signal?.aborted)return result(499,'cancelled-before-send');
   const grant=await atomic(s=>benchAdmitWave(s,config,uid,a,wave,arrival,bodies,now(),auth,keys0));if(!grant.internal)return grant;
   // One invocation and shared monotonic clock per wave. Capture actual
   // outbound fetch start and completion of response/body processing
   // inside provider adapter, not ledger grant or UI promise time.
   const waveMono=mono(),admissionUs=Math.max(0,Math.min(120000000,Math.round((waveMono-entryMono)*1000)));
   let settleChain=Promise.resolve();
   const serializeSettlement=fn=>{const next=settleChain.then(fn);settleChain=next.catch(()=>{});return next};
   const receipts=await Promise.allSettled(indices.map(async (i,j)=>{
    let out='unknown',answerCode='unknown-no-retry',retry=0,output,startUs,endUs,traceBad=false;
    const observe={start(){if(startUs!==undefined)traceBad=true;else startUs=Math.max(0,Math.round((mono()-waveMono)*1000))},
     end(){if(startUs===undefined||endUs!==undefined)traceBad=true;else endUs=Math.max(0,Math.round((mono()-waveMono)*1000))}};
    try{
     if(req.signal?.aborted||!activeAuthorization(auth,now())||admissionUs>=120000000){out='cancelled';answerCode='cancelled-before-send'}
     else{
      const res=await send({keyId:grant.internal.key,model:MODEL,language:LANG,body:bodies[j],signal:req.signal,observe});
      if(traceBad||!validTransport({startUs,endUs}))throw Error('unobserved-transport');
      if(res.status===400&&res.blockedSpend===true){out='spend';answerCode='provider-spend-limit'}
      else if(res.status===429){out='429';retry=retryAfter(res.retryAfter,now());answerCode='provider-quota'}
      else if(res.status===401||res.status===403){out='401';answerCode='credential-review'}
      else if(res.status===200&&!req.signal?.aborted){
       const obj=normalize(res.body,10);output=JSON.stringify(obj);if(Buffer.byteLength(output)>OUTPUT_MAX_BYTES)throw Error('benchmark-result-cap');
       out='complete';answerCode='benchmark-clip-complete';
      }
     }
    }catch{}
    const tr=!traceBad&&validTransport({startUs,endUs})?{startUs,endUs}:undefined;
    try{const state=await serializeSettlement(()=>atomic(s=>benchSettle(s,config,uid,i,out,admissionUs,tr,output,now(),retry)));return {index:i,code:answerCode,state}}
    catch{return {index:i,code:'unknown-no-retry'}}
   }));
   const all=receipts.map((r,j)=>r.status==='fulfilled'?r.value:{index:indices[j],code:'unknown-no-retry'});
   if(!all.every(r=>r.code==='benchmark-clip-complete'&&['active','processed'].includes(r.state)))return result(409,'benchmark-wave-stopped',{arm:a,wave,receipts:all});
   return result(200,'benchmark-wave-complete',{arm:a,wave,indices:all.map(x=>x.index)});
  }catch{return unavailable()}
 };
}
// Read-only owner CAS preview; no reset or mutation endpoint.
export function fixedBenchmarkMigrationPreview(s,expected,previousBinding,t){
 if(!configOK(expected)||!expected.enabled||expected.epoch!==16||s?.version!==9||s.config?.epoch!==14||!idleKnown(s,t)||
  s.config.binding!==previousBinding||!s.config.enabled||expected.binding===previousBinding||!sameFields(expected.policy,policyFields)||
  !policyFields.every(k=>s.config.policy[k]===expected.policy[k]))return null;
 const disabled={...structuredClone(expected),epoch:15,enabled:false};
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,
  previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),
  migrationFieldsOnly:{version:10,benchmark:null,config:disabled,policyHighWater:15,policySeal:policyDigest(disabled),policyFault:false},
  activationFieldsOnly:{config:structuredClone(expected),policyHighWater:16,policySeal:policyDigest(expected),policyFault:false}};
}
export function fixedBenchmarkActivationPreview(s,expected,t){
 if(!configOK(expected)||!expected.enabled||expected.epoch!==16||s?.version!==10||s.benchmark!==null||s.active!==null||!valid(s,t)||s.hold||s.policyFault||s.blockUntil>t||
  s.config.enabled!==false||s.config.epoch!==15||s.policyHighWater!==15||s.policySeal!==policyDigest(s.config)||s.config.binding!==expected.binding||
  !policyFields.every(k=>s.config.policy[k]===expected.policy[k]))return null;
 const {benchmark,...prior}=s;
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,
  previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(prior),
  activationFieldsOnly:{config:structuredClone(expected),policyHighWater:16,policySeal:policyDigest(expected),policyFault:false}};
}


// One-time read-only retirement preview. Same v10 schema, exact settled
// benchmark and customer history retained. No provider, reservation, reset,
// benchmark mutation, activation action or permission change in this code.
function knownRetiredBenchmark(b,previous,authorization){
 return !!b&&configOK(previous)&&previous.enabled===true&&previous.epoch===16&&['processed','cancelled','429'].includes(b.state)&&Array.isArray(b.slots)&&
  !benchPending(b).length&&b.slots.every(x=>['complete','cancelled','429'].includes(x.state))&&b.epoch===16&&b.configDigest===policyDigest(previous)&&sameAuthorization(b.authorization,authorization);
}
function retirementState(s,expected,previous,authorization,t,disabled){
 if(!configOK(expected)||!expected.enabled||expected.epoch!==18||!configOK(previous)||!previous.enabled||previous.epoch!==16||
  !validBenchmarkAuthorization(authorization)||s?.version!==10||!valid(s,t)||
  !sameFields(s,Object.keys(initialLong(s.config,10)))||!sameFields(s.config,['epoch','binding','enabled','policy'])||
  !sameFields(s.config.policy,policyFields)||!sameFields(expected.policy,policyFields)||!sameFields(previous.policy,policyFields)||
  s.active!==null||s.hold||s.policyFault||s.blockUntil>t||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||
  Object.keys(s.jobs).length===0||!Object.values(s.jobs).some(j=>j.state==='processed')||
  !Object.values(s.jobs).every(j=>['processed','cancelled','429'].includes(j.state))||
  !policyFields.every(k=>s.config.policy[k]===expected.policy[k]&&previous.policy[k]===expected.policy[k])||expected.binding===previous.binding)return null;
 const b=s.benchmark;
 if(!knownRetiredBenchmark(b,previous,authorization))return null;
 if(disabled?(s.config.enabled!==false||s.config.epoch!==17||s.config.binding!==expected.binding):(s.config.enabled!==true||s.config.epoch!==16||s.config.binding!==previous.binding||s.policySeal!==policyDigest(previous)))return null;
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),
  benchmarkReceiptDigest:ledgerStateDigest(b),benchmarkTerminal:{state:b.state,attempted:b.slots.length,completed:benchCompleted(b).length}};
}
export function benchmarkRetirementPreview(s,expected,previous,authorization,t){
 const safe=retirementState(s,expected,previous,authorization,t,false);if(!safe)return null;
 const disabled={...structuredClone(expected),epoch:17,enabled:false};
 return {...safe,migrationFieldsOnly:{config:disabled,policyHighWater:17,policySeal:policyDigest(disabled),policyFault:false},
  activationFieldsOnly:{config:structuredClone(expected),policyHighWater:18,policySeal:policyDigest(expected),policyFault:false}};
}
export function benchmarkRetirementActivationPreview(s,expected,previous,authorization,t){
 const safe=retirementState(s,expected,previous,authorization,t,true);if(!safe)return null;
 return {...safe,activationFieldsOnly:{config:structuredClone(expected),policyHighWater:18,policySeal:policyDigest(expected),policyFault:false}};
}


// v10 -> v11 explicit idle-only metadata seal. Do not transform old debt,
// history, faults or terminal receipt. Separate exact epoch16 origin proof
// verifies the immutable retired benchmark; epoch18 prior seals old users.
function parkedMigrationState(s,expected,previous,origin,authorization,t,disabled){
 if(!configOK(expected)||!expected.enabled||expected.epoch!==20||!configOK(previous)||!previous.enabled||previous.epoch!==18||!configOK(origin)||!origin.enabled||origin.epoch!==16||
  !validBenchmarkAuthorization(authorization)||s?.version!==(disabled?11:10)||!valid(s,t)||!sameFields(s,Object.keys(initialLong(s.config,s.version)))||
  !sameFields(s.config,['epoch','binding','enabled','policy'])||!sameFields(s.config.policy,policyFields)||!sameFields(previous.policy,policyFields)||!sameFields(expected.policy,policyFields)||!sameFields(origin.policy,policyFields)||
  s.active!==null||s.hold||s.policyFault||s.blockUntil>t||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||
  !Object.values(s.jobs).some(j=>j.state==='processed')||!Object.values(s.jobs).every(j=>['processed','cancelled','429'].includes(j.state)&&j.funded===undefined&&j.epoch<=18)||
  !policyFields.every(k=>s.config.policy[k]===expected.policy[k]&&previous.policy[k]===expected.policy[k]&&origin.policy[k]===expected.policy[k])||
  expected.binding===previous.binding||expected.binding===origin.binding||previous.binding===origin.binding||!knownRetiredBenchmark(s.benchmark,origin,authorization))return null;
 if(disabled?s.config.enabled!==false||s.config.epoch!==19||s.config.binding!==expected.binding:s.config.enabled!==true||s.config.epoch!==18||s.config.binding!==previous.binding||s.policySeal!==policyDigest(previous))return null;
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),
  benchmarkReceiptDigest:ledgerStateDigest(s.benchmark),benchmarkTerminal:{state:s.benchmark.state,attempted:s.benchmark.slots.length,completed:benchCompleted(s.benchmark).length}};
}
export function parkedSchedulerMigrationPreview(s,expected,previous,origin,authorization,t){
 const safe=parkedMigrationState(s,expected,previous,origin,authorization,t,false);if(!safe)return null;
 const disabled={...structuredClone(expected),epoch:19,enabled:false};
 return {...safe,migrationFieldsOnly:{version:11,config:disabled,policyHighWater:19,policySeal:policyDigest(disabled),policyFault:false},activationFieldsOnly:{config:structuredClone(expected),policyHighWater:20,policySeal:policyDigest(expected),policyFault:false}};
}
export function parkedSchedulerActivationPreview(s,expected,previous,origin,authorization,t){
 const safe=parkedMigrationState(s,expected,previous,origin,authorization,t,true);if(!safe)return null;
 return {...safe,activationFieldsOnly:{config:structuredClone(expected),policyHighWater:20,policySeal:policyDigest(expected),policyFault:false}};
}

// V11 -> same V11 rebind; no job schema/version, provider debt, attempts, clock or benchmark mutation.
const SAME_SCHEMA_POLICY=Object.freeze({orgRpm:10,orgRpd:100,orgHour:1800,orgDay:7200,userHour:1800,userDay:7200,orgMonthMicros:6900000});
// Uniquely identify only a known funded parked job. No caller-supplied
// job key and no raw job identity in the preview; all other jobs terminal.
function parkedEntries(s){
 if(!object(s?.jobs))return [];
 return Object.entries(s.jobs).filter(([,j])=>j?.state==='parked').sort(([a],[b])=>a<b?-1:a>b?1:0);
}
function uniqueParked(s){const entries=parkedEntries(s);return entries.length===1?entries[0]:null;}
function rebindMetadata(config){
 return {config:structuredClone(config),policyHighWater:config.epoch,policySeal:policyDigest(config),policyFault:false};
}
// E32 only: every retry-eligible record in an open parked job must have
// its exact later complete child. A terminal job cannot be redispatched;
// historical known cancellations/429s are preserved, not reinterpreted.
function settledParkForRebind(j,sourceEpoch){
 const slots=j.parallel.slots;
 if(![32,34,36].includes(sourceEpoch)||!reactiveJob(j))return slots.every(x=>x?.state==='complete');
 return slots.every((x,i)=>x?.state==='complete'||safeRejected(x)&&slots.slice(i+1).some(y=>y?.state==='complete'&&y.index===x.index&&y.previous===x.nonce));
}
function parkedRebindIdle(s,previous,origin,authorization,requiredDigest,t,disabled=null){
 if(!configOK(previous)||!previous.enabled||![20,22,24,26,28,30,32,34,36].includes(previous.epoch)||!configOK(origin)||!origin.enabled||origin.epoch!==16||!hex.test(requiredDigest||'')||!validBenchmarkAuthorization(authorization)||s?.version!==11||!configOK(s.config)||!object(s.jobs)||
  !sameFields(s,Object.keys(initialLong(s.config,11)))||!sameFields(s.config,['epoch','binding','enabled','policy'])||!sameFields(s.config.policy,policyFields)||!sameFields(previous.policy,policyFields)||!sameFields(origin.policy,policyFields)||s.active!==null||s.hold!==false||s.policyFault!==false||s.blockUntil>t||s.policyHighWater!==s.config.epoch||s.policySeal!==policyDigest(s.config)||
  !policyFields.every(k=>s.config.policy[k]===previous.policy[k]&&origin.policy[k]===previous.policy[k]&&previous.policy[k]===SAME_SCHEMA_POLICY[k])||previous.binding===origin.binding)return null;
 const current=disabled||previous;
 if(!configOK(current)||s.config.epoch!==current.epoch||s.config.enabled!==current.enabled||s.config.binding!==current.binding||s.policySeal!==policyDigest(current))return null;
 const parked=parkedEntries(s);
 if(parked.length>([28,30,32,34,36].includes(previous.epoch)?120:1)||!Object.values(s.jobs).some(j=>j?.state==='processed')||!Object.values(s.jobs).every(j=>j&&j.epoch<=previous.epoch&&(['processed','cancelled','429'].includes(j.state)||[22,24,26,28,30,32,34,36].includes(previous.epoch)&&j.state==='parked')))return null;
 // Old E30 contains no reactive attempt metadata. Never reinterpret legacy rows as new nonce/retry records.
 if(previous.epoch===30&&Object.values(s.jobs).some(j=>!object(j)||j.scheduler===REACTIVE||Object.hasOwn(j,'planVersion')&&j.planVersion!==PCM130_PLAN||Array.isArray(j.parallel?.slots)&&j.parallel.slots.some(x=>!object(x)||['nonce','dispatchAt','previous','retryEligible','deferred'].some(k=>Object.hasOwn(x,k)))))return null;
  if([32,34,36].includes(previous.epoch)&&Object.values(s.jobs).some(j=>!object(j)||!reactiveJob(j)&&Array.isArray(j.parallel?.slots)&&j.parallel.slots.some(x=>!object(x)||['nonce','dispatchAt','previous','retryEligible','deferred'].some(k=>Object.hasOwn(x,k)))))return null;
 for(const [id,j] of parked){
  if(![22,24,26,28,30,32,34,36].includes(previous.epoch)||!hex.test(id)||j.id!==id||j.epoch!==previous.epoch||j.configDigest!==policyDigest(previous)||previous.epoch===28&&Object.hasOwn(j,'planVersion')||!j.funded||j.inFlight!==null||j.cancel!==false||!object(j.parallel)||j.parallel.closing!==null||!Array.isArray(j.parallel.slots)||!settledParkForRebind(j,previous.epoch)||parallelPending(j).length!==0||s.active!==null)return null;
 }
 // Disabled E29/E31 is quarantine only: validate the entire original E28/E30
 // structure, all parked jobs, and every history field by a pure projection.
 // No change to the live valid()/authoritative() or scheduler.
 if(disabled&&(disabled.epoch!==previous.epoch+1||disabled.enabled!==false||disabled.binding===previous.binding))return null;
 const incumbentProjection=disabled&&(parked.length||[28,30,32,34,36].includes(previous.epoch))?{...s,...rebindMetadata(previous)}:s;
 if(!valid(incumbentProjection,t)||!knownRetiredBenchmark(s.benchmark,origin,authorization)||s.benchmark.state!=='processed'||s.benchmark.slots.length!==30||benchCompleted(s.benchmark).length!==30||ledgerStateDigest(s.benchmark)!==requiredDigest)return null;
 return {previousConfig:structuredClone(s.config),previousPolicyHighWater:s.policyHighWater,previousPolicySeal:s.policySeal,previousStateDigest:ledgerStateDigest(s),previousHistoryDigest:ledgerHistoryDigest(s),benchmarkReceiptDigest:requiredDigest,benchmarkTerminal:{state:'processed',attempted:30,completed:30}};
}
// The public owner preview returns digests/metadata only. The operator
// derives the exact unique parked key privately from a fresh fixed GET,
// checks the full pure proof and writes ONLY its two nested fence fields
// in the same activation CAS as top-level metadata. Never replace jobs.
// E28 -> E30, E30 -> E32, E32 -> E34, E34 -> E36, E36 -> E38: all safely settled funded parks; legacy and resolved reactive history retained. One bounded
// opaque ordered digest, no raw job identifiers or member data in previews.
// Only the operator's exact nested epoch/seal field masks may be committed.
function aggregateParkedPreservationProof(s,previous,expected,disabled,second,safe,t){
 const found=parkedEntries(s);if(!found.length)return undefined;
 if(![28,30,32,34,36].includes(previous.epoch)||expected.epoch!==previous.epoch+2||found.length>120)return null;
 const source=second?{...s,...rebindMetadata(previous)}:s;
 const quarantine=second?s:{...s,...rebindMetadata(disabled)};
 const am=rebindMetadata(expected),targetJobs={},rows=[];
 const immutable=j=>ledgerStateDigest(Object.fromEntries(Object.entries(j).filter(([k])=>!['epoch','configDigest'].includes(k))));
 for(const [id,j] of found){
  if(!hex.test(id)||j.id!==id||j.epoch!==previous.epoch||j.configDigest!==policyDigest(previous)||previous.epoch===28&&Object.hasOwn(j,'planVersion')||previous.epoch===30&&(j.scheduler===REACTIVE||Object.hasOwn(j,'planVersion')&&j.planVersion!==PCM130_PLAN))return null;
  const target={...j,epoch:expected.epoch,configDigest:am.policySeal},sourceJobDigest=ledgerStateDigest(j),targetJobDigest=ledgerStateDigest(target),immutableJobDigest=immutable(j);
  if(sourceJobDigest===targetJobDigest||immutableJobDigest!==immutable(target))return null;
  targetJobs[id]=target;rows.push({jobCommitment:sha('kotoba-parked-job-id:'+id),sourceJobDigest,targetJobDigest,immutableJobDigest});
 }
 const active={...quarantine,...am,jobs:{...s.jobs,...targetJobs}},restored={...active,jobs:{...active.jobs,...Object.fromEntries(found)}};
 const sourceHistoryDigest=ledgerHistoryDigest(source),preservedHistoryDigest=ledgerHistoryDigest(restored),targetHistoryDigest=ledgerHistoryDigest(active);
 if(structuralCapacity(active)?.ok!==true||!valid(active,t)||sourceHistoryDigest!==safe.previousHistoryDigest||ledgerHistoryDigest(quarantine)!==sourceHistoryDigest||preservedHistoryDigest!==sourceHistoryDigest||targetHistoryDigest===sourceHistoryDigest||ledgerStateDigest(restored.jobs)!==ledgerStateDigest(source.jobs))return null;
 return {count:found.length,sourceEpoch:previous.epoch,targetEpoch:expected.epoch,sourceConfigDigest:policyDigest(previous),targetConfigDigest:am.policySeal,parkedJobsDigest:ledgerStateDigest(rows),sourceHistoryDigest,preservedHistoryDigest,targetHistoryDigest,sourceStateDigest:ledgerStateDigest(source),disabledStateDigest:ledgerStateDigest(quarantine),activeStateDigest:ledgerStateDigest(active)};
}
function parkedPreservationProof(s,previous,expected,disabled,second,safe,t){
 const parked=uniqueParked(s);if(!parked)return undefined;
 const [id,job]=parked;
 if(![22,24,26].includes(previous.epoch)||expected.epoch!==previous.epoch+2)return null;
 const sourceState=second?{...s,...rebindMetadata(previous)}:s;
 const disabledState=second?s:{...s,...rebindMetadata(disabled)};
 const targetMeta=rebindMetadata(expected);
 const targetJob={...job,epoch:expected.epoch,configDigest:targetMeta.policySeal};
 const activeState={...disabledState,...targetMeta,jobs:{...s.jobs,[id]:targetJob}};
 const restored={...activeState,jobs:{...activeState.jobs,[id]:{...targetJob,epoch:job.epoch,configDigest:job.configDigest}}};
 const immutable=j=>ledgerStateDigest(Object.fromEntries(Object.entries(j).filter(([k])=>!['epoch','configDigest'].includes(k))));
 const sourceHistoryDigest=ledgerHistoryDigest(sourceState),preservedHistoryDigest=ledgerHistoryDigest(restored),targetHistoryDigest=ledgerHistoryDigest(activeState);
 if(!valid(activeState,t)||immutable(job)!==immutable(targetJob)||sourceHistoryDigest!==safe.previousHistoryDigest||ledgerHistoryDigest(disabledState)!==sourceHistoryDigest||preservedHistoryDigest!==sourceHistoryDigest||targetHistoryDigest===sourceHistoryDigest||ledgerStateDigest(restored.jobs)!==ledgerStateDigest(sourceState.jobs))return null;
 return {jobCommitment:sha('kotoba-parked-job-id:'+id),sourceEpoch:job.epoch,targetEpoch:targetJob.epoch,sourceConfigDigest:job.configDigest,targetConfigDigest:targetJob.configDigest,
  sourceJobDigest:ledgerStateDigest(job),targetJobDigest:ledgerStateDigest(targetJob),immutableJobDigest:immutable(job),sourceHistoryDigest,preservedHistoryDigest,targetHistoryDigest,
  sourceStateDigest:ledgerStateDigest(sourceState),disabledStateDigest:ledgerStateDigest(disabledState),activeStateDigest:ledgerStateDigest(activeState)};
}
function parkedRebindPreview(s,expected,previous,origin,authorization,requiredDigest,t,second){
 if(!configOK(expected)||!expected.enabled||![22,24,26,28,30,32,34,36,38].includes(expected.epoch)||!configOK(previous)||previous.epoch!==expected.epoch-2||!configOK(origin)||!sameFields(expected.policy,policyFields)||!policyFields.every(k=>expected.policy[k]===previous.policy[k])||expected.binding===previous.binding||expected.binding===origin.binding)return null;
 const disabled={...structuredClone(expected),epoch:expected.epoch-1,enabled:false};
 const safe=parkedRebindIdle(s,previous,origin,authorization,requiredDigest,t,second?disabled:null);if(!safe)return null;
 const parkedPreservation=[30,32,34,36,38].includes(expected.epoch)?aggregateParkedPreservationProof(s,previous,expected,disabled,second,safe,t):parkedPreservationProof(s,previous,expected,disabled,second,safe,t);if(parkedPreservation===null)return null;
 const activationFieldsOnly=rebindMetadata(expected),extra=parkedPreservation?{parkedPreservation}:{};
 // A parked target is already validated by valid(activeState,t) in the pure proof above.
 // A terminal-only E28 target needs the same exact prospective structural/runtime bound.
 if([28,30,32,34,36,38].includes(expected.epoch)&&!parkedPreservation){const targetState={...s,...activationFieldsOnly};if(structuralCapacity(targetState)?.ok!==true||!valid(targetState,t))return null;}
 return second?{...safe,activationFieldsOnly,...extra}:{...safe,migrationFieldsOnly:rebindMetadata(disabled),activationFieldsOnly,...extra};
}


export function parkedRebindMigrationPreview(s,expected,previous,origin,authorization,requiredDigest,t){return parkedRebindPreview(s,expected,previous,origin,authorization,requiredDigest,t,false)}
export function parkedRebindActivationPreview(s,expected,previous,origin,authorization,requiredDigest,t){return parkedRebindPreview(s,expected,previous,origin,authorization,requiredDigest,t,true)}
// Exact GET-only operator predicate. No raw jobs/keys/UIDs/requests emitted.
export function parkedRebindPreflight(s,t,sourceEpoch=20){
 const pin=sourceEpoch===20?REBIND_V260:sourceEpoch===22?REBIND_V261:sourceEpoch===24?REBIND_V263:sourceEpoch===26?REBIND_V264:sourceEpoch===28?REBIND_V265:sourceEpoch===30?REBIND_V266:sourceEpoch===32?REBIND_V267:sourceEpoch===34?REBIND_V268:sourceEpoch===36?REBIND_V269:null;if(!pin)return null;
 const previous={epoch:sourceEpoch,enabled:true,binding:pin.previousBinding,policy:SAME_SCHEMA_POLICY},origin={epoch:16,enabled:true,binding:pin.benchmarkBinding,policy:SAME_SCHEMA_POLICY};
 if(policyDigest(previous)!==pin.previousSeal)return null;
 const safe=parkedRebindIdle(s,previous,origin,s?.benchmark?.authorization,pin.benchmarkDigest,t);if(!safe)return null;
 const openJobs=parkedEntries(s).length,parked=openJobs>0;
 return {status:'V11_E'+sourceEpoch+'_REBIND_PREFLIGHT_READY',version:11,epoch:sourceEpoch,enabled:true,active:false,openJobs,pendingSlots:0,hold:false,policyFault:false,orgBlocked:false,clock:s.clock,keyCooldownsActive:Object.values(s.keys).filter(x=>x>t).length,knownTerminalHistory:!parked,...(parked?{parkedJobs:openJobs,knownParkedPreservation:true}:{}),...safe};
}
