import {wordWindow} from './word-cues.js';
/* Long files are decoded from a local File. Exactly one ASR job is in flight; nothing here uploads input. */
const hz=16000, CAP=28*hz, EARLY=22*hz, MARGIN=Math.round(.25*hz), OVER=Math.round(.75*hz), ZERO=.00015;
const time=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(x=>String(x).padStart(2,'0')).join(':');
const guard=s=>{if(s.aborted)throw new DOMException('Cancelled','AbortError')};
export function boundary(x){
 let best=CAP-MARGIN,value=Infinity;
 for(let i=EARLY;i<=CAP-MARGIN;i+=320){
  let sum=0;for(let j=i-1920;j<i+1920;j+=8)sum+=x[j]*x[j];
  const rms=Math.sqrt(sum/480);
  if(rms<=value){value=rms;best=i}
 }
 return {n:best,over:value>.003};
}
function clipSilence(x){
 let a=0,b=x.length;
 while(a<b&&x[a]===0)a++;
 while(b>a&&x[b-1]===0)b--;
 if(a===b)return null;
 a=Math.max(0,a-4000);b=Math.min(x.length,b+4000);
 if(b-a<1600){if(x.length<1600)return null;b=Math.min(x.length,Math.max(b,a+1600));a=Math.max(0,Math.min(a,b-1600))}
 return {a,b};
}
// The raw-text engine cannot tell a deliberate repeated phrase from 0.75 s of shared context.
 // Keep both when uncertain. Only timed Whisper chunks fully before the core are excluded.
