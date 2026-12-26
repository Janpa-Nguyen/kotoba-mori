// Local transcript/commit checkpoint ONLY. No audio, secrets or bearer tokens.
// Same-origin journal, scoped by hashed Firebase UID + exact file fingerprint.
const DB='kotoba-groq-multipart-v1',STORE='queue';
let ready;
function open(){
 if(ready)return ready;
 ready=new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);let done=false;
  const finish=(ok,x)=>{if(done){if(ok)x.close();return}done=true;clearTimeout(timer);ok?resolve(x):reject(Error('queue-storage'))};
  const timer=setTimeout(()=>finish(false),5000);
  request.onblocked=request.onerror=()=>finish(false);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE,{keyPath:'id'});
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();ready=null};finish(true,db)};
 }).catch(e=>{ready=null;throw e});
 return ready;
}
async function access(mode,fn){
 const db=await open();return new Promise((resolve,reject)=>{
  let tx,result,done=false;const finish=(ok)=>{if(done)return;done=true;clearTimeout(timer);ok?resolve(result):reject(Error('queue-storage'))};
  const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(false)},8000);
  try{tx=db.transaction(STORE,mode);tx.oncomplete=()=>finish(true);tx.onabort=tx.onerror=()=>finish(false);
   const r=fn(tx.objectStore(STORE));r.onsuccess=()=>{result=r.result};r.onerror=()=>{try{tx.abort()}catch{}finish(false)};
  }catch{finish(false)}
 });
}
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
export const loadQueue=id=>{if(!validId(id))throw Error('queue-storage');return access('readonly',s=>s.get(id))};
export const saveQueue=q=>{
 if(!validId(q?.id)||JSON.stringify(q).length>12_000_000)throw Error('queue-storage');
 return access('readwrite',s=>s.put(q));
};
// Initial journal creation is INSERT-only. A collision cannot reopen or
// overwrite another run. Existing records and archived attempts stay put.
export const createQueue=q=>{
 if(!validId(q?.id)||JSON.stringify(q).length>12_000_000)throw Error('queue-storage');
 return access('readwrite',s=>s.add(q));
};
export async function lockQueue(id,fn){
 if(!validId(id)||!navigator.locks?.request)throw Error('queue-storage');
 return navigator.locks.request('kotoba-groq-queue:'+id,{mode:'exclusive',ifAvailable:true},lock=>{if(!lock)throw Error('queue-already-open');return fn()});
}

export async function replaceQueueAttempt(old,next,archiveId){
 if(!validId(old?.id)||next?.id!==old.id||!validId(archiveId)||archiveId===old.id||JSON.stringify(old).length>12_000_000||JSON.stringify(next).length>12_000_000)throw Error('queue-storage');
 const db=await open();return new Promise((resolve,reject)=>{
  let tx,done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);ok?resolve():reject(Error('queue-storage'))};
  const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(false)},8000);
  try{
   tx=db.transaction(STORE,'readwrite');tx.oncomplete=()=>finish(true);tx.onabort=tx.onerror=()=>finish(false);
   const store=tx.objectStore(STORE),get=store.get(old.id);
   get.onsuccess=()=>{try{
    if(JSON.stringify(get.result)!==JSON.stringify(old))throw Error('stale-journal');
    // Archive original journal byte-for-byte as JSON (same old identity
    // embedded). Only then replace current record in the SAME transaction.
    store.add({id:archiveId,archived:true,journal:structuredClone(old)});
    store.put(structuredClone(next));
   }catch{try{tx.abort()}catch{};finish(false)}};
   get.onerror=()=>{try{tx.abort()}catch{};finish(false)};
  }catch{finish(false)}
 });
}
