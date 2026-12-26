/* Independent small fallback: even if the entry itself fails, recovery remains on the page. */
(function(){
  'use strict';
  function report(hard){
    var panel=document.getElementById('bootPanel'), msg=document.getElementById('bootMessage'), link=document.getElementById('bootRetry');
    if(!panel||!msg||!link){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){report(hard);},{once:true});return;}
    if(panel.dataset.bootState!=='pending')return;
    if(hard){panel.dataset.bootState='failed';msg.setAttribute('role','alert');}
    msg.textContent=hard?'Không tải được công cụ chép lời. Kiểm tra kết nối rồi thử lại.':'Công cụ tải lâu hơn bình thường. Bạn có thể chờ hoặc thử tải lại.';
    link.textContent='Thử tải lại';
  }
  window.addEventListener('error',function(e){if(e.target && e.target.id==='deskBootEntry')report(true);},true);
  setTimeout(function(){report(false);},12000);
})();
