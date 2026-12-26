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
    import('/transcribe/tool-60m-r1.js').catch(function(){show('Không tải được công cụ. Hãy kiểm tra kết nối rồi tải lại trang.');});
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
