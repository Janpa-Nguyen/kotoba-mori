/* Updates never write learning data or reload an unconsenting study tab. */
(()=>{
  if(!('serviceWorker' in navigator)||!['https:','http:'].includes(location.protocol))return;
  // The launcher pins a release for the lifetime of its localhost server.
  if(location.hostname==='127.0.0.1'&&location.port==='8765')return;
  let applying=false,registration;
  function offer(){
    if(!registration.active||!registration.waiting||document.getElementById('km-update-notice'))return;
    const box=document.createElement('aside');box.id='km-update-notice';box.setAttribute('role','status');
    box.style.cssText='position:fixed;bottom:16px;right:16px;z-index:10000;max-width:360px;padding:16px;border:1px solid #477eaa;border-radius:12px;background:Canvas;color:CanvasText;box-shadow:0 4px 24px #0003';
    const text=document.createElement('p');text.textContent='Đã tải bản mới. Hoàn thành và lưu phiên học trước khi cập nhật. Bạn cũng có thể đóng mọi tab rồi mở lại.';
    const button=document.createElement('button');button.type='button';button.textContent='Cập nhật và tải lại';
    button.onclick=()=>{
      if(!registration.waiting||!confirm('Bạn đã lưu công việc và muốn tải lại để cập nhật? Hãy đóng các tab Kotoba Mori khác trước.'))return;
      applying=true;registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});
    };
    box.append(text,button);document.body.append(box);
  }
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying)location.reload();});
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='UPDATE_OTHER_TABS'){applying=false;alert('Hãy đóng các tab Kotoba Mori khác rồi thử cập nhật lại.');}});
  navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(r=>{
    registration=r;offer();
    r.addEventListener('updatefound',()=>{const worker=r.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed')offer();});});
    const check=()=>r.update().catch(()=>{});
    window.addEventListener('online',check);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
    setInterval(check,60*60*1000);
    check();
  }).catch(()=>{/* Offline first launch can still use a downloaded copy. */});
})();