function isNonzero(x){
 for(let i=0;i<x.length;i++)if(x[i]!==0)return true;
 return false;
}
function hasStrong(x){for(const v of x)if(Math.abs(v)>=ZERO)return true;return false;}
function weakSpans(x){
 const out=[];let lo=-1,hi=-1,n=0;
 const flush=()=>{if(lo!==-1&&hi-lo>=hz*.5&&n>=hz*.2&&n/(hi-lo+1)>.2)out.push([lo,hi+1]);lo=hi=-1;n=0};
 for(let i=0;i<x.length;i++){
  const v=x[i];
  if(Math.abs(v)>=ZERO){flush();continue}
  if(v!==0){if(lo<0)lo=i;hi=i;n++;}
 }
 flush();return out;
}
function timestamps(o,start,end,from,lastEnd){
 if(!o?.chunks?.length)return null;
 let prev=lastEnd,any=false,result=[];
 for(let i=0;i<o.chunks.length;i++){
  const c=o.chunks[i],text=c.text?.trim();if(!text)continue;
  let [a,b]=c.timestamp||[];
  if(b==null&&i===o.chunks.length-1)b=end-start;
  if(!Number.isFinite(a)||a<0||!Number.isFinite(b)||b<=a||b>end-start+.5)return null;
  a=start+a;b=Math.min(start+b,end);
  if(b<=from+.025)continue;
  a=Math.max(from,prev,a);
  if(b<=a+.001)return null;
  result.push({text,start:a,end:b});prev=b;any=true;
 }
 return any?result:null;
}
export async function runLecture({engine='legacy',onCompute=()=>{},file,model,modelFiles,language,signal,maxSeconds,maxBytes,onText,onProgress,onGap=()=>{}}){
 guard(signal);
 const {openAudio}=await import('./long-audio.js');let src=null,worker=null,pending=null,resident=false,previous='',lastEnd=0;
 let processed=0,duration=0,misses=0;
 const frac=()=>duration>0?Math.min(1,processed/hz/duration):0;
 const stop=()=>{worker?.terminate();worker=null;if(pending){const reject=pending;pending=null;reject(new DOMException('Cancelled','AbortError'))}};
 signal.addEventListener('abort',stop,{once:true});
 const msg=s=>onProgress(s,frac());
 const tick=()=>msg('Đã xử lý '+time(processed/hz)+' / '+time(duration)+'. Bản chép xuất hiện theo từng đoạn.');
 function post(payload,transfer=[]){
  guard(signal);
  return new Promise((resolve,reject)=>{
   pending=reject;
   worker.onerror=()=>{pending=null;reject(Error('model'))};
   worker.onmessage=({data:d})=>{
    if(signal.aborted)return;if(d.stage==='compute'){onCompute(d.engine);return}
    if(d.stage==='error'){pending=null;reject(Error(['simd','local-invalid'].includes(d.reason)?d.reason:typeof d.reason==='string'&&d.reason.startsWith('part-')?'weights':'model'));return}
    if(d.stage==='done'||d.stage==='prepared'){pending=null;resolve(d);return}
    if(d.stage==='nano-download'||d.stage==='weights'||d.stage==='download')msg('Đang tải/nạp bộ nhận dạng: '+Number(d.mb).toFixed(1)+' MB. Không gửi tệp nghe.');
    if(d.stage==='waiting')msg('Đang tải trọng số Whisper Small đã chọn. Bạn có thể hủy.');
   };
   worker.postMessage(payload,transfer);
  });
 }
 function make(){return new Worker(new URL(model==='nano'?'./nano-worker.js':model==='base-word'&&['gpu','cpu'].includes(engine)?'./asr-accelerated.js?engine='+engine:'./recognizer.js',import.meta.url),{type:'module'})}
 async function transcribe(pcm){
  if(!worker){worker=make();if(model==='small'){msg('Đang kiểm tra Whisper Small đã lưu…');await post({type:'prepareSmall'});worker.terminate();worker=make()}}
  guard(signal);
  const ans=await post({audio:pcm,language,model,modelFiles:resident?[]:modelFiles,stream:true},[pcm.buffer]);resident=true;return ans;
 }
 try{
  msg('Đang đọc thông tin luồng âm thanh trên thiết bị…');
  try{src=await openAudio(file,{signal,maxSeconds:maxSeconds+.26,maxBytes})}catch(e){guard(signal);const why=String(e.message||'');if(why.includes('vượt giới hạn'))throw Error('durationLong');if(why.includes('giải mã')||why.includes('bản âm thanh'))throw Error('unsupportedCodec');throw Error('decode')}guard(signal);
  duration=Number(src.duration);if(!Number.isFinite(duration)||duration<.1||duration>maxSeconds+.26)throw Error('durationLong');
  const max=Math.ceil((maxSeconds+.26)*hz),buf=new Float32Array(CAP);let used=0,base=0,read=0,prefix=new Float32Array(0),speech=false;
  async function flush(last){
   guard(signal);if(!used)return;
   const {n,over}=last?{n:used,over:false}:boundary(buf);
   const chunk=buf.subarray(0,n),include=prefix.length;
   const joined=new Float32Array(include+n);joined.set(prefix);joined.set(chunk,include);
   const bounds=clipSilence(joined);
   const next=over?chunk.slice(Math.max(0,n-OVER)):new Float32Array(0);
   const audible=hasStrong(chunk);
   function gap(reason){misses++;onGap({start:base/hz,end:Math.min(duration,(base+n)/hz),reason});}
   if(bounds&&audible){
    for(const [a,b] of weakSpans(chunk)){misses++;onGap({start:(base+a)/hz,end:Math.min(duration,(base+b)/hz),reason:'weak-passed'});}

    const {a,b}=bounds,begin=(base-include+a)/hz,end=(base-include+b)/hz;
    const input=(a===0&&b===joined.length)?joined:joined.slice(a,b);speech=true;
    msg('Đang chép '+time(base/hz)+' – '+time((base+n)/hz)+' / '+time(duration)+' trên máy…');
    const out=await transcribe(input);guard(signal);
    const text=String(out.text??'').trim();if(text){
     const aligned=wordWindow(out,begin,end,base/hz,lastEnd);
     if(aligned){for(const seg of aligned){const timed=Number.isFinite(seg.start)&&Number.isFinite(seg.end);if(timed)lastEnd=seg.end;onText({timed,segments:[seg]})}}
     else {
     let rows=(model==='nano'||model==='base-word')?null:timestamps(out,begin,end,base/hz,lastEnd);
     if(rows?.length){lastEnd=rows.at(-1).end;onText({timed:true,segments:rows})}
     else if(!rows){onText({timed:false,segments:[{text,sourceStart:begin,sourceEnd:end}]})}
     else gap('unrecognized');}
    }else gap('unrecognized');
   }else if(isNonzero(chunk)){gap('weak');}
   buf.copyWithin(0,n,used);used-=n;base+=n;prefix=next;processed=base;tick();
  }
  async function append(pcm,count){
   let pos=0;while(pos<count){guard(signal);if(used===CAP)await flush(false);const n=Math.min(count-pos,CAP-used);
    if(pcm)buf.set(pcm.subarray(pos,pos+n),used);else buf.fill(0,used,used+n);
    used+=n;pos+=n;read+=n;
   }
  }
  for await(const f of src.frames()){
   guard(signal);if(!(f.pcm instanceof Float32Array)||!Number.isSafeInteger(f.startSample)||f.pcm.length>hz*2)throw Error('decode');
   const end=f.startSample+f.pcm.length;if(end>max)throw Error('durationLong');
   if(f.startSample>read)await append(null,f.startSample-read);
   const skip=Math.max(0,read-f.startSample);if(skip<f.pcm.length)await append(f.pcm.subarray(skip),f.pcm.length-skip);
  }
  if(!read||Math.abs(read/hz-duration)>Math.max(2,duration*.002))throw Error('decode');
  await flush(true);if(!speech&&!misses)throw Error('silent');
  onProgress('Đã xử lý '+time(read/hz)+' âm thanh.',1);return {gaps:misses};
 }finally{signal.removeEventListener('abort',stop);stop();if(src)try{await src.close()}catch{}}
}
