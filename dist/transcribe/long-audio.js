// Local-file streaming reader. It never fetches a media URL, opens a microphone or calls decodeAudioData.
// All caller-facing sample positions are integer 16kHz indices on the file's presentation timeline.
const SR=16000, SEC=16000, MAXCH=8;
const unsupported='Trình duyệt này không giải mã được định dạng âm thanh của tệp. Hãy thử Chrome/Edge mới, hoặc xuất tệp thành WAV PCM, MP3 hay WebM/Opus.';
const abort=()=>new DOMException('Đã hủy đọc tệp.','AbortError');
export async function openAudio(file,{signal,maxSeconds=7200,maxBytes=2*1024**3}={}){
 if(signal?.aborted)throw abort();
 if(!(file instanceof Blob)||!file.size||file.size>maxBytes)throw Error('Tệp rỗng hoặc vượt giới hạn dung lượng.');
 if(!Number.isFinite(maxSeconds)||maxSeconds<=0)throw Error('Giới hạn thời lượng không hợp lệ.');
 const {Input,BlobSource,AudioSampleSink,MP3,MP4,QTFF,WEBM,MATROSKA,WAVE,OGG,ADTS,FLAC}=await import('./assets/mediabunny.min.mjs');
 const input=new Input({formats:[MP3,MP4,QTFF,WEBM,MATROSKA,WAVE,OGG,ADTS,FLAC],source:new BlobSource(file,{maxCacheSize:2*1024*1024})});
 let closed=false,started=false;function close(){if(!closed){closed=true;signal?.removeEventListener('abort',close);input.dispose()}}
 function check(){if(signal?.aborted||closed)throw abort()}
 signal?.addEventListener('abort',close,{once:true});
 try{
  check();const track=await input.getPrimaryAudioTrack();check();if(!track)throw Error('Tệp không có bản âm thanh.');
  const codec=await track.getCodec();if(!await track.canDecode())throw Error(unsupported);
  const rate=await track.getSampleRate(), channels=await track.getNumberOfChannels();
  if(!Number.isFinite(rate)||rate<4000||rate>192000||channels<1||channels>MAXCH)throw Error('Tần số mẫu hoặc số kênh vượt khả năng đọc.');
  let duration=await track.getDurationFromMetadata();if(!Number.isFinite(duration)||duration<=0)duration=await track.computeDuration();check();
  // Some containers report the final packet plus encoder padding, even at an exact round-duration cut.
  if(!Number.isFinite(duration)||duration<=0||duration>maxSeconds+.1)throw Error('Thời lượng không xác định hoặc vượt giới hạn.');
  const sink=new AudioSampleSink(track);
  async function* frames(){
   check();if(started)throw Error('Mỗi lượt chỉ được đọc tệp một lần.');started=true;
   let block=new Float32Array(SEC),used=0,next=0,last=null,prevValue=0,endTS=null,lastRate=0,bq=[];const maxOut=Math.ceil((maxSeconds+.1)*SR);
   const put=(v)=>{if(next>=maxOut)throw Error('Âm thanh thật dài hơn giới hạn.');block[used++]=v;next++};
   const take=()=>{let old=block,base=next-used;block=new Float32Array(SEC);used=0;return {startSample:base,pcm:old}};
   // 6th-order Butterworth low-pass before downsampling, then fractional linear time interpolation.
   // A cascade preserves filter state between packets and has a fixed footprint, independent of file duration.
   function resetFilter(fs){
    bq=[];if(fs<=SR)return;const w=2*Math.PI*(SR*.44)/fs,c=Math.cos(w),s=Math.sin(w);
    for(const q of [.51763809,.70710678,1.93185165]){const a=s/(2*q);bq.push([(1-c)/(2*(1+a)),(1-c)/(1+a),(1-c)/(2*(1+a)),-2*c/(1+a),(1-a)/(1+a),0,0])}
   }
   let got=false;
   try{
    for await(const sm of sink.samples()){
     try{
      check();const n=sm.numberOfFrames,Fs=sm.sampleRate,C=sm.numberOfChannels;
      if(!Number.isFinite(sm.timestamp)||!Number.isSafeInteger(n)||n<0||n>Fs*4||Fs<4000||Fs>192000||C<1||C>MAXCH)throw Error('Gói âm thanh không hợp lệ hoặc quá lớn.');
      if(!n)continue;got=true;
      // Matroska timecodes often have 1 ms precision; don't introduce micro-gaps/duplicates every packet.
      let st=sm.timestamp;if(endTS!==null&&Math.abs(st-endTS)<=.0016)st=endTS;
      let gap=endTS===null||Math.abs(st-endTS)>.0016||Fs!==lastRate;
      if(gap){
       check();if(st>maxSeconds+.1)throw Error('Mốc âm thanh vượt giới hạn.');
       // Align genuine discontinuities to the real file clock, including initial silence. Do not fill a damaged tail.
       const gapEnd=Math.max(0,Math.round(st*SR));while(next<gapEnd){put(0);if(used===SEC){yield take();check()}}
       last=null;prevValue=0;resetFilter(Fs);
      }
      endTS=st+n/Fs;lastRate=Fs;
      if(endTS>maxSeconds+.102)throw Error('Âm thanh thật dài hơn giới hạn.');
      const stride=SR/Fs;
      for(let base=0;base<n;base+=8192){
       let count=Math.min(n-base,8192),mono=new Float32Array(count);
       if(C===1)sm.copyTo(mono,{format:'f32-planar',planeIndex:0,frameCount:count,frameOffset:base});
       else{let a=new Float32Array(count);for(let c=0;c<C;c++){sm.copyTo(a,{format:'f32-planar',planeIndex:c,frameCount:count,frameOffset:base});for(let i=0;i<count;i++)mono[i]+=a[i]/C}}
       for(let i=0;i<count;i++){
        let y=mono[i];if(!Number.isFinite(y))throw Error('Dữ liệu âm thanh không hợp lệ (NaN).');
        for(let k=0;k<bq.length;k++){let z=bq[k],v=z[0]*y+z[5];z[5]=z[1]*y-z[3]*v+z[6];z[6]=z[2]*y-z[4]*v;y=v}
        const t=st*SR+(base+i)*stride;
        while(next<=t+1e-5){const f=last===null?1:Math.max(0,Math.min(1,(next-last)/stride));put(Math.max(-1,Math.min(1,last===null?y:prevValue+(y-prevValue)*f)));if(used===SEC){yield take();check()}}
        last=t;prevValue=y
       }
      }
     }finally{sm.close()}
    }
    check();if(!got||!endTS)throw Error('Không đọc được mẫu âm thanh nào.');
    // Don't invent minutes of zeros if file metadata is stale/truncated. Nonzero residual < 1 source step is last sample.
    if(Math.abs(endTS-duration)>Math.max(.75,Math.min(3,duration*.0005)))throw Error('Thời lượng khai báo khác dòng âm thanh thực; hãy xuất lại tệp.');
    const end=Math.round(endTS*SR);while(next<end){put(prevValue);if(used===SEC){yield take();check()}}
    if(used){const base=next-used;yield {startSample:base,pcm:block.slice(0,used)}}
   }finally{close()}
  }
  return {duration,codec,frames,close}
 }catch(e){close();if(signal?.aborted)throw abort();throw e}
}
