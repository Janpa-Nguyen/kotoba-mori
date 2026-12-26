import {initializeApp,deleteApp,registerVersion} from '@firebase/app';
import {initializeAuth,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence,setPersistence,createUserWithEmailAndPassword as sdkCreate,onAuthStateChanged,sendPasswordResetEmail,signInWithEmailAndPassword as sdkSignIn,signOut as sdkSignOut} from '@firebase/auth';
export {initializeApp,initializeAuth,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence,setPersistence,onAuthStateChanged,sendPasswordResetEmail};
registerVersion('firebase','13.5.1','app');
const NAME='kotoba-mori-auth', GENERATION='kotoba:firebase-local-generation:1', LOCK='kotoba-firebase-local-migration-v1';
// The only application-owned persistence is a nonidentity generation marker
// and temporary availability probe. Firebase alone reads/writes user state.
function localAvailable(){
 let key;try{key='kotoba:auth-storage-probe:'+crypto.randomUUID();localStorage.setItem(key,'1');localStorage.removeItem(key);return true}catch{return false}
}
function migrated(){try{return localStorage.getItem(GENERATION)==='1'}catch{return false}}
function markGeneration(){localStorage.setItem(GENERATION,'1')}
const canLock=()=>typeof navigator.locks?.request==='function';
const withLock=work=>canLock()?navigator.locks.request(LOCK,{mode:'exclusive',signal:AbortSignal.timeout(10000)},work):work();
// Version-pinned Auth 1.13.13 exposes its persistence enum separately from
// the private user/token records. Only this TYPE is inspected.
function localType(auth){return typeof auth._getPersistenceType==='function'&&auth._getPersistenceType()==='LOCAL'}
let active=null;
export function initializeKotobaPersistentAuth(config){
 if(active){
  if(active.apiKey!==config.apiKey||active.projectId!==config.projectId)return Promise.reject(new Error('auth-config-changed'));
  return active.ready;
 }
 const record={apiKey:config.apiKey,projectId:config.projectId,ready:null};active=record;
 const persist=localAvailable(),lockable=persist&&canLock();
 const boot=async()=>{
  // Only one migration of an incumbent tab-only session is allowed per
  // origin. Once local auth has been established, old SESSION data cannot
  // reappear after logout. A browser lacking Web Locks starts fresh LOCAL
  // instead of racing old tabs. Storage-disabled browsers retain SDK fallback.
  const mayMigrate=lockable&&!migrated();
  const localDeps={persistence:[browserLocalPersistence,inMemoryPersistence]};
  const deps=persist?(mayMigrate?{persistence:[browserLocalPersistence,browserSessionPersistence,inMemoryPersistence]}:localDeps):{persistence:[browserSessionPersistence,inMemoryPersistence]};
  let app=initializeApp(config,NAME),auth=initializeAuth(app,deps);await auth.authStateReady();
  if(persist&&auth.currentUser&&!auth.currentUser.isAnonymous){
   if(localType(auth)){markGeneration()}
   else if(mayMigrate){
    // Guard before migration: no concurrent legacy tab can migrate after a
    // later explicit logout. Public SDK operations move/restore the session.
    markGeneration();await setPersistence(auth,browserLocalPersistence);
    // Pinned SDK setPersistence changes storage but not its listener; create
    // a fresh instance at the same app name using LOCAL only, before exposing
    // it, so account changes and logout propagate normally.
    await deleteApp(app);app=initializeApp(config,NAME);auth=initializeAuth(app,localDeps);
    await auth.authStateReady();
   }
  }
  return auth;
 };
 record.ready=(lockable?withLock(boot):boot()).catch(error=>{if(active===record)active=null;throw error});
 return record.ready;
}
function writeAuth(auth,work,{logout=false}={}){
 const shared=localAvailable()&&localType(auth);
 const action=async()=>{
  // Record generation before a normal local sign-in/logout. Marker never
  // grants access and survives SDK sign-out, fencing old cached tab sessions.
  if(shared){if(logout){try{markGeneration()}catch{}}else markGeneration()}
  return work();
 };
 return shared?withLock(action):action();
}
export function signInWithEmailAndPassword(auth,email,password){return writeAuth(auth,()=>sdkSignIn(auth,email,password))}
export function createUserWithEmailAndPassword(auth,email,password){return writeAuth(auth,()=>sdkCreate(auth,email,password))}
export function signOut(auth){return writeAuth(auth,()=>sdkSignOut(auth),{logout:true})}