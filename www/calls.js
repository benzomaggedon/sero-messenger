(function(){
  var pc,ls,ss,cs,ref,ic,mute=0,cam=0,scr=0;
  var dom='stun'+String.fromCharCode(58)+'stun.l.'+String.fromCharCode(103,111,111,103,108,101)+'.com'+String.fromCharCode(58)+'19302';
  var cfg={iceServers:[{urls:dom}]};
  function ui(){
    var h=document.querySelector('.header'); if(!h) return;
    var b=document.getElementById('seroVoiceCallBtn');
    if(!b){ b=document.createElement('button'); b.id='seroVoiceCallBtn'; b.textContent='📞 Голосовой чат'; b.onclick=call; b.style.marginLeft='auto'; h.appendChild(b); }
    var dm=0;
    if(typeof currentRoom==='string'){ if(currentRoom.indexOf('dm_')===0) dm=1; }
    var s=document.getElementById('roomSub');
    if(s){ if(s.textContent.indexOf('@')===0){ if(s.textContent.indexOf('участник')===-1) dm=1; } }
    b.style.display=dm ? 'inline-flex' : 'none';
  }
  function setUserCard(uname, nameElId, phElId){
    var ne=document.getElementById(nameElId), pe=document.getElementById(phElId);
    if(!ne) return; if(!pe) return;
    ne.textContent=uname;
    if(typeof db!=='undefined'){
      if(db){
        if(uname){
          db.ref('users/'+uname).once('value').then(function(snap){
            var u=snap.val(); if(!u) return;
            var disp=u.name ? u.name : uname;
            ne.textContent=disp;
            var pic=u.avatar ? u.avatar : (u.photo ? u.photo : (u.avatarUrl ? u.avatarUrl : (u.img ? u.img : '')));
            if(pic){
              pe.innerHTML='<img class="sero-call-av" src="'+pic+'">';
            } else if(typeof window.renderUserAvatarHtml==='function'){
              pe.innerHTML=window.renderUserAvatarHtml(u, 68);
            } else {
              pe.innerHTML='<div class="sero-call-av">'+disp[0].toUpperCase()+'</div>';
            }
          }).catch(function(){});
        }
      }
    }
  }
  function ov(){
    var o=document.getElementById('seroCallOverlay'); if(o) return o;
    var h=document.querySelector('.header'), p=h?h.parentNode:document.body;
    o=document.createElement('div'); o.id='seroCallOverlay';
    o.innerHTML='<div class="sero-call-grid"><div class="sero-call-card" id="seroLocalCard"><video id="seroLocalVideo" autoplay muted playsinline style="display:none"></video><div id="seroLocalPh"><div class="sero-call-av">Я</div></div><div class="sero-call-name" id="seroLocalName">Вы</div></div><div class="sero-call-card" id="seroRemoteCard"><video id="seroRemoteVideo" autoplay playsinline style="display:none"></video><div id="seroRemotePh"><div class="sero-call-av">?</div></div><div class="sero-call-name" id="seroRemoteName">Собеседник</div></div></div><div class="sero-call-controls"><button class="sero-cbtn" id="btnCallMic" title="Микрофон" onclick="window._seroToggleMic()">🎤</button><button class="sero-cbtn" id="btnCallScreen" title="Демка экрана" onclick="window._seroToggleScreen()">🖥️</button><button class="sero-cbtn" id="btnCallCam" title="Камера" onclick="window._seroToggleCam()">📹</button><button class="sero-cbtn hangup" title="Отключиться" onclick="window._seroEndCall()">📞</button></div>';
    if(h) p.insertBefore(o,h.nextSibling); else p.prepend(o);
    document.getElementById('seroRemoteVideo').onclick=function(){ document.getElementById('seroRemoteCard').classList.toggle('wide'); };
    document.getElementById('seroLocalVideo').onclick=function(){ document.getElementById('seroLocalCard').classList.toggle('wide'); };
    return o;
  }
  async function renegotiate(){
    if(!pc) return; if(!ref) return;
    var off=await pc.createOffer();
    await pc.setLocalDescription(off);
    await ref.update({reoffer:{type:off.type,sdp:off.sdp,by:ic?'caller':'callee',ts:Date.now()}});
  }
  async function boostVideoQuality(){
    if(!pc) return;
    var senders=pc.getSenders();
    for(var i=0;i<senders.length;i++){
      if(senders[i].track){
        if(senders[i].track.kind==='video'){
          try{
            var params=senders[i].getParameters();
            if(!params.encodings) params.encodings=[{}];
            params.encodings[0].maxBitrate=6000000;
            params.encodings[0].maxFramerate=60;
            await senders[i].setParameters(params);
          }catch(e){}
        }
      }
    }
  }
  async function peer(k,toUser){
    ov().classList.add('active');
    var me=(typeof myProfile==='object'? (myProfile?myProfile.username:'') : '');
    setUserCard(me, 'seroLocalName', 'seroLocalPh');
    setUserCard(toUser, 'seroRemoteName', 'seroRemotePh');
    pc=new RTCPeerConnection(cfg);
    try{ ls=await navigator.mediaDevices.getUserMedia({audio:true}); ls.getTracks().forEach(function(t){ pc.addTrack(t,ls); }); }catch(e){}
    try{ pc.addTransceiver('video', {direction:'sendrecv'}); }catch(e){}
    pc.ontrack=function(ev){
      var st=(ev.streams ? ev.streams[0] : null) ? ev.streams[0] : new MediaStream([ev.track]);
      var v=document.getElementById('seroRemoteVideo'), ph=document.getElementById('seroRemotePh');
      v.srcObject=st;
      if(ev.track.kind==='video'){
        v.style.display='block'; ph.style.display='none';
        document.getElementById('seroRemoteCard').classList.add('wide');
        v.play().catch(function(){});
        ev.track.onmute=function(){ v.style.display='none'; ph.style.display='block'; document.getElementById('seroRemoteCard').classList.remove('wide'); };
        ev.track.onunmute=function(){ v.style.display='block'; ph.style.display='none'; document.getElementById('seroRemoteCard').classList.add('wide'); v.play().catch(function(){}); };
        ev.track.onended=function(){ v.style.display='none'; ph.style.display='block'; document.getElementById('seroRemoteCard').classList.remove('wide'); };
      } else {
        v.play().catch(function(){});
      }
    };
    ref=db.ref('voice_calls/'+k);
    pc.onicecandidate=function(ev){ if(ev.candidate) ref.child(ic?'callerCandidates':'calleeCandidates').push(ev.candidate.toJSON()); };
    ref.child('status').on('value',function(s){ if(s.val()==='ended') end(0); });
    ref.child('reoffer').on('value',async function(s){
      var ro=s.val(); if(!ro) return; if(!pc) return;
      if((ic ? ro.by==='callee' : ro.by==='caller')){
        await pc.setRemoteDescription(new RTCSessionDescription({type:ro.type,sdp:ro.sdp}));
        var ans=await pc.createAnswer(); await pc.setLocalDescription(ans);
        await ref.update({reanswer:{type:ans.type,sdp:ans.sdp,ts:Date.now()}});
      }
    });
    ref.child('reanswer').on('value',async function(s){
      var ra=s.val(); if(!ra) return; if(!pc) return;
      if(pc.signalingState==='have-local-offer'){ await pc.setRemoteDescription(new RTCSessionDescription({type:ra.type,sdp:ra.sdp})); }
    });
  }
  async function call(){
    try{
      var r=(typeof currentRoom==='string')?currentRoom:'';
      if(r.indexOf('dm_')!==0){ var s=document.getElementById('roomSub'); if(s){ if(s.textContent.indexOf('@')===0) r='dm_'+s.textContent.split(' ')[0].replace('@',''); } }
      var me=(typeof myProfile==='object'?(myProfile?myProfile.username:''):'');
      var to=r.replace('dm_',''); if(!me) return; if(!to) return;
      ic=1; var rk=[me,to].sort().join('_'); await db.ref('voice_calls/'+rk).remove(); await peer(rk,to);
      var off=await pc.createOffer(); await pc.setLocalDescription(off);
      await ref.set({caller:me,callee:to,status:'ringing',offer:{type:off.type,sdp:off.sdp}});
      ref.child('answer').on('value',async function(s){ var a=s.val(); if(a){ if(!pc.currentRemoteDescription) await pc.setRemoteDescription(new RTCSessionDescription(a)); } });
      ref.child('calleeCandidates').on('child_added',function(s){ if(pc) pc.addIceCandidate(new RTCIceCandidate(s.val())).catch(function(){}); });
    }catch(e){ alert(e.message); }
  }
  async function ans(k,d){
    var x=document.getElementById('seroIncomingCall'); if(x) x.remove();
    ic=0; if(typeof switchRoom==='function') switchRoom('dm_'+d.caller);
    await peer(k,d.caller); await pc.setRemoteDescription(new RTCSessionDescription(d.offer));
    var a=await pc.createAnswer(); await pc.setLocalDescription(a);
    await ref.update({status:'connected',answer:{type:a.type,sdp:a.sdp}});
    ref.child('callerCandidates').on('child_added',function(s){ if(pc) pc.addIceCandidate(new RTCIceCandidate(s.val())).catch(function(){}); });
  }
  function end(n){
    if(n){ if(ref) ref.update({status:'ended'}).catch(function(){}); }
    if(ref) ref.off();
    if(ls){ls.getTracks().forEach(function(t){t.stop();});ls=null;}
    if(ss){ss.getTracks().forEach(function(t){t.stop();});ss=null;}
    if(cs){cs.getTracks().forEach(function(t){t.stop();});cs=null;}
    if(pc){pc.close();pc=null;}
    mute=0;cam=0;scr=0;
    var o=document.getElementById('seroCallOverlay'); if(o) o.classList.remove('active');
  }
  window._seroEndCall=function(){ end(1); };
  window._seroToggleMic=function(){
    if(!ls) return; mute=!mute; ls.getAudioTracks().forEach(function(t){t.enabled=!mute; });
    var b=document.getElementById('btnCallMic'); if(b){ b.classList.toggle('muted',mute); b.textContent=mute?'🔇':'🎤'; }
  };
  function pickElectronSource(){
    return new Promise(async function(resolve){
      try{
        var req=(typeof window.require==='function')?window.require:null;
        if(!req){ resolve(true); return; }
        var ipc=req('electron').ipcRenderer;
        var list=await ipc.invoke('sero-get-sources');
        var m=document.createElement('div'); m.id='seroSourceModal';
        var html='<div class="sero-src-box"><div style="display:flex;justify-content:space-between;align-items:center;"><b>Выберите экран или окно (60 FPS)</b><button id="srcCancel" style="background:#da373c;border:none;color:#fff;padding:5px 10px;border-radius:8px;cursor:pointer;">Отмена</button></div><div class="sero-src-grid">';
        for(var i=0;i<list.length;i++){ html+='<div class="sero-src-item" data-sid="'+list[i].id+'"><img src="'+list[i].thumb+'"><div>'+list[i].name+'</div></div>'; }
        html+='</div></div>'; m.innerHTML=html; document.body.appendChild(m);
        document.getElementById('srcCancel').onclick=function(){ m.remove(); resolve(false); };
        m.querySelectorAll('.sero-src-item').forEach(function(el){ el.onclick=function(){ ipc.send('sero-pick-source', el.getAttribute('data-sid')); m.remove(); resolve(true); }; });
      }catch(e){ resolve(true); }
    });
  }
  async function attachVideoTrack(stream){
    var tr=stream.getVideoTracks()[0];
    var trs=pc.getTransceivers ? pc.getTransceivers() : [];
    var vt=trs.find(function(x){ return x.receiver ? (x.receiver.track ? x.receiver.track.kind==='video' : false) : false; });
    if(vt){ await vt.sender.replaceTrack(tr); } else { pc.addTrack(tr,stream); }
    await renegotiate();
    await boostVideoQuality();
  }
  window._seroToggleScreen=async function(){
    if(!pc) return; var b=document.getElementById('btnCallScreen'), v=document.getElementById('seroLocalVideo'), ph=document.getElementById('seroLocalPh');
    if(!scr){
      var ok=await pickElectronSource(); if(!ok) return;
      try{
        ss=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60,max:60}},audio:true});
        await attachVideoTrack(ss);
        v.srcObject=ss; v.style.display='block'; ph.style.display='none'; v.play().catch(function(){});
        document.getElementById('seroLocalCard').classList.add('wide'); scr=1; if(b) b.classList.add('active');
        ss.getVideoTracks()[0].onended=function(){ if(scr) window._seroToggleScreen(); };
      }catch(e){ alert('Не удалось запустить демку'); }
    } else {
      if(ss){ ss.getTracks().forEach(function(t){t.stop();}); ss=null; }
      v.srcObject=null; v.style.display='none'; ph.style.display='block';
      document.getElementById('seroLocalCard').classList.remove('wide'); scr=0; if(b) b.classList.remove('active');
    }
  };
  window._seroToggleCam=async function(){
    if(!pc) return; var b=document.getElementById('btnCallCam'), v=document.getElementById('seroLocalVideo'), ph=document.getElementById('seroLocalPh');
    if(!cam){
      try{
        cs=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}});
        await attachVideoTrack(cs);
        v.srcObject=cs; v.style.display='block'; ph.style.display='none'; v.play().catch(function(){}); cam=1; if(b) b.classList.add('active');
      }catch(e){ alert('Камера не найдена или нет разрешения'); }
    } else {
      if(cs){ cs.getTracks().forEach(function(t){t.stop();}); cs=null; }
      v.srcObject=null; v.style.display='none'; ph.style.display='block'; cam=0; if(b) b.classList.remove('active');
    }
  };
  function inc(){
    if(typeof db==='undefined'){ setTimeout(inc,1500); return; } if(!db){ setTimeout(inc,1500); return; }
    if(typeof myProfile!=='object'){ setTimeout(inc,1500); return; } if(!myProfile){ setTimeout(inc,1500); return; } if(!myProfile.username){ setTimeout(inc,1500); return; }
    var me=myProfile.username;
    db.ref('voice_calls').on('value',function(snap){
      var all=snap.val()||{}, f=null;
      Object.keys(all).forEach(function(k){ var c=all[k]; if(c){ if(c.callee===me){ if(c.status==='ringing') f={k:k,d:c}; } } });
      var old=document.getElementById('seroIncomingCall');
      if(!f){ if(old) old.remove(); return; }
      if(old) return; if(pc) return;
      var box=document.createElement('div'); box.id='seroIncomingCall';
      box.innerHTML='<div style="font-size:24px">📞</div><div><b>Входящий звонок</b><br><small>'+f.d.caller+'</small></div><button id="incAcc" style="background:#23a55a;border:none;color:#fff;padding:6px 12px;border-radius:8px">Принять</button><button id="incDec" style="background:#da373c;border:none;color:#fff;padding:6px 12px;border-radius:8px">Сбросить</button>';
      document.body.appendChild(box);
      document.getElementById('incAcc').onclick=function(){ ans(f.k,f.d); };
      document.getElementById('incDec').onclick=function(){ db.ref('voice_calls/'+f.k).update({status:'ended'}); box.remove(); };
    });
  }
  ui(); setInterval(ui,1000); inc();
})();
