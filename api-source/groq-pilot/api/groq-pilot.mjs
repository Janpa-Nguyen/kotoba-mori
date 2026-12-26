// Production Web Standard Function. All auth/storage uses Vercel OIDC -> GCP WIF.
import {settings,durableStore,provider,build,buildBenchmark} from '../server/groq-server.mjs';
import {serve} from '../server/groq-web.mjs';
import {BOOTSTRAP_SCOPE,bootstrapSettings,buildBootstrap} from '../server/groq-bootstrap.mjs';
import {createVerifier,clients,withVerifiedOidc} from '../server/groq-wif.mjs';
import {traceBootstrap,markBootstrap} from '../server/groq-bootstrap-diagnostic.mjs';
import {ACTION as UNIQUE_DIAG_ACTION,makeUniqueOwnerDiagnostic} from '../server/groq-unique-owner-diagnostic.mjs';
let service;
async function ready(cfg){
 if(!service)service=(async()=>{
  const [{initializeApp,getApps},{getAuth},{Firestore},gAuth]=await Promise.all([import('firebase-admin/app'),import('firebase-admin/auth'),import('@google-cloud/firestore'),import('google-auth-library')]);
  const {auth,credential}=clients(cfg.wif,gAuth);
  const app=getApps().find(a=>a.name==='kotoba-groq-pilot')||initializeApp({credential,projectId:cfg.projectId},'kotoba-groq-pilot');
  const db=new Firestore({projectId:cfg.projectId,databaseId:cfg.databaseId,auth});
  if(db.databaseId!==cfg.databaseId)throw Error('database-mismatch');
  return {auth:getAuth(app),db};
 })().catch(()=>{service=null;return null});
 return service;
}
// Dependency seam only for hard-network-blocked native request tests.
// Production invokes this with exact process environment, real WIF and SDK.
export function makeDeploymentHandler({env=process.env,network=globalThis.fetch,serviceReady=ready,loadJose=()=>import('jose')}={}){
 let oidcVerifier;
 const uniqueDiagnostic=makeUniqueOwnerDiagnostic({env,network,serviceReady,loadJose});
 return {async fetch(request){if(request.headers.get('x-km-action')===UNIQUE_DIAG_ACTION)return env.KM_GROQ_SAME_SCHEMA_REBIND==='YES'||['22','24','26'].includes(env.KM_POLICY_EPOCH)?serve(request,null):uniqueDiagnostic(request);return traceBootstrap(request,async()=>{
 try{
  const action=request.headers.get('x-km-action'),bootstrap=action==='bootstrap',benchmark=typeof action==='string'&&action.startsWith('benchmark-');
  const cfg=bootstrap?bootstrapSettings(env):settings(env);
  markBootstrap('REQUEST_SHAPE');
  // Cheap rejection before OIDC discovery or Firebase lookup. Never obtain an
  // access token for an invalid unauthenticated cross-origin body.
  if(request.method!=='POST'||request.headers.get('origin')!==cfg.origin||request.headers.get('x-km-disclosure')!==(bootstrap?BOOTSTRAP_SCOPE:benchmark?'groq-fixed-public-benchmark-v1':action==='status'?'groq-pilot-status-v1':'groq-long-v3')||!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(request.headers.get('authorization')||''))return serve(request,null);
  if(benchmark&&(cfg.mode!=='signed-in-queue-all-parallel-bench'||!['benchmark-view','benchmark-reserve','benchmark-begin','benchmark-wave','benchmark-stop'].includes(action)))return serve(request,null);
  markBootstrap('SDK_CONSTRUCT');
  const jose=await loadJose();
  oidcVerifier ||= createVerifier(cfg.wif,{jose,network});
  return await withVerifiedOidc(request,cfg.wif,{verify:oidcVerifier},async()=>{
   markBootstrap('SDK_CONSTRUCT');
   const service=await serviceReady(cfg);if(!service)return serve(request,null);
   if(bootstrap){
    // Read-only dependency: no transaction or mutation method is supplied.
    return serve(request,buildBootstrap(cfg,service.auth,(collection,id)=>service.db.collection(collection).doc(id).get()));
   }
   const store=durableStore(service.db,service.db.collection('km_private_cloud_asr_ledger').doc(cfg.ledgerId),cfg.mode==='signed-in-queue-all-parallel-retired-parked'?11:['signed-in-queue-all-parallel-bench','signed-in-queue-all-parallel-retired'].includes(cfg.mode)?10:cfg.mode==='signed-in-queue-all-parallel'?9:cfg.mode==='signed-in-queue-parallel'?8:cfg.mode==='signed-in-queue-restart'?7:cfg.mode==='signed-in-queue-dialog'?6:cfg.mode==='signed-in-queue'?5:cfg.mode==='signed-in-password'?4:3);
   if(benchmark)return serve(request,buildBenchmark(cfg,service.auth,store,network));
   return serve(request,build(cfg,service.auth,store,provider(cfg.secrets,network)));
  });
 }catch{return serve(request,null)}
});}};
}
export default makeDeploymentHandler();
