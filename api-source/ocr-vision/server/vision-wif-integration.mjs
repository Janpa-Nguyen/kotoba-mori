// OCR-only server integration. Exact, unchanged deployed WIF helper
// and diagnostic module with incumbent app identity; separate provider scope and fixed doc.
// No ASR route, credential keys, or ledger functions are imported.
import {createHash} from 'node:crypto';
import {wifConfig,clients} from './groq-wif.mjs';
import {publicIdentity,settings,LEDGER_ID,validState} from './vision-core.mjs';
import {CUSTOMER_MODE,CUSTOMER_DISCLOSURE,SELF_MODE,SELF_DISCLOSURE,SELF_SCOPE,isCustomerMode,REGION_SOURCE,validGrants} from './vision-customer.mjs';
export const LEDGER_COLLECTION='km_private_cloud_ocr_ledger';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function scope(env){
 const cfg=publicIdentity(env),db=env.KM_FIRESTORE_DB_ID;
 // User wants free: reuse ONLY the incumbent, explicitly verified default
 // application ledger database and existing WIF identity. A separate fixed
 // OCR collection/doc must already be provisioned and specifically approved.
 if(db!=='(default)'||env.KM_FIRESTORE_DEFAULT_LEDGER_ONLY!=='YES'||env.KM_OCR_VISION_LEDGER_SCOPE!=='EXISTING_DEFAULT_LEDGER_ONLY_CONFIRMED'||
    cfg.projectId!==env.KM_FIREBASE_PROJECT||cfg.ownerUid!==env.KM_OWNER_UID||cfg.origin!==env.KM_ORIGIN)throw Error('ocr-scope');
 // Exact incumbent validator; production deployment/source claims and
 // ambient credential/emulator fallback rejection remain unchanged.
 const wif=wifConfig(env);
 const binding=digest([isCustomerMode(cfg.mode)?'ocr-wif-customer-v2':'ocr-wif-v1',cfg.binding,wif.project,wif.projectNumber,wif.sa,wif.stsAudience,wif.issuer,wif.jwtAudience,wif.subject,wif.teamId,wif.projectId,wif.deploymentId,db,LEDGER_COLLECTION,LEDGER_ID,cfg.policy]);
 return Object.freeze({...cfg,wif,databaseId:db,binding});
}
export function deploymentSettings(env){
 const c=scope(env);if(c.mode!==CUSTOMER_MODE||c.disclosure!==CUSTOMER_DISCLOSURE)throw Error('ocr-approved-cohort-required');const s=settings(env);
 return Object.freeze({...c,key:s.key});
}
// OFFLINE DATA ONLY. No write/activation handler; provision explicitly with
// an operator after approved cost/privacy review, and activate exact binding.
// For a new deployment preserve existing attempts and lastNow, never reset.
export function disabledDocument(nonSecretEnv){
 const c=scope(nonSecretEnv);if(isCustomerMode(c.mode))throw Error('customer-migration-required');
 return {collection:LEDGER_COLLECTION,id:LEDGER_ID,project:c.projectId,database:c.databaseId,document:{version:1,enabled:false,binding:c.binding,policy:c.policy,lastNow:0,attempts:[]}};
}
// Equivalent to the exact deployed owner-only Firebase eligibility gate:
// both cryptographic signature and revocation, same exact password account,
// issuer/audience, no cross-tenant, no anonymous or arbitrary auth-provider.
function passwordVerifier(cfg,auth,allowCustomer){
 const eligible=c=>c&&typeof c.uid==='string'&&c.uid.length>=1&&c.uid.length<=128&&!/[\u0000-\u001f\u007f]/u.test(c.uid)&&c.sub===c.uid&&(allowCustomer||c.uid===cfg.ownerUid)&&
  c.aud===cfg.projectId&&c.iss==='https://securetoken.google.com/'+cfg.projectId&&c.firebase?.sign_in_provider==='password'&&!Object.hasOwn(c.firebase,'tenant');
 return async token=>{
  const signed=await auth.verifyIdToken(token,false);if(!eligible(signed))throw Error('not-eligible');
  const checked=await auth.verifyIdToken(token,true);if(!eligible(checked)||checked.uid!==signed.uid)throw Error('not-eligible');
  return {uid:checked.uid,anonymous:false};
 };
}
export function ownerVerifier(cfg,auth){return passwordVerifier(cfg,auth,false)}
export function accountVerifier(cfg,auth){return passwordVerifier(cfg,auth,isCustomerMode(cfg.mode))}
// Operator-only pure preview: never called by public request or write path.
// Caller must obtain exact scoped incumbent/target configs from original
// owner protected preflight, and enforce source updateTime via operator CAS.
export function customerMigrationPreview(old,incumbentCfg,targetCfg,grants,now){
 const sameScope=incumbentCfg?.wif&&targetCfg?.wif&&Object.keys(incumbentCfg.wif).sort().join(',')===Object.keys(targetCfg.wif).sort().join(',')&&Object.keys(incumbentCfg.wif).every(k=>k==='deploymentId'||incumbentCfg.wif[k]===targetCfg.wif[k]);
 if(!sameScope||incumbentCfg.mode===CUSTOMER_MODE||targetCfg.mode!==CUSTOMER_MODE||targetCfg.disclosure!==CUSTOMER_DISCLOSURE||targetCfg.regionSource!==REGION_SOURCE||incumbentCfg.wif.deploymentId===targetCfg.wif.deploymentId||incumbentCfg.binding===targetCfg.binding||incumbentCfg.origin!==targetCfg.origin||incumbentCfg.model!==targetCfg.model||incumbentCfg.ownerUid!==targetCfg.ownerUid||incumbentCfg.projectId!==targetCfg.projectId||incumbentCfg.databaseId!==targetCfg.databaseId||JSON.stringify(incumbentCfg.policy)!==JSON.stringify(targetCfg.policy)||!validState(old,incumbentCfg)||!Number.isSafeInteger(now)||now<old.lastNow||!validGrants(grants)||grants.some(g=>g.approvedAt>now||g.expiresAt<=now))throw Error('customer-migration-ineligible');
 const document={version:2,enabled:false,binding:targetCfg.binding,policy:{...old.policy},lastNow:old.lastNow,attempts:structuredClone(old.attempts),grants:structuredClone(grants)};
 if(!validState(document,targetCfg,{enabled:false}))throw Error('customer-migration-ineligible');
 const historyDigest=digest([old.lastNow,old.attempts]);
 if(digest([document.lastNow,document.attempts])!==historyDigest)throw Error('customer-migration-ineligible');
 return {collection:LEDGER_COLLECTION,id:LEDGER_ID,project:targetCfg.projectId,database:targetCfg.databaseId,document,proof:{sourceVersion:1,targetVersion:2,sourceDigest:digest(old),targetDigest:digest(document),historyDigest,grantsDigest:digest(grants),sourceBinding:incumbentCfg.binding,targetBinding:targetCfg.binding,attempts:old.attempts.length,grants:grants.length,lastNow:old.lastNow,sourceDeployment:incumbentCfg.wif.deploymentId,targetDeployment:targetCfg.wif.deploymentId}};
}
// Pure future same-schema policy/deployment rebind preview; no write route.
// A separate actual original-owner proof and atomic operator CAS must
// preserve all existing grants, attempt debt, counters and clock.
export function selfDeclarationRebindPreview(old,incumbentCfg,targetCfg,now){
 const sameScope=incumbentCfg?.wif&&targetCfg?.wif&&Object.keys(incumbentCfg.wif).sort().join(',')===Object.keys(targetCfg.wif).sort().join(',')&&Object.keys(incumbentCfg.wif).every(k=>k==='deploymentId'||incumbentCfg.wif[k]===targetCfg.wif[k]);
 if(!sameScope||incumbentCfg.mode!==CUSTOMER_MODE||targetCfg.mode!==SELF_MODE||targetCfg.disclosure!==SELF_DISCLOSURE||targetCfg.adultClientPolicy!==SELF_SCOPE||targetCfg.regionSource!==REGION_SOURCE||
 incumbentCfg.wif.deploymentId!=='__PRIVATE_RELEASE_DEPLOYMENT_REQUIRED__'||incumbentCfg.binding!=='__PRIVATE_RELEASE_BINDING_REQUIRED__'||
 incumbentCfg.wif.deploymentId===targetCfg.wif.deploymentId||incumbentCfg.binding===targetCfg.binding||incumbentCfg.origin!==targetCfg.origin||incumbentCfg.model!==targetCfg.model||incumbentCfg.ownerUid!==targetCfg.ownerUid||incumbentCfg.projectId!==targetCfg.projectId||incumbentCfg.databaseId!==targetCfg.databaseId||JSON.stringify(incumbentCfg.policy)!==JSON.stringify(targetCfg.policy)||!validState(old,incumbentCfg)||!Number.isSafeInteger(now)||now-old.lastNow<120000)throw Error('self-rebind-ineligible');
 const document={...structuredClone(old),enabled:false,binding:targetCfg.binding};
 if(!validState(document,targetCfg,{enabled:false})||digest([document.lastNow,document.attempts,document.grants])!==digest([old.lastNow,old.attempts,old.grants]))throw Error('self-rebind-ineligible');
 return {collection:LEDGER_COLLECTION,id:LEDGER_ID,project:targetCfg.projectId,database:targetCfg.databaseId,document,proof:{sourceVersion:2,targetVersion:2,sourceDigest:digest(old),targetDigest:digest(document),historyDigest:digest([old.lastNow,old.attempts]),grantsDigest:digest(old.grants),sourceBinding:incumbentCfg.binding,targetBinding:targetCfg.binding,attempts:old.attempts.length,grants:old.grants.length,lastNow:old.lastNow,sourceDeployment:incumbentCfg.wif.deploymentId,targetDeployment:targetCfg.wif.deploymentId}};
}
// Pure same-mode V2 -> V2 deployment rebind only. The source is exact V265;
// user eligibility/disclosure, provider limits, attempts/grants/clock stay
// identical. No authority or write operation is provided by this function.
export function selfDeclarationSameModeRebindPreview(old,incumbentCfg,targetCfg,now){
 const sameScope=incumbentCfg?.wif&&targetCfg?.wif&&Object.keys(incumbentCfg.wif).sort().join(',')===Object.keys(targetCfg.wif).sort().join(',')&&Object.keys(incumbentCfg.wif).every(k=>k==='deploymentId'||incumbentCfg.wif[k]===targetCfg.wif[k]);
 if(!sameScope||incumbentCfg.mode!==SELF_MODE||targetCfg.mode!==SELF_MODE||incumbentCfg.disclosure!==SELF_DISCLOSURE||targetCfg.disclosure!==SELF_DISCLOSURE||incumbentCfg.adultClientPolicy!==SELF_SCOPE||targetCfg.adultClientPolicy!==SELF_SCOPE||
 incumbentCfg.regionSource!==REGION_SOURCE||targetCfg.regionSource!==REGION_SOURCE||
 incumbentCfg.wif.deploymentId!=='__PRIVATE_RELEASE_DEPLOYMENT_REQUIRED__'||incumbentCfg.binding!=='__PRIVATE_RELEASE_BINDING_REQUIRED__'||
 incumbentCfg.wif.deploymentId===targetCfg.wif.deploymentId||incumbentCfg.binding===targetCfg.binding||incumbentCfg.origin!==targetCfg.origin||incumbentCfg.model!==targetCfg.model||incumbentCfg.ownerUid!==targetCfg.ownerUid||incumbentCfg.projectId!==targetCfg.projectId||incumbentCfg.databaseId!==targetCfg.databaseId||JSON.stringify(incumbentCfg.policy)!==JSON.stringify(targetCfg.policy)||!validState(old,incumbentCfg)||!Number.isSafeInteger(now)||now-old.lastNow<120000)throw Error('self-same-mode-rebind-ineligible');
 const document={...structuredClone(old),enabled:false,binding:targetCfg.binding};
 if(!validState(document,targetCfg,{enabled:false})||digest([document.lastNow,document.attempts,document.grants])!==digest([old.lastNow,old.attempts,old.grants]))throw Error('self-same-mode-rebind-ineligible');
 return {collection:LEDGER_COLLECTION,id:LEDGER_ID,project:targetCfg.projectId,database:targetCfg.databaseId,document,proof:{sourceVersion:2,targetVersion:2,sourceDigest:digest(old),targetDigest:digest(document),historyDigest:digest([old.lastNow,old.attempts]),grantsDigest:digest(old.grants),sourceBinding:incumbentCfg.binding,targetBinding:targetCfg.binding,attempts:old.attempts.length,grants:old.grants.length,lastNow:old.lastNow,sourceDeployment:incumbentCfg.wif.deploymentId,targetDeployment:targetCfg.wif.deploymentId}};
}
// V267 owner-approved cohort rebind from exact V266 SELF mode. Existing grants
// are genuine previously provisioned records; no new customer rights or grant writes; same approved cohort.
// Preserve expired rows too. Runtime independently checks current grant expiry.
export function approvedCohortRebindPreview(old,incumbentCfg,targetCfg,now){
 const sameScope=incumbentCfg?.wif&&targetCfg?.wif&&Object.keys(incumbentCfg.wif).sort().join(',')===Object.keys(targetCfg.wif).sort().join(',')&&Object.keys(incumbentCfg.wif).every(k=>k==='deploymentId'||incumbentCfg.wif[k]===targetCfg.wif[k]);
 if(!sameScope||incumbentCfg.mode!==CUSTOMER_MODE||incumbentCfg.disclosure!==CUSTOMER_DISCLOSURE||Object.hasOwn(incumbentCfg,'adultClientPolicy')||targetCfg.mode!==CUSTOMER_MODE||targetCfg.disclosure!==CUSTOMER_DISCLOSURE||Object.hasOwn(targetCfg,'adultClientPolicy')||
  incumbentCfg.regionSource!==REGION_SOURCE||targetCfg.regionSource!==REGION_SOURCE||
  incumbentCfg.wif.deploymentId!=='__PRIVATE_RELEASE_DEPLOYMENT_REQUIRED__'||incumbentCfg.binding!=='__PRIVATE_RELEASE_BINDING_REQUIRED__'||
  incumbentCfg.wif.deploymentId===targetCfg.wif.deploymentId||incumbentCfg.binding===targetCfg.binding||incumbentCfg.origin!==targetCfg.origin||incumbentCfg.model!==targetCfg.model||incumbentCfg.ownerUid!==targetCfg.ownerUid||incumbentCfg.projectId!==targetCfg.projectId||incumbentCfg.databaseId!==targetCfg.databaseId||JSON.stringify(incumbentCfg.policy)!==JSON.stringify(targetCfg.policy)||!validState(old,incumbentCfg)||!Number.isSafeInteger(now)||now-old.lastNow<120000)throw Error('approved-cohort-rebind-ineligible');
 const document={...structuredClone(old),enabled:false,binding:targetCfg.binding};
 if(!validState(document,targetCfg,{enabled:false})||digest([document.lastNow,document.attempts,document.grants])!==digest([old.lastNow,old.attempts,old.grants]))throw Error('approved-cohort-rebind-ineligible');
 return {collection:LEDGER_COLLECTION,id:LEDGER_ID,project:targetCfg.projectId,database:targetCfg.databaseId,document,proof:{sourceVersion:2,targetVersion:2,sourceDigest:digest(old),targetDigest:digest(document),historyDigest:digest([old.lastNow,old.attempts]),grantsDigest:digest(old.grants),sourceBinding:incumbentCfg.binding,targetBinding:targetCfg.binding,attempts:old.attempts.length,grants:old.grants.length,lastNow:old.lastNow,sourceDeployment:incumbentCfg.wif.deploymentId,targetDeployment:targetCfg.wif.deploymentId}};
}
export function durableStore(cfg,db){
 if(db.databaseId!==cfg.databaseId)throw Error('database-mismatch');
 // Exactly fixed separate ledger: no dynamic collection/document and no
 // set/create/delete/list, no auto-population. Existing DB is ledger-only and separately approved; code never
 // provides an ASR path, dynamic doc or creation fallback.
 const doc=db.collection(LEDGER_COLLECTION).doc(LEDGER_ID);
 return {atomic:fn=>db.runTransaction(async tx=>{
  const snapshot=await tx.get(doc);if(!snapshot.exists)throw Error('ledger-not-provisioned');
  const s=snapshot.data(),before=JSON.stringify(s),result=fn(s);
  if(JSON.stringify(s)!==before)tx.update(doc,s);return result;
 })};
}
export async function makeService(cfg,loaders={}){
 const [{initializeApp,getApps},{getAuth},{Firestore},gAuth]=await Promise.all([
  loaders.app?loaders.app():import('firebase-admin/app'),loaders.auth?loaders.auth():import('firebase-admin/auth'),
  loaders.firestore?loaders.firestore():import('@google-cloud/firestore'),loaders.google?loaders.google():import('google-auth-library')]);
 const {auth,credential}=clients(cfg.wif,gAuth);
 // Dedicated Firebase Admin app name, same verified WIF identity, no reuse of
 // existing ASR app instance. Process env fixed per deployment; caller cache
 // keyed by immutable binding. Existing app only allowed if same project.
 const appName='kotoba-ocr-vision-'+cfg.binding.slice(0,16);let app=getApps().find(a=>a.name===appName);
 if(app&&app.options.projectId!==cfg.projectId)throw Error('firebase-project-mismatch');
 app||=initializeApp({credential,projectId:cfg.projectId},appName);
 const db=new Firestore({projectId:cfg.projectId,databaseId:cfg.databaseId,auth});
 if(db.databaseId!==cfg.databaseId)throw Error('database-mismatch');
 return {auth:getAuth(app),db};
}
