import { keyId } from './groq-core.mjs';
import {makeLongHandler,makeFixedBenchmarkHandler,configBinding,LOCAL_LEDGER_ID,REBIND_V260,REBIND_V261,REBIND_V263,REBIND_V264,REBIND_V265,REBIND_V266,REBIND_V267,REBIND_V268,REBIND_V269,policyDigest} from './groq-long.mjs';
import {FIXTURE_MANIFEST,validBenchmarkAuthorization} from './groq-benchmark-fixed.mjs';
import {wifConfig} from './groq-wif.mjs';
import {markBootstrap} from './groq-bootstrap-diagnostic.mjs';
// Pure factory accepts server-only dependencies for tests. Do not log config values.
export function baseSettings(env){
 const wif=wifConfig(env);
 markBootstrap('CFG_OWNER_DB');
 if(env.KM_ORIGIN!=='https://kotoba-mori.vercel.app'||!(/^[a-z][a-z0-9-]{4,29}$/.test(env.KM_FIREBASE_PROJECT||''))||
 typeof env.KM_OWNER_UID!=='string'||!env.KM_OWNER_UID||env.KM_OWNER_UID.length>128||/[\u0000-\u001f\u007f]/u.test(env.KM_OWNER_UID)||
 !((env.KM_FIRESTORE_DB_ID==='(default)'&&env.KM_FIRESTORE_DEFAULT_LEDGER_ONLY==='YES')||/^[a-z][a-z0-9-]{3,62}$/.test(env.KM_FIRESTORE_DB_ID||'')))throw Error('disabled');
 return {ownerUid:env.KM_OWNER_UID,origin:env.KM_ORIGIN,projectId:env.KM_FIREBASE_PROJECT,databaseId:env.KM_FIRESTORE_DB_ID,wif};
}
export function settings(env){
 const base=baseSettings(env),mode=env.KM_GROQ_PILOT,waves=mode==='signed-in-queue-all-parallel-retired-parked';
 if(!['owner-only','signed-in-password','signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel','signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired','signed-in-queue-all-parallel-retired-parked'].includes(mode)||['signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel','signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired','signed-in-queue-all-parallel-retired-parked'].includes(mode)&&env.KM_GROQ_LONG_QUEUE_CONFIRMED!=='YES'||mode!=='owner-only'&&(env.KM_GROQ_CUSTOMERS_CONFIRMED!=='YES'||env.KM_GROQ_ANTI_ABUSE_CONFIRMED!=='YES')||env.GROQ_PROVIDER_CAP_CONFIRMED!=='YES'||env.GROQ_DATA_TERMS_CONFIRMED!=='YES'||
 env.GROQ_VERIFIED_SAME_ORG_PROJECT!=='YES'||!env.GROQ_API_KEY_1)throw Error('disabled');
 if([env.GROQ_API_KEY,env.GROQ_API_KEY_SLOT_2,env.GROQ_API_KEY_SLOT_3,env.GROQ_API_KEY_SLOT_4].some(Boolean))throw Error('legacy-key-scheme');
 const slots=[env.GROQ_API_KEY_1,env.GROQ_API_KEY_2,env.GROQ_API_KEY_3,env.GROQ_API_KEY_4];
 const secretList=slots.filter(Boolean);if(slots.slice(0,secretList.length).some(v=>!v))throw Error('key-slot-gap');
 if(secretList.some(v=>typeof v!=='string'||v.length<16||v.length>256)||new Set(secretList).size!==secretList.length)throw Error('invalid-key-config');
 const keys=secretList.map(secret=>({id:keyId(secret)}));
 const number=k=>/^\d{1,10}$/.test(env[k]||'')?Number(env[k]):NaN;
 const policy={orgRpm:number('KM_ORG_RPM'),orgRpd:number('KM_ORG_RPD'),orgHour:number('KM_ORG_HOUR_SEC'),orgDay:number('KM_ORG_DAY_SEC'),userHour:number('KM_USER_HOUR_SEC'),userDay:number('KM_USER_DAY_SEC'),orgMonthMicros:number('KM_31D_USD_MICROS')};
 const epoch=number('KM_POLICY_EPOCH'),rebindPin=waves&&env.KM_GROQ_SAME_SCHEMA_REBIND==='YES'?(epoch===22?REBIND_V260:epoch===24?REBIND_V261:epoch===26?REBIND_V263:epoch===28?REBIND_V264:epoch===30?REBIND_V265:epoch===32?REBIND_V266:epoch===34?REBIND_V267:epoch===36?REBIND_V268:epoch===38?REBIND_V269:null):null,sameSchemaRebind=!!rebindPin;
 if(env.KM_GROQ_SAME_SCHEMA_REBIND==='YES'&&!sameSchemaRebind)throw Error('rebind-scope');
 const benchmark=mode==='signed-in-queue-all-parallel-bench',retired=mode==='signed-in-queue-all-parallel-retired';
 let authorization=null,retiredAuthorization=null;
 if(benchmark||retired||waves){
  const time=k=>/^\d{13}$/.test(env[k]||'')?Number(env[k]):NaN;
  authorization={id:env.KM_GROQ_BENCHMARK_AUTH_ID,notBefore:time('KM_GROQ_BENCHMARK_NOT_BEFORE_MS'),expires:time('KM_GROQ_BENCHMARK_EXPIRES_MS')};
  if(env.KM_GROQ_BENCHMARK_ONE_SHOT!==((retired||waves)?'NO':'YES')||env.KM_GROQ_BENCHMARK_FIXTURE_SHA!==FIXTURE_MANIFEST||epoch!==(waves?(sameSchemaRebind?epoch:20):retired?18:16)||!validBenchmarkAuthorization(authorization))throw Error('benchmark-disabled');
  if(retired||waves){retiredAuthorization=authorization;authorization=null;}
 }else if(['KM_GROQ_BENCHMARK_AUTH_ID','KM_GROQ_BENCHMARK_NOT_BEFORE_MS','KM_GROQ_BENCHMARK_EXPIRES_MS','KM_GROQ_BENCHMARK_FIXTURE_SHA','KM_GROQ_BENCHMARK_ONE_SHOT'].some(k=>env[k]))throw Error('benchmark-config-mismatch');
 const binding=bindingFor(base,keys,mode,base.wif.deploymentId,authorization);
 const previous=env.KM_GROQ_PREVIOUS_DEPLOYMENT_ID;
 let retiredBenchmarkOrigin=null;
 if(waves){
  // Same exactly approved org/user/cost scope; not the separate six-slot candidate.
  // Explicit reviewed existing 1–4 slot scope. The additional project
  // slot values are neither read nor used; preserve project secrets untouched.
  // Existing selected keys, binding inputs and organization caps unchanged.
  if(JSON.stringify(policy)!==JSON.stringify({orgRpm:10,orgRpd:100,orgHour:1800,orgDay:7200,userHour:1800,userDay:7200,orgMonthMicros:6900000})||
   env.KM_GROQ_KEY_SLOT_POLICY!=='FIXED_EXISTING_1_4')throw Error('wave-policy-mismatch');
  const origin=env.KM_GROQ_BENCHMARK_ORIGIN_DEPLOYMENT_ID;
  if(!/^dpl_[A-Za-z0-9]{8,64}$/.test(origin||'')||origin===previous||origin===base.wif.deploymentId||sameSchemaRebind&&(previous!==rebindPin.previousDeployment||origin!==rebindPin.benchmarkOriginDeployment))throw Error('wave-origin-required');
  retiredBenchmarkOrigin={epoch:16,enabled:true,binding:bindingFor(base,keys,'signed-in-queue-all-parallel-bench',origin,retiredAuthorization),policy};
 }else if(env.KM_GROQ_BENCHMARK_ORIGIN_DEPLOYMENT_ID)throw Error('not-wave-mode');
 const recoveryPrevious=mode==='signed-in-queue-dialog'&&env.KM_GROQ_ACTIVE_RECOVERY==='YES'&&env.KM_GROQ_MIGRATION==='YES'&&epoch===8&&/^dpl_[A-Za-z0-9]{8,64}$/.test(previous||'')&&previous!==base.wif.deploymentId?
  {epoch:6,enabled:true,binding:bindingFor(base,keys,'signed-in-queue',previous),policy}:null;
 if(env.KM_GROQ_ACTIVE_RECOVERY==='YES'&&!recoveryPrevious)throw Error('recovery-disabled');
 const previousRuntime=waves?(env.KM_GROQ_MIGRATION==='YES'&&/^dpl_[A-Za-z0-9]{8,64}$/.test(previous||'')&&previous!==base.wif.deploymentId?{epoch:sameSchemaRebind?epoch-2:18,enabled:true,binding:bindingFor(base,keys,sameSchemaRebind?mode:'signed-in-queue-all-parallel-retired',previous),policy}:null):['signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel','signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired'].includes(mode)&&env.KM_GROQ_MIGRATION==='YES'&&epoch===(retired?18:benchmark?16:mode==='signed-in-queue-all-parallel'?14:mode==='signed-in-queue-parallel'?12:10)&&/^dpl_[A-Za-z0-9]{8,64}$/.test(previous||'')&&previous!==base.wif.deploymentId?{epoch:epoch-2,enabled:true,binding:bindingFor(base,keys,retired?'signed-in-queue-all-parallel-bench':benchmark?'signed-in-queue-all-parallel':mode==='signed-in-queue-all-parallel'?'signed-in-queue-parallel':mode==='signed-in-queue-parallel'?'signed-in-queue-restart':'signed-in-queue-dialog',previous,retiredAuthorization),policy}:null;
 if(['signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel','signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired','signed-in-queue-all-parallel-retired-parked'].includes(mode)&&!previousRuntime)throw Error('restart-migration-disabled');
 if(sameSchemaRebind&&(!previousRuntime||previousRuntime.binding!==rebindPin.previousBinding||policyDigest(previousRuntime)!==rebindPin.previousSeal||retiredBenchmarkOrigin?.binding!==rebindPin.benchmarkBinding))throw Error('rebind-exact-previous-binding-required');
 return {...base,mode,sameSchemaRebind,requiredBenchmarkDigest:rebindPin?.benchmarkDigest||null,benchmarkAuthorization:authorization,retiredAuthorization,retiredBenchmarkOrigin,progressiveBudget:waves,keys,recoveryPrevious,previousRuntime,secrets:new Map(secretList.map((s,i)=>[keys[i].id,s])),
 ledgerId:LOCAL_LEDGER_ID, // fixed local scope across all keys/models/config changes; never reset
 config:{epoch,binding,enabled:true,policy}};
}
export function bindingFor(base,keys,admission,previousDeployment=base.wif.deploymentId,benchmarkAuthorization=null){
 const {wif}=base;
 return configBinding({authProject:base.projectId,database:base.databaseId,ownerUid:base.ownerUid,origin:base.origin,keys:keys.map(k=>k.id),wif:[wif.stsAudience,wif.sa,wif.issuer,wif.jwtAudience,wif.subject,wif.teamId,wif.projectId,previousDeployment],admission,benchmarkAuthorization});
}
export function durableStore(db,docRef,version=3){return {atomic:fn=>db.runTransaction(async tx=>{
 const snapshot=await tx.get(docRef);
 if(!snapshot.exists)throw Error('ledger-not-provisioned');
 const state=snapshot.data();
 if(state.version!==version)throw Error('ledger-version');
 const before=JSON.stringify(state),result=fn(state);if(JSON.stringify(state)!==before)tx.update(docRef,state);return result;
})};}
export function provider(secrets,network){
 return async ({keyId,model,language,body,signal})=>{
  const key=secrets.get(keyId);if(!key)throw Error('unavailable');
  const form=new FormData();form.append('file',new Blob([body],{type:'audio/wav'}),'pilot.wav');form.append('model',model);form.append('response_format','verbose_json');
  form.append('timestamp_granularities[]','word');form.append('timestamp_granularities[]','segment');form.append('temperature','0');if(language)form.append('language',language);
  const signals=[AbortSignal.timeout(90000)];if(signal)signals.push(signal);
  const res=await network('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+key},body:form,redirect:'error',signal:AbortSignal.any(signals)});
  if(!res.ok){
   let blockedSpend=false;
   if(res.status===400){
    const reader=res.body?.getReader(),parts=[];let size=0;
    if(reader)try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)throw Error('error-body-limit');parts.push(Buffer.from(value))}
      const err=JSON.parse(Buffer.concat(parts).toString('utf8'));blockedSpend=err?.error?.code==='blocked_api_access'||err?.code==='blocked_api_access';
     }catch{}finally{await reader.cancel().catch(()=>{})}
   }else await res.body?.cancel();
   return {status:res.status,retryAfter:res.headers.get('retry-after'),blockedSpend};
  }
  const reader=res.body.getReader();let total=0;const parts=[];
  try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>1_000_000)throw Error('response-limit');parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  return {status:res.status,body:JSON.parse(Buffer.concat(parts).toString('utf8'))};
 };
}
export function firebaseVerifier(settings,auth,ownerOnly=true){
 function eligible(claims){
  return claims&&typeof claims.uid==='string'&&claims.uid.length>=1&&claims.uid.length<=128&&!/[\u0000-\u001f\u007f]/u.test(claims.uid)&&claims.sub===claims.uid&&(!ownerOnly||claims.uid===settings.ownerUid)&&
  claims.aud===settings.projectId&&claims.iss==='https://securetoken.google.com/'+settings.projectId&&claims.firebase?.sign_in_provider==='password'&&
  !Object.hasOwn(claims.firebase,'tenant');
 }
 return async token=>{
  // Exact cryptographic Firebase password session, not email_verified; no
  // arbitrary Auth0/anonymous/provider tokens or cross-tenant users accepted.
  markBootstrap('FIREBASE_SIGNATURE');
  const signed=await auth.verifyIdToken(token,false);
  markBootstrap('FIREBASE_OWNER_MATCH');
  if(!eligible(signed))throw Error('not-eligible');
  markBootstrap('FIREBASE_REVOCATION');
  const claims=await auth.verifyIdToken(token,true);
  markBootstrap('FIREBASE_OWNER_RECHECK');
  if(!eligible(claims)||claims.uid!==signed.uid)throw Error('not-eligible');
  return {uid:claims.uid,anonymous:false};
 };
}
export function ownerVerifier(settings,auth){return firebaseVerifier(settings,auth,true)}
export function build(settings,auth,store,send){
 const benchmark=['signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired','signed-in-queue-all-parallel-retired-parked'].includes(settings.mode),mode=benchmark?'signed-in-queue-all-parallel':settings.mode;
 return makeLongHandler({...settings,mode,benchmarkVersion:benchmark?FIXTURE_MANIFEST:null,retiredBenchmark:['signed-in-queue-all-parallel-retired','signed-in-queue-all-parallel-retired-parked'].includes(settings.mode)?settings.retiredAuthorization:null,verify:firebaseVerifier(settings,auth,!['signed-in-password','signed-in-queue','signed-in-queue-dialog','signed-in-queue-restart','signed-in-queue-parallel','signed-in-queue-all-parallel'].includes(mode)),store,send});
}
// Wrap ONLY the existing official provider network call. No probe, second
// API call, secret logging, retry, substitute model, or alternate key.
export function observedBenchmarkProvider(secrets,network){
 return async ({observe,...options})=>{
  let begun=false;
  const send=provider(secrets,(url,request)=>{
   if(begun||url!=='https://api.groq.com/openai/v1/audio/transcriptions')throw Error('benchmark-network-contract');
   begun=true;observe.start();return network(url,request);
  });
  try{return await send(options)}finally{if(begun)observe.end()}
 };
}
export function buildBenchmark(settings,auth,store,network){
 if(settings.mode!=='signed-in-queue-all-parallel-bench'||!settings.benchmarkAuthorization)return null;
 return makeFixedBenchmarkHandler({...settings,authorization:settings.benchmarkAuthorization,verify:ownerVerifier(settings,auth),store,send:observedBenchmarkProvider(settings.secrets,network)});
}
