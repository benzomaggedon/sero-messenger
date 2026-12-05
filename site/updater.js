(function(){
  const APP_SHELL_VERSION = '1.0.1';
  function isNewer(v1, v2){
    const a=String(v1).split('.').map(Number), b=String(v2).split('.').map(Number);
    for(let i=0;i<Math.max(a.length,b.length);i++){ if((a[i]||0)>(b[i]||0)) return true; if((a[i]||0)<(b[i]||0)) return false; }
    return false;
  }
  function getPlatform(){
    const ua = navigator.userAgent.toLowerCase();
    if(ua.includes('electron')) return 'win';
    if(ua.includes('android')) return 'android';
    return 'web';
  }
  function showUpdateBanner(ver, url, notes){
    if(document.getElementById('seroUpdateBanner')) return;
    const el = document.createElement('div');
    el.id = 'seroUpdateBanner';
    el.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:99999;background:#1e1f22;color:#fff;border:1px solid #5865f2;border-radius:12px;padding:14px 16px;box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:320px;font-family:sans-serif;font-size:13px;';
    el.innerHTML = '<div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#fff;">Доступна версия ' + ver + '</div>' +
      (notes ? '<div style="color:#b5bac1;margin-bottom:10px;line-height:1.35;">' + notes + '</div>' : '') +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '<button id="seroUpdClose" style="background:transparent;border:1px solid #4e5058;color:#b5bac1;padding:6px 10px;border-radius:8px;cursor:pointer;">Позже</button>' +
      '<button id="seroUpdBtn" style="background:#5865f2;border:none;color:#fff;font-weight:600;padding:6px 12px;border-radius:8px;cursor:pointer;">Обновить</button>' +
      '</div>';
    document.body.appendChild(el);
    document.getElementById('seroUpdClose').onclick = () => el.remove();
    document.getElementById('seroUpdBtn').onclick = () => { window.open(url, '_blank'); };
  }
  function initUpdater(){
    const platform = getPlatform();
    if(platform === 'web') return;
    if(typeof firebase === 'undefined' || !firebase.database) { setTimeout(initUpdater, 1500); return; }
    firebase.database().ref('app_update').on('value', snap => {
      const data = snap.val();
      if(!data || !data.version) return;
      const targetUrl = platform === 'win' ? data.win_url : data.android_url;
      if(targetUrl && isNewer(data.version, APP_SHELL_VERSION)){
        showUpdateBanner(data.version, targetUrl, data.notes || '');
      }
    });
  }
  window.addEventListener('load', () => setTimeout(initUpdater, 2000));
})();
