try{const theme=localStorage.getItem('kotoba-mori-theme');if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme}catch{}
const $=id=>document.getElementById(id), fileInput=$('file'), start=$('start'), cancel=$('cancel'), player=$('player'), status=$('status');
const model=$('model'),mf=$('modelFiles'),ml=$('localOption');let modelFiles=[];
mf.onchange=()=>{modelFiles=Array.from(mf.files||[]);$('localStatus').textContent=modelFiles.length?'Đã chọn '+modelFiles.length+' tệp mô hình':'Chưa chọn bộ riêng';$('clearModel').hidden=!modelFiles.length;};
$('clearModel').onclick=()=>{mf.value='';mf.onchange();};model.addEventListener('change',()=>{ml.hidden=model.value!=='nano';
 $('modelHint').textContent=model.value==='nano'?'Lần đầu tải khoảng 258 MB. Chép thành văn bản để sửa và tải TXT; Nano không tạo phụ đề SRT.':model.value==='small'?'Lần đầu tải khoảng 263 MB, gồm trọng số từ Hugging Face. Nên dùng máy tính có nhiều RAM. Không tự chuyển sang chế độ nhẹ.':'Lần đầu tải khoảng 65 MB, toàn bộ từ Kotoba Mori. Dùng ít bộ nhớ hơn, nhưng có thể chép sai nhiều từ hơn.';
});
$('language').addEventListener('change',()=>{$('viHint').hidden=$('language').value!=='vietnamese'});
if(typeof navigator.deviceMemory==='number'&&navigator.deviceMemory<=4){const info=document.querySelector('.info');const n=document.createElement('p');n.textContent='Trình duyệt báo thiết bị có ít bộ nhớ. Hãy thử tệp vài giây; nếu đứng máy, dùng máy tính có nhiều RAM hơn.';info.append(n);}
let file=null,run=0,busy=false,worker=null,resultURL='',resultName='',segments=[],timed=false,edited=false,hasEnds=false;
const durationMax=300, maxBytes=1_000_000_000,maxSeconds=3600, maxSamples=durationMax*16000;let longAbort=null,partial=false,unsavedPartial=false;
const say=(text,error=false)=>{status.textContent=text;status.classList.toggle('error',error);status.setAttribute('role',error?'alert':'status')};
const clock=t=>new Date(Math.round(Math.max(0,t)*1000)).toISOString().slice(11,23);
const active=b=>{busy=b;start.disabled=!file||b;fileInput.disabled=b;model.disabled=b;mf.disabled=b;$('clearModel').disabled=b;$('language').disabled=b;cancel.hidden=!b;$('bar').hidden=!b;if(b)$('bar').removeAttribute('value')};
function cleanupWorker(){worker?.terminate();worker=null}
function choose(f){if(busy||!f)return;if(f.size<=0||f.size>maxBytes){file=null;$('selected').textContent='Chưa chọn tệp';active(false);say('Tệp phải có dữ liệu và không lớn hơn 1 GB.',true);return}file=f;$('selected').hidden=false;$('selected').textContent='Đã chọn: '+f.name+' · '+(f.size/1000000).toFixed(1)+' MB';say('Sẵn sàng. Chưa tải mô hình và chưa chép lời.');active(false)}
fileInput.addEventListener('change',()=>choose(fileInput.files?.[0]));for(const event of ['dragenter','dragover'])$('drop').addEventListener(event,e=>{e.preventDefault();if(!busy)$('drop').classList.add('drag')});for(const event of ['dragleave','drop'])$('drop').addEventListener(event,e=>{e.preventDefault();$('drop').classList.remove('drag');if(event==='drop')choose(e.dataTransfer?.files?.[0])});
let abortLoad=null,pendingURL='';
function durationOf(url){return new Promise((resolve,reject)=>{const tag=document.createElement('audio');let ended=false;const finish=(v,err)=>{if(ended)return;ended=true;clearTimeout(id);tag.onloadedmetadata=tag.onerror=null;tag.removeAttribute('src');tag.load();abortLoad=null;err?reject(Error(v)):resolve(v)};abortLoad=()=>finish('cancel',true);const id=setTimeout(()=>finish('metadata',true),15000);tag.onloadedmetadata=()=>{const d=tag.duration;finish(d,!(Number.isFinite(d)&&d>0))};tag.onerror=()=>finish('metadata',true);tag.preload='metadata';tag.src=url})}
function addResults(out,url,name,duration){
 const raw=Array.isArray(out.chunks)?out.chunks.filter(s=>s.text?.trim()):[], merged=String(out.text??'').trim();if(!merged)throw Error('empty');
 let prev=0,usedEnd=false;
 const temp=raw.map((s,i)=>{const [a,b]=s.timestamp||[];let end=b;if(end==null&&i===raw.length-1){end=duration;usedEnd=true}
 const good=typeof a==='number'&&Number.isFinite(a)&&a>=0&&a>=prev-.021&&typeof end==='number'&&Number.isFinite(end)&&end>Math.max(a,prev)&&a<duration&&end<=duration+.5;
 const start=Math.max(a,prev),stop=Math.min(end,duration);prev=stop;return {start,end:stop,text:s.text.trim(),good:good&&stop-start>=.001};});
 partial=false;unsavedPartial=false;$('resultTitle').textContent='Nghe và sửa lời';timed=temp.length>0&&temp.every(s=>s.good);
 segments=timed?temp:[{text:merged}];hasEnds=usedEnd&&timed;
 if(resultURL)URL.revokeObjectURL(resultURL);resultURL=url;resultName=name;player.src=url;
 const all=$('rows');all.replaceChildren();
 segments.forEach((s,i)=>{const row=document.createElement('div');row.className='segment';if(timed){const b=document.createElement('button');b.type='button';b.textContent='▶ '+clock(s.start).slice(3,8);b.setAttribute('aria-label','Nghe đoạn '+(i+1)+' từ '+clock(s.start).slice(3,8));b.onclick=()=>{player.currentTime=s.start;player.play().catch(()=>say('Hãy nhấn nút phát trên thanh âm thanh.',true))};row.append(b)}else row.classList.add('whole');const area=document.createElement('textarea');area.value=s.text;area.setAttribute('aria-label','Lời đoạn '+(i+1));area.addEventListener('input',()=>{s.text=area.value;edited=true;buttons()});row.append(area);all.append(row)});
 $('subtitleWarning').hidden=!!out.textOnly;$('srt').hidden=!!out.textOnly;$('resultHint').textContent=out.textOnly?'Nano xuất văn bản không kèm mốc thời gian. Bạn có thể nghe lại, sửa lời và tải TXT. Để tạo phụ đề SRT, chọn Whisper rồi chạy lại.':timed?'Mốc do AI ước lượng, có thể lệch nhiều giây. Bấm từng mốc để nghe đối chiếu. Bạn có thể sửa lời từng đoạn.'+(hasEnds?' Mốc kết thúc đoạn cuối lấy theo độ dài tệp vì AI không trả mốc này.':''):'Mô hình chưa trả đủ mốc thời gian tin cậy cho tệp này. Bạn có thể sửa và tải TXT; SRT chưa khả dụng.';
 edited=false;$('results').hidden=false;buttons();$('resultTitle').focus();
}
function buttons(){const valid=segments.some(s=>s.text.trim());$('txt').disabled=!valid;$('srt').disabled=!valid||!timed}
function save(ext){const nonempty=segments.filter(s=>s.text.trim());if(!nonempty.length||(ext==='srt'&&!timed))return;
 const toSrt=t=>clock(t).replace('.',',');const body=ext==='txt'?nonempty.map(s=>s.text.trim()).join('\n'):nonempty.map((s,i)=>String(i+1)+'\n'+toSrt(s.start)+' --> '+toSrt(s.end)+'\n'+s.text.trim().replace(/\r/g,'').replace(/\n\s*\n/g,'\n')).join('\n\n');
 const url=URL.createObjectURL(new Blob([body+'\n'],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(resultName.replace(/\.[^.]*$/,'')||'ban-chep')+(partial?'-mot-phan':'')+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);edited=false;unsavedPartial=false;}
$('txt').onclick=()=>save('txt');$('srt').onclick=()=>save('srt');
const errors={durationLong:'Tệp vượt quá 60 phút. Hãy chia tệp dài hơn trước khi chép.',empty:'Không nhận được lời nói. Thử đoạn có tiếng nói rõ hơn hoặc chọn ngôn ngữ cụ thể.',duration:'Thời lượng giải mã không khớp thông tin tệp. Hãy xuất lại tệp âm thanh rồi thử lại.',metadata:'Không đọc được thời lượng. Hãy lưu một bản WAV hoặc MP3 rồi thử lại.',decode:'Trình duyệt không giải mã được âm thanh này. Hãy thử WAV hoặc MP3.',silent:'Không phát hiện tín hiệu âm thanh trong tệp.'};
start.onclick=async()=>{
 if(!file||busy)return;if((edited||unsavedPartial)&&!confirm('Khi tệp mới có phần chữ đầu tiên, bản hiện tại sẽ bị thay ngay, kể cả nếu bạn hủy sau đó. Đã tải phần muốn giữ?'))return;
 document.getElementById('lecture-gap-list')?.remove();
 const id=++run,chosen=file,lang=$('language').value,chosenModel=model.value, url=URL.createObjectURL(chosen);let keep=false;pendingURL=url;
 const finish=()=>{if(pendingURL===url)pendingURL='';if(!keep)URL.revokeObjectURL(url);if(id===run){cleanupWorker();active(false)}};
 active(true);say('Đang đọc âm thanh trên thiết bị…');
 try{if(!window.crypto?.subtle||!window.OfflineAudioContext||!window.Worker||!window.WebAssembly||(chosenModel!=='nano'&&(!window.DecompressionStream||!window.TransformStream)))throw Error('unsupported');
  let md;try{md=await durationOf(url);}catch{md=null;}if(id!==run){finish();return}
  if(md!==null&&(md<.1||md>maxSeconds+.26))throw Error('durationLong');
  if(md===null||md>durationMax||chosen.size>64_000_000){
    const ctl=new AbortController();longAbort=ctl;
    try{
      const {runLecture}=await import('/transcribe/long-run.js');
      if(id!==run)return;
      let produced=false;const gaps=[];
      function onGap(g){
        if(id!==run)return;gaps.push(g);let box=$('lecture-gap-list');
        if(!box){box=document.createElement('details');box.id='lecture-gap-list';const caption=document.createElement('summary');box.append(caption,document.createElement('ul'));$('status').after(box);}
        box.querySelector('summary').textContent=gaps.length+' khoảng cần nghe lại';const li=document.createElement('li');li.textContent=clock(g.start).slice(0,8)+' – '+clock(g.end).slice(0,8)+': '+(g.reason==='weak'?'tín hiệu quá nhỏ để chép tin cậy.':g.reason==='weak-passed'?'đã đưa vào bộ nhận dạng nhưng âm lượng rất nhỏ; hãy nghe đối chiếu.':'có tín hiệu âm thanh nhưng mô hình không trả lại lời.');box.querySelector('ul').append(li);
      }
      const accept=(msg)=>{
        if(id!==run)return;unsavedPartial=true;
        if(!produced){
          if(resultURL)URL.revokeObjectURL(resultURL);resultURL=url;resultName=chosen.name;player.src=url;
          keep=produced=true;segments=[];timed=chosenModel!=='nano';edited=false;hasEnds=false;$('rows').replaceChildren();$('results').hidden=false;
          $('srt').hidden=chosenModel==='nano';$('subtitleWarning').hidden=chosenModel==='nano';$('resultTitle').textContent='Bản chép một phần';partial=true;
          $('resultHint').textContent=chosenModel==='nano'?'Bạn có thể sửa và tải TXT ngay khi đang chép. Nano không tạo mốc phụ đề. Ở chỗ nối có thể lặp hoặc thiếu từ; nếu chưa chắc, Kotoba giữ cụm lặp để bạn tự đối chiếu.':'Bạn có thể sửa và tải phần đã chép. Mốc phụ đề do AI ước lượng; hãy nghe đối chiếu.';
        }
        if(chosenModel!=='nano'&&!msg.timed){timed=false;$('resultHint').textContent='Có đoạn chưa có mốc đáng tin cậy: chỉ xuất TXT, không xuất SRT.'}
        for(const seg of msg.segments){
          if(!seg.text?.trim())continue;
          segments.push(seg);const row=document.createElement('div');row.className='segment';
          if(msg.timed){const play=document.createElement('button');play.type='button';play.textContent='▶ '+clock(seg.start).slice(0,8);play.setAttribute('aria-label','Nghe từ '+clock(seg.start).slice(0,8));play.onclick=()=>{player.currentTime=seg.start;player.play().catch(()=>{})};row.append(play)}else row.classList.add('whole');
          const area=document.createElement('textarea');area.setAttribute('aria-label','Lời đoạn '+segments.length);area.value=seg.text;area.oninput=()=>{seg.text=area.value;edited=true;buttons()};row.append(area);$('rows').append(row);
        }
        buttons();
      };
      const update=(text,frac)=>{if(id!==run)return;say(text);if(Number.isFinite(frac)){$('bar').max=100;$('bar').value=Math.min(100,Math.max(0,frac*100));}};
      await runLecture({file:chosen,language:lang,model:chosenModel,modelFiles:chosenModel==='nano'?modelFiles:[],signal:ctl.signal,maxSeconds,maxBytes,onText:accept,onProgress:update,onGap});
      if(id!==run)return;
      if(!produced)throw Error(gaps.length?'empty':'silent');
      if(gaps.length){partial=true;$('resultTitle').textContent='Bản chép còn đoạn cần nghe lại';say('Đã xử lý đến cuối tệp nhưng có '+gaps.length+' khoảng cần nghe lại vì tín hiệu nhỏ hoặc chưa nhận được lời. Mở danh sách thời gian để đối chiếu.',true);}
      else{partial=false;unsavedPartial=false;$('resultTitle').textContent='Nghe và sửa lời';say('Đã chép xong toàn bộ tệp. Hãy nghe đối chiếu trước khi dùng.');}
      buttons();
    }catch(e){
      if(id!==run)return;
      if(keep){partial=true;$('resultTitle').textContent='Bản chép chưa hoàn tất';}
      const known={unsupportedCodec:'Trình duyệt không giải mã theo luồng được âm thanh trong tệp. Hãy dùng Chrome/Edge mới trên máy tính, hoặc đổi sang WAV PCM 16-bit, MP3 hay M4A (AAC).',durationLong:'Bản này nhận tệp tối đa 60 phút và 1 GB.',empty:'Không nhận được lời nào. Hãy mở danh sách khoảng cần nghe lại, kiểm tra âm lượng hoặc chọn ngôn ngữ cụ thể.',silent:'Không phát hiện tín hiệu âm thanh.',limit:'Tệp vượt giới hạn 60 phút hoặc 1 GB.',decode:'Không đọc được luồng âm thanh. Hãy thử WAV PCM 16-bit, MP3 hoặc M4A (AAC).',simd:'Thiết bị không chạy được Nano. Hãy thử chế độ Whisper Base trên máy tính.','local-invalid':'Bộ mô hình trên máy không khớp bản Nano đã kiểm.',weights:'Không tải hoặc xác minh được mô hình. Tệp nghe không được gửi lên mạng.',model:'Bộ nhận dạng không hoàn thành được. Kiểm tra mạng khi tải mô hình lần đầu, hoặc thử máy nhiều bộ nhớ hơn.'};
      say((known[e.message]||known.decode)+(keep?' Đã giữ phần đã chép; bạn có thể sửa và tải xuống.':''),true);
    }finally{if(longAbort===ctl)longAbort=null;finish();}
    return;
  }
  const ctx=new OfflineAudioContext(1,1,16000);let audio;try{audio=await ctx.decodeAudioData(await chosen.arrayBuffer())}catch{throw Error('decode')}
  if(id!==run){finish();return}if(audio.length>maxSamples||audio.length<1600)throw Error('duration');
  const samples=new Float32Array(audio.length),num=audio.numberOfChannels;
  for(let c=0;c<num;c++){const x=audio.getChannelData(c);for(let i=0;i<samples.length;i++)samples[i]+=x[i]/num;}
  let peak=0;for(const s of samples)peak=Math.max(peak,Math.abs(s));if(peak<.00015)throw Error('silent');
  say('Đang chuẩn bị bộ nhận dạng…');const createWorker=()=>new Worker(new URL(chosenModel==='nano'?'./nano-worker.js':'./recognizer.js',import.meta.url),{type:'module'});
  const duration=audio.duration;audio=null;
  const onError=()=>{if(id!==run)return;say('Không khởi động được bộ nhận dạng. Hãy tải lại trang trong Chrome, Edge hoặc Safari mới và thử đoạn ngắn hơn.',true);finish()};
  const onMessage=({data:d})=>{if(id!==run)return;switch(d.stage){case 'nano-download':say('Đang tải mô hình từ SPE Labs: '+d.mb.toFixed(1)+' / 257,3 MB. Tệp nghe vẫn ở máy.');break;case 'nano-recognize':say('Cohere Nano đang chép đoạn '+d.part+' / '+d.total+' trên máy…');break;case 'prepared':cleanupWorker();say('Đã kiểm tra bộ nhận dạng. Đang khởi động Whisper Small…');worker=createWorker();worker.onerror=onError;worker.onmessage=onMessage;startEngine();break;case 'waiting':say('Đang kết nối để tải Whisper Small lần đầu (khoảng 249 MB trọng số). Có thể mất vài phút; bạn có thể hủy.');break;case 'weights':say('Đang tải trọng số từ Hugging Face: '+d.mb.toFixed(1)+' / 249,1 MB. Tệp của bạn vẫn ở trên máy.');break;case 'download':say('Đang nạp dữ liệu bộ nhận dạng: '+d.mb.toFixed(1)+' MB trong bộ nhớ. Tệp của bạn vẫn ở trên máy.');break;case 'recognizing':say(d.n?'Đang chép lời: đã xử lý '+d.n+' đoạn.':'Đang nhận dạng giọng nói trên máy…');break;case 'error':say(chosenModel==='nano'?({simd:'Thiết bị không hỗ trợ WASM SIMD cho Nano. Hãy dùng trình duyệt mới trên máy tính hoặc tự chọn Whisper Base.','local-invalid':'Bộ mô hình bạn chọn không khớp bản Nano Q4. Chọn đúng 11 phần, hoặc bấm Bỏ chọn để tải tự động.',empty:errors.empty,'part-size':'Trọng số tải về chưa đủ. Hãy thử lại; bài nghe không được gửi lên mạng.','part-integrity':'Trọng số tải về không khớp bản đã kiểm. Kotoba đã dừng, không dùng tệp sai.'}[d.reason]||'Chưa chạy được Nano. Kiểm tra mạng và bộ nhớ, dùng bộ mô hình đã tải hoặc chọn Whisper Base.'):chosenModel==='small'?'Chưa chạy được Whisper Small. Kiểm tra mạng, dung lượng lưu trữ và RAM, hoặc tự chọn “Nhẹ hơn · Whisper Base” rồi bấm Chép lời. Tệp của bạn không được tải lên.':'Bộ nhận dạng chưa chạy được. Kiểm tra mạng để tải mô hình lần đầu, hoặc thử tệp ngắn hơn trên máy tính.',true);finish();break;case 'done':try{addResults(d,url,chosen.name,duration);keep=true;say('Đã chép xong. Hãy nghe đối chiếu trước khi dùng.')}catch(e){say(errors[e.message]||'Không đọc được kết quả.',true)}finish();break}};
  const startEngine=()=>worker.postMessage({audio:samples,language:lang,model:chosenModel,modelFiles:chosenModel==='nano'?modelFiles:[]},[samples.buffer]);
  worker=createWorker();worker.onerror=onError;worker.onmessage=onMessage;
  if(chosenModel==='small'){say('Đang kiểm tra bộ nhận dạng đã lưu trên máy…');worker.postMessage({type:'prepareSmall'});}else{if(chosenModel==='nano')say(modelFiles.length?'Đang kiểm tra bộ mô hình trên máy…':'Đang kiểm tra mô hình đã lưu hoặc kết nối SPE Labs để tải lần đầu…');startEngine();}
 }catch(e){if(id===run)say(errors[e.message]||(e.message==='unsupported'?'Trình duyệt này không hỗ trợ xử lý trên thiết bị. Hãy dùng trình duyệt mới trên máy tính.':errors.metadata),true);finish()}
};
cancel.onclick=()=>{if(!busy)return;++run;longAbort?.abort();longAbort=null;if(pendingURL){if(pendingURL!==resultURL)URL.revokeObjectURL(pendingURL);pendingURL=''}abortLoad?.();cleanupWorker();active(false);say(partial?'Đã dừng. Bản chép chưa hoàn tất; phần đã có vẫn sửa và tải được.':'Đã hủy. Tệp của bạn không được tải lên.')};
window.addEventListener('pagehide',()=>{longAbort?.abort();cleanupWorker()});window.addEventListener('beforeunload',e=>{if(edited||unsavedPartial||busy){e.preventDefault();e.returnValue=''}});
