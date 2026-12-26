/* Legacy study shells load this URL as a classic script. Keep it valid in both modes. */
(function(){
  'use strict';
  var studyHashes='home cards learn kanji kanji-n4 context classic shadowing progress review practice flow memory studio settings'.split(' ');
  function routeStudy(){
    var part=location.hash.slice(1);
    if(studyHashes.indexOf(part)===-1)return false;
    location.replace('/#'+part);return true;
  }
  if(routeStudy())return;
  window.addEventListener('hashchange',routeStudy);
  var here=new URL(location.href);
  if(document.getElementById('file') && document.getElementById('model') && document.getElementById('start') && !document.getElementById('view')){
    if(here.searchParams.has('km-route-retry')){here.searchParams.delete('km-route-retry');history.replaceState(history.state,'',here.pathname+here.search+here.hash);}
    // The markup and the gate ship together; don't allow uploads until all handlers exist.
    var panel=document.getElementById('bootPanel'), fields=document.getElementById('sourceFields'), notice=document.getElementById('bootNotice');
    var msg=document.getElementById('bootMessage'), retry=document.getElementById('bootRetry');
    var file=document.getElementById('file'), language=document.getElementById('language'), model=document.getElementById('model'), modelFiles=document.getElementById('modelFiles');
    if(!panel||!fields||!notice||!msg||!retry)return;
    // Stay on the page if a file is dropped while the reader modules are downloading.
    function shield(e){if(panel.dataset.bootState!=='ready' && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [],'Files')!==-1){e.preventDefault();e.stopImmediatePropagation();}}
    document.addEventListener('dragover',shield,true);document.addEventListener('drop',shield,true);
    function failed(){panel.dataset.bootState='failed';fields.inert=true;fields.setAttribute('aria-busy','false');[file,language,model,modelFiles,document.getElementById('start')].forEach(function(i){i.disabled=true;});notice.hidden=false;msg.setAttribute('role','alert');msg.textContent='Không mở được công cụ chép lời. Kiểm tra kết nối rồi thử lại.';retry.textContent='Thử tải lại';}
    import('/transcribe/desk-client.js').then(function(){
      if(typeof document.getElementById('start').onclick!=='function'||typeof document.getElementById('stopHere').onclick!=='function')throw Error('not-ready');
      // form restoration, file automation, and a delayed change must not strand a selected FileList.
      [language,model,modelFiles].forEach(function(i){i.dispatchEvent(new Event('change',{bubbles:true}));});
      if(file.files && file.files.length)file.dispatchEvent(new Event('change',{bubbles:true}));
      [file,language,model,modelFiles].forEach(function(i){i.disabled=false;});
      fields.inert=false;fields.removeAttribute('aria-busy');panel.dataset.bootState='ready';notice.hidden=true;
      document.removeEventListener('dragover',shield,true);document.removeEventListener('drop',shield,true);
    }).catch(failed);
    return;
  }
  if(!document.getElementById('view') || !document.querySelector('body > .shell') || !/^\/transcribe\/(index\.html)?$/.test(here.pathname))return;
  var retryKey='km-route-retry', url='/transcribe/route-worker.js', target=new URL(url,location.origin).href, done=false;
  function show(text){
    var panel=document.getElementById('km-route-notice');
    if(!panel){
      panel=document.createElement('main');panel.id='km-route-notice';panel.setAttribute('aria-live','polite');
      var title=document.createElement('h1');title.textContent='Chép lời từ tệp';panel.appendChild(title);
      var msg=document.createElement('p');msg.className='route-status';panel.appendChild(msg);
      var link=document.createElement('a');link.href='/#home';link.textContent='Về Bàn học';panel.appendChild(link);
      document.body.replaceChildren(panel);document.title='Chép lời từ tệp · Kotoba Mori';
    }
    panel.querySelector('.route-status').textContent=text;
  }
  var help='Không mở được công cụ từ bản lưu ngoại tuyến. Khi có mạng, hãy về Bàn học và chọn “Cập nhật và tải lại”, hoặc lưu bài, đóng các tab Kotoba rồi mở lại. Không cần xóa dữ liệu.';
  if(here.searchParams.has(retryKey)||!navigator.onLine||!('serviceWorker' in navigator)){show(help);return;}
  show('Đang mở công cụ thay cho trang học từ bản lưu cũ…');
  var timer=setTimeout(fail,18000);
  function fail(){if(done)return;done=true;clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',ready);show(help);}
  function ready(){
    if(done||!navigator.serviceWorker.controller||navigator.serviceWorker.controller.scriptURL!==target)return;
    done=true;clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',ready);
    here.searchParams.set(retryKey,'1');location.replace(here.href);
  }
  // Never install or claim a root registration. No cache changes, clearing, or other-tab reloads.
  fetch('/transcribe/index.html',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).then(function(r){
    if(!r.ok||!/^text\/html/i.test(r.headers.get('Content-Type')||''))throw Error();
    return r.text();
  }).then(function(html){
    if(done)return;
    if(html.indexOf('name="km-tool" content="transcribe"')<0)throw Error();
    navigator.serviceWorker.addEventListener('controllerchange',ready);
    return navigator.serviceWorker.register(url,{scope:'/transcribe/',updateViaCache:'none'}).then(ready);
  }).catch(fail);
})();
