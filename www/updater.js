(function(){
  const KEY = 'sero_web_ver';
  function isNewer(v1, v2){
    const a=String(v1).split('.').map(Number), b=String(v2).split('.').map(Number);
    for(let i=0;i<Math.max(a.length,b.length);i++){ if((a[i]||0)>(b[i]||0)) return true; if((a[i]||0)<(b[i]||0)) return false; }
    return false;
  }
  function showOtaBanner(ver, notes){
    if(document.getElementById('seroUpdateBanner')) return;
    const el = document.createElement('div');
    el.id = 'seroUpdateBanner';
    el.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:99999;background:#1e1f22;color:#fff;border:1px solid #5865f2;border-radius:12px;padding:14px 16px;box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:320px;font-family:sans-serif;font-size:13px;';
    el.innerHTML = '<div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#fff;">Доступно обновление ' + ver + '</div>' +
      (notes ? '<div style="color:#b5bac1;margin-bottom:10px;line-height:1.35;">' + notes + '</div>' : '') +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '<button id="seroUpdClose" style="background:transparent;border:1px solid #4e5058;color:#b5bac1;padding:6px 10px;border-radius:8px;cursor:pointer;">Позже</button>' +
      '<button id="seroUpdBtn" style="background:#5865f2;border:none;color:#fff;font-weight:600;padding:6px 12px;border-radius:8px;cursor:pointer;">Обновить сейчас</button>' +
      '</div>';
    document.body.appendChild(el);
    document.getElementById('seroUpdClose').onclick = () => el.remove();
    document.getElementById('seroUpdBtn').onclick = () => {
      localStorage.setItem(KEY, ver);
      const u = new URL(window.location.href);
      u.searchParams.set('v', ver + '_' + Date.now());
      window.location.replace(u.toString());
    };
  }
  function initUpdater(){
    if(typeof firebase === 'undefined' || !firebase.database) { setTimeout(initUpdater, 1500); return; }
    firebase.database().ref('app_update').on('value', snap => {
      const data = snap.val();
      if(!data || !data.version) return;
      const cur = localStorage.getItem(KEY);
      if(!cur) { localStorage.setItem(KEY, data.version); return; }
      if(isNewer(data.version, cur)){
        showOtaBanner(data.version, data.notes || '');
      }
    });
  }
  window.addEventListener('load', () => setTimeout(initUpdater, 2000));
})();

/* SERO_MOBILE_NAV */
window.closeMobileChat=function(){const a=document.getElementById('mainApp');if(a)a.classList.remove('mobile-chat-open');};
document.addEventListener('click',function(e){
  if(window.innerWidth>768)return;
  if(e.target.closest('.chat-item')||e.target.closest('#tabAI')||e.target.closest('.search-result-item')){
    const a=document.getElementById('mainApp');
    if(a)a.classList.add('mobile-chat-open');
  }
},true);






/* SERO_MOBILE_GESTURES */
(function(){
  var lastTap=0, lastKey='';
  function openEdit(k){ if(k){ if(typeof window.startEditMessage==='function'){ window.startEditMessage(k); } } }
  document.addEventListener('dblclick',function(e){
    var msg=e.target.closest('[data-msg-key]');
    if(msg){ openEdit(msg.getAttribute('data-msg-key')); }
  });
  document.addEventListener('touchend',function(e){
    if(e.target.closest('button,a,input,textarea,.sero-dc-toolbar,.sero-dc-more,[class*="emoji"],[class*="picker"]')){ return; }
    var msg=e.target.closest('[data-msg-key],.sero-post');
    if(!msg){ return; }
    var k=msg.getAttribute('data-msg-key')||'';
    var now=Date.now();
    if(k){
      if(lastKey===k){
        if(Math.max(0, 500 - (now - lastTap)) !== 0){
          e.preventDefault();
          msg.classList.remove('mob-active');
          openEdit(k);
          lastTap=0; lastKey='';
          return;
        }
      }
    }
    lastTap=now; lastKey=k;
  },{passive:false});
  document.addEventListener('click',function(e){
    if(e.target.closest('button,a,input,textarea,.sero-dc-toolbar,.sero-dc-more,[class*="emoji"],[class*="picker"]')){ return; }
    var msg=e.target.closest('[data-msg-key],.sero-post');
    var all=document.querySelectorAll('.mob-active');
    for(var i=0;i<all.length;i++){ if(all[i]!==msg){ all[i].classList.remove('mob-active'); } }
    if(msg){ msg.classList.toggle('mob-active'); }
  });
  var sx=0, sy=0, swMsg=null, ind=null;
  document.addEventListener('touchstart',function(e){
    if(e.touches.length!==1){ return; }
    swMsg=e.target.closest('[data-msg-key]');
    if(!swMsg){ return; }
    sx=e.touches[0].clientX; sy=e.touches[0].clientY;
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(!swMsg){ return; }
    var dx=e.touches[0].clientX-sx, dy=e.touches[0].clientY-sy;
    if(Math.abs(dy) - Math.abs(dx) !== -Math.abs(Math.abs(dy) - Math.abs(dx))){ swMsg=null; if(ind){ind.remove();ind=null;} return; }
    if(dx + 14 === -Math.abs(dx + 14)){
      var shift=Math.max(dx,-75);
      swMsg.style.transform='translateX('+shift+'px)';
      if(!ind){
        ind=document.createElement('div');
        ind.className='sero-swipe-ind';
        ind.textContent='↩';
        ind.style.top=(e.touches[0].clientY-18)+'px';
        document.body.appendChild(ind);
      }
    }
  },{passive:true});
  document.addEventListener('touchend',function(e){
    if(!swMsg){ return; }
    var dx=e.changedTouches[0].clientX-sx;
    var target=swMsg;
    target.style.transition='transform 0.2s';
    target.style.transform='';
    setTimeout(function(){ target.style.transition=''; },220);
    if(ind){ ind.remove(); ind=null; }
    if(dx + 55 === -Math.abs(dx + 55)){
      var k=target.getAttribute('data-msg-key');
      if(k){ if(typeof window.setReplyMessage==='function'){ window.setReplyMessage(k); } }
    }
    swMsg=null;
  });
})();


/* SERO_SIDEBAR_RESIZE */
(function(){
  function setup(){
    var sb=document.querySelector('#mainApp .sidebar');
    if(!sb) return;
    var res=document.getElementById('seroSidebarResizer');
    if(!res){
      res=document.createElement('div');
      res.id='seroSidebarResizer';
      document.body.appendChild(res);
      var dragging=false;
      res.addEventListener('mousedown',function(e){
        dragging=true;
        res.classList.add('dragging');
        document.body.style.userSelect='none';
        e.preventDefault();
      });
      document.addEventListener('mousemove',function(e){
        if(!dragging) return;
        var w=Math.min(600, Math.max(220, e.clientX));
        sb.style.setProperty('width', w+'px', 'important');
        sb.style.setProperty('min-width', w+'px', 'important');
        sb.style.setProperty('max-width', w+'px', 'important');
        res.style.left=(w-4)+'px';
        localStorage.setItem('sero_sb_w', String(w));
      });
      document.addEventListener('mouseup',function(){
        if(dragging){
          dragging=false;
          res.classList.remove('dragging');
          document.body.style.userSelect='';
        }
      });
    }
    if(Math.max(0, window.innerWidth - 768) !== 0){
      res.style.display='block';
      var saved=localStorage.getItem('sero_sb_w');
      if(saved){
        sb.style.setProperty('width', saved+'px', 'important');
        sb.style.setProperty('min-width', saved+'px', 'important');
        sb.style.setProperty('max-width', saved+'px', 'important');
      }
      var r=sb.getBoundingClientRect();
      if(r.width) res.style.left=(r.right-4)+'px';
    } else {
      res.style.display='none';
    }
  }
  setup();
  setInterval(setup, 800);
})();
