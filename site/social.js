const SERO_PUBLIC_HOST = ['sero-chat-b983e', 'web', 'app'].join('.');

function copyLink(text, btn) {
  navigator.clipboard.writeText(text);
  const old = btn.textContent;
  btn.textContent = 'Скопировано!';
  setTimeout(() => btn.textContent = old, 1500);
}

function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  if (overlay) overlay.style.display = 'none';
}

function escapeHtmlSafe(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatLastSeen(ts) {
  if (!ts) return 'был(а) недавно';
  const diff = Math.floor((Date.now() - Number(ts)) / 1000);
  if (diff < 60) return 'был(а) только что';
  if (diff < 3600) return 'был(а) ' + Math.floor(diff / 60) + ' мин. назад';
  const d = new Date(Number(ts));
  return 'был(а) в ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function calcUserRating(userObj) {
  const votesObj = (userObj && userObj.votes) ? userObj.votes : {};
  const list = Object.values(votesObj).sort((a, b) => (b.time || 0) - (a.time || 0));
  const count = list.length;
  let avg = 5.0;
  if (count > 0) {
    const sum = list.reduce((acc, v) => acc + (Number(v.score) || 5), 0);
    avg = Math.max(1.0, Math.min(5.0, sum / count));
  }
  const scoreStr = avg.toFixed(1);
  let status = '💎 Идеальная репутация', color = '#38bdf8';
  if (avg < 2.0) { status = '🚫 Низкий рейтинг'; color = '#ef4444'; }
  else if (avg < 3.0) { status = '⚠️ Спорная репутация'; color = '#f97316'; }
  else if (avg < 4.0) { status = '⚖️ Обычный уровень'; color = '#facc15'; }
  else if (avg < 4.8) { status = '✅ Надёжный собеседник'; color = '#4ade80'; }
  const fullStars = Math.round(avg);
  return {
    avg,
    scoreStr,
    count,
    status,
    color,
    starsVisual: '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars),
    votesList: list
  };
}

function renderReviewsListHtml(votesList){
if(!votesList||votesList.length===0)return "<div style=font-size:13px;color:#64748b;text-align:center;padding:10px>Отзывов пока нет</div>";
let html="<div style=max-height:155px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px>";
votesList.forEach(v=>{
const isGood=Number(v.score)>=4;
const badgeColor=isGood?"#4ade80":(Number(v.score)===3?"#facc15":"#f87171");
const d=v.time?new Date(v.time):null;
const dt=d?(d.toLocaleDateString("ru-RU",{day:"2-digit",month:"2-digit"})+" "+d.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})):"";
const au=(typeof allUsersMap!=="undefined"&&v.fromUser&&allUsersMap[v.fromUser])?allUsersMap[v.fromUser]:null;
const avaUrl=(au&&au.isImg&&au.ava)?au.ava:(v.fromAva||"");
const letter=escapeHtmlSafe((v.from||v.fromUser||"?")[0].toUpperCase());
const avaHtml=avaUrl?"<span style=display:inline-block;width:24px;height:24px;border-radius:50%;background-image:url("+avaUrl+");background-size:cover;background-position:center;flex-shrink:0;vertical-align:middle></span>":"<span style=display:inline-flex;width:24px;height:24px;border-radius:50%;background:#1e293b;color:#38bdf8;align-items:center;justify-content:center;font-weight:700;font-size:11px;flex-shrink:0>"+letter+"</span>";
const isAdminReview=v.fromUser==="admin_system";
const cardBorder=isAdminReview?"rgba(250,204,21,0.45)":"rgba(255,255,255,0.07)";
html+="<div style=background:rgba(15,23,42,0.75);border:1px solid "+cardBorder+";border-radius:10px;padding:9px 11px>";
html+="<div style=display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px>";
html+="<div style=display:flex;align-items:center;gap:8px;min-width:0>"+avaHtml+"<span style=font-size:12px;font-weight:700;color:#e2e8f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap>"+escapeHtmlSafe(v.from||v.fromUser||"Пользователь")+"</span></div>";
const lt=String.fromCharCode(60),gt=String.fromCharCode(62),mine=typeof myProfile!=="undefined"&&myProfile&&v.fromUser===myProfile.username;const acts=mine?" "+lt+"button type=button onclick=editUserReview("+Number(v.score)+",this) style=background:none;border:none;color:#38bdf8;cursor:pointer;font-size:11px;padding:0;margin-left:4px"+gt+"\u270f"+lt+"/button"+gt+lt+"button type=button onclick=deleteUserReview() style=background:none;border:none;color:#f87171;cursor:pointer;font-size:11px;padding:0;margin-left:4px"+gt+"\u{1F5D1}"+lt+"/button"+gt:"";html+=lt+"span style=font-size:11px;font-weight:700;color:"+badgeColor+";flex-shrink:0"+gt+Number(v.score)+" ★ "+lt+"span style=color:#64748b;font-weight:400"+gt+dt+lt+"/span"+gt+acts+lt+"/span"+gt+lt+"/div"+gt;
if(v.comment)html+="<div style=font-size:12px;color:#cbd5e1;line-height:1.35;padding-left:32px;word-break:break-word>"+escapeHtmlSafe(v.comment)+"</div>";
html+="</div>";
});
return html+"</div>";
}
function openMySettings(editMode) {
  const isEdit = Boolean(editMode);
  const isLarge = document.body.classList.contains('large-text');
  const link = 'https://' + SERO_PUBLIC_HOST + '/@' + myProfile.username;
  const role = typeof getUserRole === 'function' ? getUserRole(myProfile.username) : 'user';
  const isAdm = role === 'owner' || role === 'admin';
  const isMod = role === 'mod';

  const savedZaiKey = localStorage.getItem('sero_zai_key') || '';
  const savedSberKey = localStorage.getItem('sero_gigachat_key') || '';

  const rInfo = calcUserRating(allUsersMap[myProfile.username] || myProfile);
  const avaStyle = myProfile.isImg ? 'background-image:url(' + myProfile.ava + ');' : '';
  const avaInner = myProfile.isImg ? '' : '<span style="font-size:30px;">' + myProfile.ava + '</span>';

  let roleBadge = '';
  if (isAdm) roleBadge = '<span style="background:rgba(250,204,21,0.15); border:1px solid #facc15; color:#facc15; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🛡️ Админ sero</span>';
  else if (isMod) roleBadge = '<span style="background:rgba(56,189,248,0.15); border:1px solid #38bdf8; color:#38bdf8; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🔰 Модератор</span>';

  let editBlock = '';
  if (isEdit) {
    editBlock = '<div style="margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1); max-height:42vh; overflow-y:auto; padding-right:4px; text-align:left;">' +
      '<div style="font-size:12px; color:#94a3b8; margin-bottom:4px;">Основные данные</div>' +
      '<input type="text" id="setNick" class="auth-input" value="' + escapeHtmlSafe(myProfile.nick) + '" placeholder="Имя">' +
      '<input type="text" id="setUser" class="auth-input" value="' + escapeHtmlSafe(myProfile.username) + '" placeholder="Юзернейм">' +
      '<input type="text" id="setBio" class="auth-input" value="' + escapeHtmlSafe(myProfile.bio || '') + '" placeholder="О себе...">' +
      '<div style="font-size:12px; color:#38bdf8; font-weight:bold; margin:10px 0 6px;">🤖 Личные ключи API (BYOK — необязательно)</div>' +
      '<input type="password" id="setZaiKey" class="auth-input" value="' + escapeHtmlSafe(savedZaiKey) + '" placeholder="Личный Z.ai API Key (оставь пустым для общего)">' +
      '<input type="password" id="setSberKey" class="auth-input" value="' + escapeHtmlSafe(savedSberKey) + '" placeholder="Личный GigaChat Auth Key (Base64)">' +
      '<label style=\"display:flex; align-items:center; gap:8px; margin:10px 0 12px; cursor:pointer; font-size:14px;"><input type="checkbox" id="setLargeFont" ' + (isLarge ? 'checked' : '') + '> Увеличенный шрифт в чате</label>' +
      '<div style=\"display:flex; gap:10px;"><button class="start-btn" style="flex:1;" onclick="saveMySettings()">💾 Сохранить</button><button class="copy-btn" style="padding:0 16px;" onclick="openMySettings(false)">Отмена</button></div></div>';
  } else {
    let staffBtnHtml = '';
    if (isAdm) staffBtnHtml = '<button class="copy-btn" style="border-color:#facc15; color:#facc15; background:rgba(250,204,21,0.15); font-weight:bold;" onclick="openAdminPanel()">🛡️ Админ-панель</button>';
    else if (isMod) staffBtnHtml = '<button class="copy-btn" style="border-color:#38bdf8; color:#38bdf8; background:rgba(56,189,248,0.15); font-weight:bold;" onclick="openAdminPanel()">🔰 Панель модератора</button>';

    const keysStatus = (savedZaiKey || savedSberKey)
      ? '<span style="color:#4ade80;">● Свои API-ключи подключены</span>'
      : '<span style="color:#94a3b8;">○ Используются общие серверные ключи ИИ</span>';

    editBlock = '<div style="font-size:12px; margin-top:10px; padding:6px 10px; border-radius:8px; background:rgba(15,23,42,0.6); text-align:left;">' + keysStatus + '</div>' +
      '<div style=\"display:flex; gap:10px; margin-top:10px;"><button class="start-btn" style="flex:1;" onclick="openMySettings(true)">✏️ Редактировать и API-ключи</button>' + staffBtnHtml + '</div>';
  }

  const myMb=document.getElementById("modalBody");
const myBanner=myProfile.banner||(allUsersMap[myProfile.username]&&allUsersMap[myProfile.username].banner)||"";
const myBg=myBanner?"url("+myBanner+") center/cover no-repeat":"linear-gradient(135deg,#2563eb,#1d4ed8)";
const bUrl=myProfile.banner||(allUsersMap[myProfile.username]&&allUsersMap[myProfile.username].banner)||"";myMb.innerHTML="";const w=document.createElement("div");w.style.cssText="text-align:left";const hd=document.createElement("div");hd.style.cssText="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px";const h3=document.createElement("h3");h3.style.cssText="margin:0;font-size:16px";h3.textContent="Мой профиль";const cb=document.createElement("button");cb.style.cssText="background:none;border:none;color:inherit;font-size:20px;cursor:pointer";cb.textContent="×";cb.onclick=()=>document.getElementById("modalOverlay").style.display="none";hd.append(h3,cb);const card=document.createElement("div");card.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;overflow:hidden;background:rgba(15,23,42,0.55);margin-bottom:12px";const ban=document.createElement("div");ban.style.cssText="height:96px;width:100%;background:"+(bUrl?"url("+bUrl+") center/cover":"linear-gradient(135deg,#2563eb,#1d4ed8)");const body=document.createElement("div");body.style.cssText="padding:0 16px 16px";const top=document.createElement("div");top.style.cssText="display:flex;justify-content:space-between;align-items:flex-end;margin-top:-36px;margin-bottom:10px";const av=document.createElement("div");av.id="myProfAva";av.style.cursor="pointer";av.style.pointerEvents="auto";av.onclick=function(){if(typeof pickSeroProfileAvatar==="function")pickSeroProfileAvatar();};av.className="user-ava";av.style.cssText="width:72px;height:72px;border-radius:50%;border:4px solid #0f172a;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:26px;overflow:hidden;background:#1e293b;background-size:cover;background-position:center;flex-shrink:0";if(myProfile.isImg)av.style.backgroundImage="url("+myProfile.ava+")";else av.textContent=(myProfile.nick||myProfile.username||"?")[0].toUpperCase();const rb=document.createElement("div");rb.innerHTML=roleBadge;top.append(av,rb);const nk=document.createElement("div");nk.style.cssText="font-weight:700;font-size:18px";nk.textContent=myProfile.nick;const un=document.createElement("div");un.style.cssText="font-size:13px;color:#38bdf8;margin-top:2px";un.textContent="@"+myProfile.username;const bio=document.createElement("div");bio.style.cssText="font-size:13px;opacity:0.85;margin-top:8px";bio.textContent=myProfile.bio||"Нет описания";body.append(top,nk,un,bio);card.append(ban,body);const rt=document.createElement("div");rt.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;padding:12px 16px;background:rgba(15,23,42,0.55);margin-bottom:12px;display:flex;justify-content:space-between;align-items:center";const rtL=document.createElement("div");rtL.textContent="Рейтинг: "+rInfo.status;rtL.style.cssText="font-size:13px;font-weight:600;color:#38bdf8";const rtR=document.createElement("div");rtR.textContent=rInfo.scoreStr+" ★ ("+rInfo.count+")";rtR.style.cssText="font-size:15px;font-weight:700;color:#fbbf24";rt.append(rtL,rtR);const lk=document.createElement("div");lk.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border:1px solid rgba(148,163,184,0.18);border-radius:12px;background:rgba(15,23,42,0.55);margin-bottom:12px";const lks=document.createElement("span");lks.style.cssText="font-size:12px;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";lks.textContent=link;const lkb=document.createElement("button");lkb.style.cssText="padding:6px 12px;border-radius:8px;border:1px solid rgba(56,189,248,0.4);background:rgba(56,189,248,0.15);color:#38bdf8;font-size:12px;font-weight:600;cursor:pointer;flex-shrink:0";lkb.textContent="Копировать";lkb.onclick=function(){navigator.clipboard.writeText(link);this.textContent="Скопировано";};lk.append(lks,lkb);const eb=document.createElement("div");eb.innerHTML=editBlock;const mrc=document.createElement("div");mrc.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;padding:12px 16px;background:rgba(15,23,42,0.55);margin-bottom:12px";const mrt=document.createElement("div");mrt.style.cssText="font-size:12px;font-weight:600;margin-bottom:6px";mrt.textContent="\u041c\u043e\u0438 \u043e\u0442\u0437\u044b\u0432\u044b ("+rInfo.count+")";const mrl=document.createElement("div");mrl.style.cssText="max-height:130px;overflow-y:auto;font-size:12px";mrl.innerHTML=renderReviewsListHtml(rInfo.votesList);mrc.append(mrt,mrl);w.append(hd,card,rt,mrc,lk,eb);myMb.appendChild(w);document.getElementById("modalOverlay").style.display="flex";

document.getElementById("modalOverlay").style.display="flex";
}
function saveMySettings(){const o=myProfile.username,n=document.getElementById("setNick"),u=document.getElementById("setUser"),b=document.getElementById("setBio"),z=document.getElementById("setZaiKey"),s=document.getElementById("setSberKey"),lf=document.getElementById("setLargeFont");if(n&&n.value.trim())myProfile.nick=n.value.trim();const cl=typeof safeCleanUser==="function"?safeCleanUser:(v=>v.replace(/[^a-zA-Z0-9_]/g,"").toLowerCase());if(u&&cl(u.value))myProfile.username=cl(u.value);if(b)myProfile.bio=b.value.trim();if(z){const v=z.value.trim();if(v)localStorage.setItem("sero_zai_key",v);else localStorage.removeItem("sero_zai_key");}if(s){const v=s.value.trim();if(v)localStorage.setItem("sero_gigachat_key",v);else localStorage.removeItem("sero_gigachat_key");}if(lf)document.body.classList.toggle("large-text",lf.checked);localStorage.setItem("sero_profile",JSON.stringify(myProfile));if(db){db.ref("users/"+myProfile.username).update({nick:myProfile.nick,username:myProfile.username,bio:myProfile.bio||"",ava:myProfile.ava,isImg:Boolean(myProfile.isImg)});if(o&&o!==myProfile.username)db.ref("users/"+o).remove();}applyProfile();openMySettings(false);}
let curPV=5;function selectVoteStar(sc){curPV=sc;document.querySelectorAll(".vote-star").forEach(el=>{el.style.color=Number(el.getAttribute("data-v"))<=sc?"#fbbf24":"#475569";});}
function submitUserVote(tu){if(!myProfile||!db)return;const inp=document.getElementById("voteCommentInput"),vObj={score:curPV,comment:inp?inp.value.trim():"",from:myProfile.nick,fromUser:myProfile.username,time:Date.now()};if(!allUsersMap[tu])allUsersMap[tu]={username:tu,nick:tu};if(!allUsersMap[tu].votes)allUsersMap[tu].votes={};allUsersMap[tu].votes[myProfile.username]=vObj;db.ref("users/"+tu+"/votes/"+myProfile.username).set(vObj);openPartnerProfile(tu);}
async function openPartnerProfile(t){const u=allUsersMap[t];if(!u)return;window.curViewedPartner=u.username;const rInfo=calcUserRating(u),link="https://"+SERO_PUBLIC_HOST+"/@"+u.username,mb=document.getElementById("modalBody");mb.innerHTML="";const w=document.createElement("div");w.style.cssText="text-align:left";const hd=document.createElement("div");hd.style.cssText="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px";const h3=document.createElement("h3");h3.style.cssText="margin:0;font-size:16px";h3.textContent="Профиль пользователя";const cb=document.createElement("button");cb.style.cssText="background:none;border:none;color:inherit;font-size:20px;cursor:pointer";cb.textContent="×";cb.onclick=()=>document.getElementById("modalOverlay").style.display="none";hd.append(h3,cb);const card=document.createElement("div");card.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;overflow:hidden;background:rgba(15,23,42,0.55);margin-bottom:12px";const ban=document.createElement("div");ban.style.cssText="height:96px;width:100%;background:"+(u.banner?"url("+u.banner+") center/cover":"linear-gradient(135deg,#2563eb,#1d4ed8)");const body=document.createElement("div");body.style.cssText="padding:0 16px 16px";const top=document.createElement("div");top.style.cssText="display:flex;justify-content:space-between;align-items:flex-end;margin-top:-36px;margin-bottom:10px";const av=document.createElement("div");av.className="user-ava";av.style.cssText="width:72px;height:72px;border-radius:50%;border:4px solid #0f172a;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:26px;overflow:hidden;background:#1e293b;background-size:cover;background-position:center;flex-shrink:0";if(u.isImg)av.style.backgroundImage="url("+u.ava+")";else av.textContent=(u.nick||u.username||"?")[0].toUpperCase();const rCol=document.createElement("div");rCol.style.cssText="display:flex;flex-direction:column;align-items:flex-end;gap:4px";const st=document.createElement("span");st.style.cssText="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;background:rgba(38,38,24,0.85);border:1px solid rgba(250,204,21,0.55);color:#facc15;box-shadow:0 2px 6px rgba(0,0,0,0.35)";const isAdm=(typeof ADMIN_USERS!=="undefined"&&ADMIN_USERS.includes(u.username))||u.role==="admin";st.textContent=isAdm?"\u{1F6E1} \u0410\u0434\u043c\u0438\u043d sero":"\u{1F464} \u041f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044c";const onl=document.createElement("span");onl.style.cssText="font-size:11px;opacity:0.75";onl.textContent=u.online?"● в сети":(typeof formatLastSeen==="function"?formatLastSeen(u.lastSeen):"○ не в сети");rCol.append(st,onl);top.append(av,rCol);const nk=document.createElement("div");nk.style.cssText="font-weight:700;font-size:18px";nk.textContent=u.nick;const un=document.createElement("div");un.style.cssText="font-size:13px;color:#38bdf8;margin-top:2px";un.textContent="@"+u.username;const bio=document.createElement("div");bio.style.cssText="font-size:13px;opacity:0.85;margin-top:8px";bio.textContent=u.bio||"Нет описания";body.append(top,nk,un,bio);card.append(ban,body);const rtBox=document.createElement("div");rtBox.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;padding:12px 16px;background:rgba(15,23,42,0.55);margin-bottom:12px;display:flex;justify-content:space-between;align-items:center";const rtL=document.createElement("div");rtL.style.cssText="font-size:13px;font-weight:600;color:#38bdf8";rtL.textContent="Рейтинг: "+rInfo.status;const rtR=document.createElement("div");rtR.style.cssText="font-size:15px;font-weight:700;color:#fbbf24";rtR.textContent=rInfo.scoreStr+" ★ ("+rInfo.count+")";rtBox.append(rtL,rtR);const lk=document.createElement("div");lk.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border:1px solid rgba(148,163,184,0.18);border-radius:12px;background:rgba(15,23,42,0.55);margin-bottom:12px";const lks=document.createElement("span");lks.style.cssText="font-size:12px;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";lks.textContent=link;const lkb=document.createElement("button");lkb.style.cssText="padding:6px 12px;border-radius:8px;border:1px solid rgba(56,189,248,0.4);background:rgba(56,189,248,0.15);color:#38bdf8;font-size:12px;font-weight:600;cursor:pointer;flex-shrink:0";lkb.textContent="Копировать";lkb.onclick=function(){navigator.clipboard.writeText(link);this.textContent="Скопировано";};lk.append(lks,lkb);const btn=document.createElement("button");btn.style.cssText="width:100%;padding:11px;border-radius:10px;border:none;background:#0284c7;color:#fff;font-weight:700;font-size:14px;cursor:pointer";btn.textContent="Написать сообщение";btn.onclick=()=>{if(typeof startDM==="function")startDM(u.username);document.getElementById("modalOverlay").style.display="none";};w.append(hd,card,rtBox,lk,btn);const rc=document.createElement("div");rc.style.cssText="border:1px solid rgba(148,163,184,0.18);border-radius:14px;padding:12px 16px;background:rgba(15,23,42,0.55);margin-bottom:12px";const rt=document.createElement("div");rt.style.cssText="font-size:12px;font-weight:600;margin-bottom:8px";rt.textContent="\u041e\u0442\u0437\u044b\u0432\u044b ("+rInfo.count+")";rc.append(rt);if(myProfile&&myProfile.username!==u.username){const rfBox=document.createElement("div");rfBox.id="seroRevFormBox";rfBox.style.display=(u.votes&&u.votes[myProfile.username])?"none":"block";const sr=document.createElement("div");sr.style.cssText="display:flex;gap:6px;margin-bottom:8px";[1,2,3,4,5].forEach(n=>{const sp=document.createElement("span");sp.className="vote-star";sp.setAttribute("data-v",n);sp.textContent="\u2605";sp.style.cssText="cursor:pointer;font-size:20px;color:#fbbf24";sp.onclick=()=>selectVoteStar(n);sr.append(sp);});const fr=document.createElement("div");fr.style.cssText="display:flex;gap:6px;margin-bottom:8px";const inp=document.createElement("input");inp.id="voteCommentInput";inp.placeholder="\u041e\u0442\u0437\u044b\u0432...";inp.style.cssText="flex:1;min-width:0;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:rgba(15,23,42,0.85);color:#fff;font-size:12px";const sb=document.createElement("button");sb.textContent="\u041e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c";sb.style.cssText="padding:7px 12px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-size:12px;font-weight:600;cursor:pointer";sb.onclick=()=>submitUserVote(u.username);fr.append(inp,sb);rfBox.append(sr,fr);rc.append(rfBox);}const rl=document.createElement("div");rl.style.cssText="max-height:130px;overflow-y:auto;font-size:12px";rl.innerHTML=renderReviewsListHtml(rInfo.votesList);rc.append(rl);w.insertBefore(rc,lk);mb.appendChild(w);if(typeof selectVoteStar==="function")selectVoteStar(5);document.getElementById("modalOverlay").style.display="flex";}
function openChannelSettings() {
    const ch = channelsMap[currentRoom];
    if (!ch) return;
    const link = 'https://' + SERO_PUBLIC_HOST + '/@' + ch.username;
    if (!canWriteInChannel(ch)) {
        document.getElementById('modalBody').innerHTML =
            '<div style=\"display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
                '<h3 style="margin:0;">📢 ' + escapeHtmlSafe(ch.title) + (ch.verified ? ' ✅' : '') + '</h3>' +
                '<button onclick="closeModal()" style="background:none; border:none; color:inherit; font-size:18px; cursor:pointer;">✕</button>' +
            '</div>' +
            '<div style="margin-bottom:12px; font-size:14px; opacity:0.85;">' + escapeHtmlSafe(ch.desc || '') + '</div>' +
            '<div style=\"display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid rgba(255,255,255,0.1);">' +
                '<span style="font-size:13px; opacity:0.7;">' + link + '</span>' +
            '<button onclick="navigator.clipboard.writeText(\'' + link + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">Ссылка</button>' +
        '</div>';
    } else {
        document.getElementById('modalBody').innerHTML =
            '<div style=\"display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
                '<h3 style="margin:0;">⚙️ Настройки канала</h3>' +
                '<button onclick="closeModal()" style="background:none; border:none; color:inherit; font-size:18px; cursor:pointer;">✕</button>' +
            '</div>' +
            '<input type="text" id="editChTitle" value="' + escapeHtmlSafe(ch.title) + '" placeholder="Название канала" style="width:100%; box-sizing:border-box; padding:8px; border-radius:6px; border:1px solid #333; margin-bottom:8px;">' +
            '<input type="text" id="editChUser" value="' + escapeHtmlSafe(ch.username) + '" placeholder="Username канала" style="width:100%; box-sizing:border-box; padding:8px; border-radius:6px; border:1px solid #333; margin-bottom:8px;">' +
            '<textarea id="editChDesc" placeholder="Описание канала" style="width:100%; box-sizing:border-box; padding:8px; border-radius:6px; border:1px solid #333; min-height:60px; margin-bottom:10px;">' + escapeHtmlSafe(ch.desc || '') + '</textarea>' +
            '<div style=\"display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; font-size:13px;">' +
                '<span style="opacity:0.7;">' + link + '</span>' +
                '<button onclick="navigator.clipboard.writeText(\'' + link + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">Копировать</button>' +
            '</div>' +
            '<button onclick="saveChannelSettings(\'' + ch.id + '\')" style="width:100%; padding:10px; border-radius:8px; font-weight:bold; cursor:pointer;">Сохранить</button>';
    }
    document.getElementById('modalOverlay').style.display = 'flex';
}

function saveChannelSettings(id) {
    const ch = channelsMap[id];
    if (!ch) return;
    ch.title = document.getElementById('editChTitle').value.trim() || ch.title;
    const cleanFn = typeof safeCleanUser === 'function' ? safeCleanUser : (v => v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase());
    ch.username = cleanFn(document.getElementById('editChUser').value) || ch.username;
    ch.desc = document.getElementById('editChDesc').value.trim();
    if (db) db.ref('channels/' + id).update({ title: ch.title, username: ch.username, desc: ch.desc });
    renderSidebarLists();
    switchRoom(id);
    closeModal();
}

let adminTab = 'users';

function switchAdminTab(tab) {
    adminTab = tab;
    openAdminPanel();
}
function openAdminPanel() {
    const myRole = typeof getUserRole === 'function' ? getUserRole(myProfile.username) : 'user';
    const isAdm = myRole === 'owner' || myRole === 'admin';
    const isMod = myRole === 'mod';
    if (!isAdm && !isMod) return;

    const mergedUsers = Object.assign({}, allUsersMap || {});
    if (myProfile && myProfile.username) {
        mergedUsers[myProfile.username] = Object.assign({}, mergedUsers[myProfile.username] || {}, myProfile, {
            votes: (mergedUsers[myProfile.username] && mergedUsers[myProfile.username].votes) || {},
            role: (mergedUsers[myProfile.username] && mergedUsers[myProfile.username].role) || myRole
        });
    }
    const usersList = Object.values(mergedUsers);
    const chList = Object.values(channelsMap || {});
    let contentHtml = '';

    if (adminTab === 'users') {
        if (isAdm) {
            contentHtml += '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px; margin-bottom:12px;">' +
                '<div style="font-weight:bold; font-size:13px; margin-bottom:8px;">👑 Выдать права Админа или Модератора по @username</div>' +
                '<div style=\"display:flex; gap:6px;">' +
                    '<input type="text" id="admQuickRoleUser" placeholder="@username" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                    '<select id="admQuickRoleVal" style="padding:6px 8px; border-radius:6px; border:1px solid #333; background:#1e293b; color:#fff;">' +
                        '<option value="mod">🔰 Модератор</option>' +
                        '<option value="admin">🛡️ Админ</option>' +
                        '<option value="user">👤 Снять права</option>' +
                    '</select>' +
                    '<button onclick="adminAssignRoleByInput()" style="padding:6px 12px; border-radius:6px; font-weight:bold; cursor:pointer;">Выдать</button>' +
                '</div>' +
            '</div>';
        }

        usersList.forEach(u => {
            const rInfo = calcUserRating(u);
            const uSafe = escapeHtmlSafe(u.username);
            const uRole = typeof getUserRole === 'function' ? getUserRole(u.username) : 'user';
            const votesObj = u.votes || {};
            const voteKeys = Object.keys(votesObj);

            let roleTag = '';
            if (uRole === 'owner') roleTag = ' <span style="color:#f59e0b;">[👑 Создатель]</span>';
            else if (uRole === 'admin') roleTag = ' <span style="color:#3b82f6;">[🛡️ Админ]</span>';
            else if (uRole === 'mod') roleTag = ' <span style="color:#10b981;">[🔰 Модератор]</span>';

            let reviewsItemsHtml = '';
            if (voteKeys.length === 0) {
                reviewsItemsHtml = '<div style="opacity:0.5; font-size:12px;">Отзывов нет</div>';
            } else {
                voteKeys.forEach(vKey => {
                    const v = votesObj[vKey];
                    reviewsItemsHtml += '<div style=\"display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.2); padding:6px 8px; border-radius:6px; font-size:12px;">' +
                        '<span><b>' + escapeHtmlSafe(v.from || vKey) + '</b> (' + v.score + '★): ' + escapeHtmlSafe(v.comment || v.reason || '') + '</span>' +
                        '<button onclick="adminDeleteSingleReview(\'' + uSafe + '\', \'' + escapeHtmlSafe(vKey) + '\')" style="background:none; border:none; color:#ef4444; cursor:pointer; font-weight:bold;">✕</button>' +
                    '</div>';
                });
            }

            let adminOnlyControls = '';
            if (isAdm) {
                const roleSelectHtml = (
                    '<div style=\"display:flex; gap:6px; align-items:center; margin-top:8px;">' +
                        '<span style="font-size:12px; opacity:0.7;">Роль:</span>' +
                        '<select id="admRoleSel_' + uSafe + '" style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #333; background:#1e293b; color:#fff;">' +
                            '<option value="user" ' + (uRole === 'user' ? 'selected' : '') + '>👤 Пользователь</option>' +
                            '<option value="mod" ' + (uRole === 'mod' ? 'selected' : '') + '>🔰 Модератор</option>' +
                            '<option value="admin" ' + (uRole === 'admin' ? 'selected' : '') + '>🛡️ Админ</option>' +
                        '</select>' +
                        '<button onclick="adminSetUserRole(\'' + uSafe + '\')" style="padding:5px 10px; border-radius:6px; cursor:pointer;">Выдать</button>' +
                    '</div>'
                );

                adminOnlyControls =
                    '<div style="margin-top:8px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; gap:6px;">' +
                        roleSelectHtml +
                        '<div style=\"display:flex; gap:6px;">' +
                            '<input type="text" id="admNickInp_' + uSafe + '" value="' + escapeHtmlSafe(u.nick) + '" placeholder="Новый ник" style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                            '<button onclick="adminSaveUserNick(\'' + uSafe + '\')" style="padding:5px 10px; border-radius:6px; cursor:pointer;">Ник 💾</button>' +
                        '</div>' +
                        '<div style=\"display:flex; gap:6px;">' +
                            '<select id="admScore_' + uSafe + '" style="padding:5px 8px; border-radius:6px; border:1px solid #333; background:#1e293b; color:#fff;">' +
                                '<option value="5">5.0 ★</option>' +
                                '<option value="4">4.0 ★</option>' +
                                '<option value="3">3.0 ★</option>' +
                                '<option value="2">2.0 ★</option>' +
                                '<option value="1">1.0 ★</option>' +
                            '</select>' +
                            '<input type="text" id="admReason_' + uSafe + '" placeholder="Причина оценки..." style="flex:1; padding:5px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                            '<button onclick="adminForceRating(\'' + uSafe + '\')" style="padding:5px 10px; border-radius:6px; cursor:pointer;">Ок</button>' +
                        '</div>' +
                    '</div>';
            }

            const topBtns = isAdm ? (
                '<button onclick="adminResetVotes(\'' + uSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer; font-size:12px;">🔄 Сброс ★</button>' +
                (u.username !== myProfile.username && uRole !== 'owner' ? '<button onclick="adminDeleteUser(\'' + uSafe + '\')" style="padding:4px 8px; border-radius:6px; background:#ef4444; color:#fff; border:none; cursor:pointer; font-size:12px;">🗑</button>' : '')
            ) : '';

            contentHtml += '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px; margin-bottom:10px;">' +
                '<div style=\"display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                    '<div>' +
                        '<div style="font-weight:bold; font-size:15px;">' + escapeHtmlSafe(u.nick) + ' <span style="opacity:0.6; font-weight:normal;">@' + uSafe + '</span> ' + roleTag + '</div>' +
                        '<div style="font-size:13px; color:#fbbf24; margin-top:2px;">Рейтинг: ' + rInfo.scoreStr + ' ★ (отзывов: ' + rInfo.count + ')</div>' +
                    '</div>' +
                    '<div style=\"display:flex; gap:6px; flex-wrap:wrap;">' + topBtns + '</div>' +
                '</div>' +
                adminOnlyControls +
                '<details style="margin-top:10px; font-size:13px;">' +
                    '<summary style="cursor:pointer; opacity:0.8; user-select:none;">Отзывы о пользователе (' + voteKeys.length + ')</summary>' +
                    '<div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">' + reviewsItemsHtml + '</div>' +
                '</details>' +
            '</div>';
        });
    } else if (adminTab === 'channels') {
        chList.forEach(ch => {
            const chIdSafe = escapeHtmlSafe(ch.id);
            const isOff = ch.id === 'official';
            const ownerDisp = ch.ownerUser ? ('@' + ch.ownerUser) : (ch.owner || 'ADMIN');

            const adminChControls = isAdm ? (
                '<div style="margin-top:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08); display:flex; flex-direction:column; gap:8px;">' +
                    '<div style=\"display:flex; gap:6px;">' +
                        '<input type="text" id="admChTitle_' + chIdSafe + '" value="' + escapeHtmlSafe(ch.title) + '" placeholder="Название" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                        '<input type="text" id="admChUser_' + chIdSafe + '" value="' + escapeHtmlSafe(ch.username) + '" placeholder="username" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                        '<button onclick="adminSaveChannel(\'' + chIdSafe + '\')" style="padding:6px 10px; border-radius:6px; cursor:pointer;">💾</button>' +
                    '</div>' +
                    '<div style=\"display:flex; gap:6px; align-items:center;">' +
                        '<span style="font-size:12px; opacity:0.7;">Новый владелец:</span>' +
                        '<input type="text" id="admChOwner_' + chIdSafe + '" placeholder="@username" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                        '<button onclick="adminChangeChannelOwner(\'' + chIdSafe + '\')" style="padding:6px 10px; border-radius:6px; cursor:pointer;">Передать 👑</button>' +
                    '</div>' +
                '</div>'
            ) : '';

            const chTopBtns = isAdm ? (
                '<button onclick="adminToggleVerify(\'' + chIdSafe + '\', ' + (!ch.verified) + ')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">' + (ch.verified ? 'Снять ✅' : 'Выдать ✅') + '</button>' +
                '<button onclick="adminClearChannelPosts(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">🧹 Посты</button>' +
                (!isOff ? '<button onclick="adminDeleteChannel(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; background:#ef4444; color:#fff; border:none; cursor:pointer;">🗑</button>' : '')
            ) : (
                '<button onclick="adminClearChannelPosts(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">🧹 Очистить посты</button>'
            );

            contentHtml += '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px; margin-bottom:10px;">' +
                '<div style=\"display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                    '<div>' +
                        '<div style="font-weight:bold; font-size:15px;">' + escapeHtmlSafe(ch.title) + (ch.verified ? ' ✅' : '') + '</div>' +
                        '<div style="font-size:12px; opacity:0.7; margin-top:2px;">@' + escapeHtmlSafe(ch.username) + ' • Владелец: ' + escapeHtmlSafe(ownerDisp) + '</div>' +
                    '</div>' +
                    '<div style=\"display:flex; gap:6px; flex-wrap:wrap;">' + chTopBtns + '</div>' +
                '</div>' +
                adminChControls +
            '</div>';
        });
    } else if (isAdm) {
        contentHtml = '<div style=\"display:flex; flex-direction:column; gap:12px;">' +
            '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px;">' +
                '<div style="font-weight:bold; margin-bottom:8px;">🧹 Очистить переписку двух пользователей</div>' +
                '<div style=\"display:flex; gap:8px; margin-bottom:8px;">' +
                    '<input type="text" id="admDmUser1" placeholder="@user1" style="flex:1; padding:8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                    '<input type="text" id="admDmUser2" placeholder="@user2" style="flex:1; padding:8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                '</div>' +
                '<button onclick="adminWipeSpecificDM()" style="width:100%; padding:8px; border-radius:6px; background:#f59e0b; color:#000; font-weight:bold; border:none; cursor:pointer;">🗑️ Очистить переписку этих двоих</button>' +
            '</div>' +
            '<div style="background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:8px;">' +
                '<button onclick="adminWipeAllDMs()" style="width:100%; padding:10px; border-radius:6px; background:#ef4444; color:#fff; font-weight:bold; border:none; cursor:pointer;">💥 Очистить ВСЕ личные переписки в базе</button>' +
                '<button onclick="localStorage.clear(); location.reload();" style="width:100%; padding:10px; border-radius:6px; background:rgba(255,255,255,0.1); color:inherit; border:none; cursor:pointer;">🔄 Сбросить локальный кэш</button>' +
            '</div>' +
        '</div>';
    }
    const titlePanel = isAdm ? '🛡️ Админ-панель' : '🔰 Панель модератора';
    const sysTabBtn = isAdm
        ? '<button onclick="switchAdminTab(\'sys\')" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'sys' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">⚙️ База</button>'
        : '';

    document.getElementById('modalBody').innerHTML =
        '<div style=\"display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">' +
            '<h3 style="margin:0;">' + titlePanel + ' <span style="font-size:13px; opacity:0.6; font-weight:normal;">(@' + escapeHtmlSafe(myProfile.username) + ')</span></h3>' +
            '<button onclick="document.getElementById(\'modalOverlay\').style.display=\'none\'" style="background:none; border:none; color:inherit; font-size:18px; cursor:pointer;">✕</button>' +
        '</div>' +
        '<div style=\"display:flex; gap:6px; margin-bottom:14px;">' +
            '<button onclick="switchAdminTab(\'users\')" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'users' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">👥 Пользователи (' + usersList.length + ')</button>' +
            '<button onclick="switchAdminTab(\'channels\')" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'channels' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">📢 Каналы (' + chList.length + ')</button>' +
            sysTabBtn +
        '</div>' +
        '<div style="max-height:65vh; overflow-y:auto; padding-right:4px;">' + (contentHtml || '<div style="text-align:center; opacity:0.5; padding:20px;">Пусто</div>') + '</div>';

    document.getElementById('modalOverlay').style.display = 'flex';
}

async function adminAssignRoleByInput() {
    if (!isGlobalAdmin()) return;
    const uInp = document.getElementById('admQuickRoleUser');
    const rSel = document.getElementById('admQuickRoleVal');
    const rawInput = uInp ? uInp.value.trim().replace(/^@+/, '').toLowerCase() : '';
    const newRole = rSel ? rSel.value : 'mod';
    if (!rawInput) return;

    let targetKey = rawInput;
    if (db) {
        try {
            const snap = await db.ref('users').once('value');
            const usersData = snap.val() || {};
            const foundEntry = Object.entries(usersData).find(([k, v]) => {
                const kClean = k.replace(/^@+/, '').toLowerCase();
                const uClean = v && v.username ? String(v.username).replace(/^@+/, '').toLowerCase() : '';
                return kClean === rawInput || uClean === rawInput;
            });
            if (foundEntry) {
                targetKey = foundEntry.at(0);
                allUsersMap[rawInput] = Object.assign({}, foundEntry.at(1), { username: rawInput, role: newRole });
            }
        } catch (e) {
            console.error('Ошибка поиска юзера:', e);
        }
    }

    if (!allUsersMap[rawInput]) {
        allUsersMap[rawInput] = { username: rawInput, nick: rawInput, role: newRole };
    } else {
        allUsersMap[rawInput].role = newRole;
    }

    if (db) {
        await db.ref('users/' + targetKey).update({
            username: rawInput,
            nick: allUsersMap[rawInput].nick || rawInput,
            role: newRole
        });
    }

    if (uInp) uInp.value = '';
    openAdminPanel();
}

async function adminSetUserRole(targetUser) {
    if (!isGlobalAdmin()) return;
    const cleanTarget = String(targetUser || '').replace(/^@+/, '').toLowerCase();
    const sel = document.getElementById('admRoleSel_' + targetUser);
    const newRole = sel ? sel.value : 'user';

    if (!allUsersMap[cleanTarget]) {
        allUsersMap[cleanTarget] = { username: cleanTarget, nick: cleanTarget, role: newRole };
    } else {
        allUsersMap[cleanTarget].role = newRole;
    }

    if (db) {
        await db.ref('users/' + cleanTarget).update({
            username: cleanTarget,
            nick: allUsersMap[cleanTarget].nick || cleanTarget,
            role: newRole
        });
    }
    openAdminPanel();
}

function adminDeleteSingleReview(targetUser, voteKey) {
    if (typeof isStaffMember !== 'function' || !isStaffMember()) return;
    if (allUsersMap[targetUser] && allUsersMap[targetUser].votes) delete allUsersMap[targetUser].votes[voteKey];
    if (db) db.ref('users/' + targetUser + '/votes/' + voteKey).remove();
    openAdminPanel();
}

function adminForceRating(targetUser) {
    if (!isGlobalAdmin()) return;
    const sel = document.getElementById('admScore_' + targetUser);
    const reasonInp = document.getElementById('admReason_' + targetUser);
    const val = sel ? Number(sel.value) : 5;
    const customReason = (reasonInp && reasonInp.value.trim()) ? reasonInp.value.trim() : 'Официальная оценка администрации';
    const voteKey = 'admin_' + Date.now();
    const voteObj = { score: val, comment: customReason, from: '🛡️ Администрация sero', fromUser: 'admin_system', time: Date.now() };

    if (!allUsersMap[targetUser]) allUsersMap[targetUser] = { username: targetUser, nick: targetUser };
    if (!allUsersMap[targetUser].votes) allUsersMap[targetUser].votes = {};
    allUsersMap[targetUser].votes[voteKey] = voteObj;

    if (db) db.ref('users/' + targetUser + '/votes/' + voteKey).set(voteObj);
    openAdminPanel();
}

function adminSaveUserNick(targetUser) {
    if (!isGlobalAdmin()) return;
    const inp = document.getElementById('admNickInp_' + targetUser);
    const newNick = inp ? inp.value.trim() : '';
    if (!newNick) return;

    if (allUsersMap[targetUser]) allUsersMap[targetUser].nick = newNick;
    if (myProfile && myProfile.username === targetUser) {
        myProfile.nick = newNick;
        localStorage.setItem('sero_profile', JSON.stringify(myProfile));
        applyProfile();
    }

    if (db) db.ref('users/' + targetUser).update({ nick: newNick });
    openAdminPanel();
}

function adminToggleVerify(chId, state) {
    if (!isGlobalAdmin() || !channelsMap[chId]) return;
    channelsMap[chId].verified = state;
    if (db) db.ref('channels/' + chId).update({ verified: state });
    renderSidebarLists();
    openAdminPanel();
}

function adminSaveChannel(chId) {
    if (!isGlobalAdmin() || !channelsMap[chId]) return;
    const tEl = document.getElementById('admChTitle_' + chId);
    const uEl = document.getElementById('admChUser_' + chId);
    const newTitle = (tEl ? tEl.value.trim() : '') || channelsMap[chId].title;
    const cleanFn = typeof safeCleanUser === 'function' ? safeCleanUser : (v => v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase());
    const newUser = cleanFn(uEl ? uEl.value : '') || channelsMap[chId].username;

    channelsMap[chId].title = newTitle;
    channelsMap[chId].username = newUser;

    if (db) db.ref('channels/' + chId).update({ title: newTitle, username: newUser });
    renderSidebarLists();
    if (currentRoom === chId) switchRoom(chId);
    openAdminPanel();
}

function adminChangeChannelOwner(chId) {
    if (!isGlobalAdmin() || !channelsMap[chId]) return;
    const oEl = document.getElementById('admChOwner_' + chId);
    const raw = oEl ? oEl.value.trim().replace(/^@+/, '').toLowerCase() : '';
    if (!raw) return;

    const targetObj = allUsersMap[raw] || { nick: raw, username: raw };
    channelsMap[chId].ownerUser = raw;
    channelsMap[chId].owner = targetObj.nick || raw;

    if (db) db.ref('channels/' + chId).update({ ownerUser: raw, owner: channelsMap[chId].owner });
    openAdminPanel();
}

function adminClearChannelPosts(chId) {
    if (typeof isStaffMember !== 'function' || !isStaffMember()) return;
    channelPosts[chId] = [];
    localStorage.setItem('sero_ch_cache', JSON.stringify(channelPosts));
    if (db) db.ref('posts/' + chId).remove();
    if (currentRoom === chId) renderCurrentRoom();
    openAdminPanel();
}

function adminDeleteChannel(chId) {
    if (!isGlobalAdmin() || chId === 'official') return;
    delete channelsMap[chId];
    delete channelPosts[chId];
    if (db) {
        db.ref('channels/' + chId).remove();
        db.ref('posts/' + chId).remove();
    }
    renderSidebarLists();
    if (currentRoom === chId) switchRoom('ai');
    openAdminPanel();
}

function adminResetVotes(uName) {
    if (!isGlobalAdmin()) return;
    if (allUsersMap[uName]) delete allUsersMap[uName].votes;
    if (db) db.ref('users/' + uName + '/votes').remove();
    openAdminPanel();
}

function adminDeleteUser(uName) {
    if (!isGlobalAdmin() || uName === myProfile.username) return;
    delete allUsersMap[uName];
    if (db) db.ref('users/' + uName).remove();
    openAdminPanel();
}

function adminWipeSpecificDM() {
    if (!isGlobalAdmin()) return;
    const u1El = document.getElementById('admDmUser1');
    const u2El = document.getElementById('admDmUser2');
    const u1 = u1El ? u1El.value.trim().replace(/^@+/, '').toLowerCase() : '';
    const u2 = u2El ? u2El.value.trim().replace(/^@+/, '').toLowerCase() : '';
    if (!u1 || !u2) return;

    const dmKey = getDmKey(u1, u2);
    delete dmHistory[dmKey];
    localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));
    if (db) db.ref('dms/' + dmKey).remove();

    if (currentRoom === 'dm_' + u1 || currentRoom === 'dm_' + u2) renderCurrentRoom();
    if (u1El) u1El.value = '';
    if (u2El) u2El.value = '';
    openAdminPanel();
}

function adminWipeAllDMs() {
    if (!isGlobalAdmin()) return;
    dmHistory = {};
    localStorage.removeItem('sero_dm_cache');
    if (db) db.ref('dms').remove();
    if (currentRoom.startsWith('dm_')) renderCurrentRoom();
    openAdminPanel();
}
const adminSaveChannelInfo = adminSaveChannel;
const adminToggleChannelVerify = (chId) => channelsMap[chId] && adminToggleVerify(chId, !channelsMap[chId].verified);
const adminClearDmBetween = adminWipeSpecificDM;
const adminClearAllDms = adminWipeAllDMs;

function handleSeroEntityClick(rawTarget) {
    const clean = String(rawTarget || '')
        .replace(/^https?:\/\//i, '')
        .replace(/^sero:\/\//i, '')
        .replace(/^(?:sero-chat-b983e\.web\.app|sero\.me)\/@?/i, '')
        .replace(/^@+/, '')
        .replace(/[\/.,!?;:)\]]+$/, '')
        .toLowerCase();
    if (!clean || clean === 'open') return;
    const chEntry = Object.values(channelsMap || {}).find(function(c) {
        return c && String(c.username || '').toLowerCase() === clean;
    });
    if (chEntry) {
        closeModal();
        if (typeof switchRoom === 'function') switchRoom(chEntry.id);
        return;
    }
    if (typeof myProfile !== 'undefined' && myProfile && myProfile.username === clean) {
        openMySettings(false);
    } else {
        openPartnerProfile(clean);
    }
}

function openExternalUrlSafe(urlStr) {
    let finalUrl = String(urlStr || '').trim();
    if (!finalUrl) return;
    if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = 'https://' + finalUrl;
    }
    try {
        const electron = require('electron');
        if (electron && electron.shell && typeof electron.shell.openExternal === 'function') {
            electron.shell.openExternal(finalUrl);
            return;
        }
    } catch (e) {}
    window.open(finalUrl, '_blank', 'noopener,noreferrer');
}

function linkifyMessageElement(containerEl) {
    if (!containerEl) return;
    const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
        const parentTag = node.parentElement ? node.parentElement.tagName : '';
        if (parentTag !== 'A' && parentTag !== 'BUTTON' && parentTag !== 'CODE' && parentTag !== 'PRE') {
            textNodes.push(node);
        }
    }
    const combinedRx = /((?:https?:\/\/)?(?:sero-chat-b983e\.web\.app|sero\.me)\/@[a-zA-Z0-9_]+|https?:\/\/[^\s<>"{}|\\^`\[\]]+|(?:^|[\s(])@[a-zA-Z0-9_]{2,32})/gi;
    textNodes.forEach(function(textNode) {
        const val = textNode.nodeValue;
        if (!val || !combinedRx.test(val)) return;
        combinedRx.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let lastIdx = 0;
        let match;
        while ((match = combinedRx.exec(val)) !== null) {
            let fullMatch = match.at(0);
            let matchStart = match.index;
            if (fullMatch.startsWith(' ') || fullMatch.startsWith('\n') || fullMatch.startsWith('(')) {
                frag.appendChild(document.createTextNode(fullMatch.charAt(0)));
                fullMatch = fullMatch.slice(1);
                matchStart += 1;
            }
            if (matchStart > lastIdx) {
                frag.appendChild(document.createTextNode(val.slice(lastIdx, matchStart)));
            }
            const isInternal = /^(?:https?:\/\/)?(?:sero-chat-b983e\.web\.app|sero\.me)\/@/i.test(fullMatch) || fullMatch.startsWith('@');
            const linkEl = document.createElement('a');
            linkEl.textContent = fullMatch;
            linkEl.href = '#';
            if (isInternal) {
                linkEl.className = 'sero-link sero-internal-link';
                linkEl.title = 'Открыть в sero: ' + fullMatch;
                linkEl.onclick = function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSeroEntityClick(fullMatch);
                };
            } else {
                linkEl.className = 'sero-link sero-ext-link';
                linkEl.title = 'Открыть в браузере: ' + fullMatch;
                linkEl.onclick = function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    openExternalUrlSafe(fullMatch);
                };
            }
            frag.appendChild(linkEl);
            lastIdx = matchStart + fullMatch.length;
        }
        if (lastIdx < val.length) {
            frag.appendChild(document.createTextNode(val.slice(lastIdx)));
        }
        textNode.parentNode.replaceChild(frag, textNode);
    });
}

window.openMySettings = openMySettings;
window.saveMySettings = saveMySettings;
window.openPartnerProfile = openPartnerProfile;
window.handleSeroEntityClick = handleSeroEntityClick;
window.openExternalUrlSafe = openExternalUrlSafe;
window.linkifyMessageElement = linkifyMessageElement;

window.addEventListener('DOMContentLoaded', function() {
    const nickEl = document.getElementById('myNick');
    const avaEl = document.getElementById('myAva');
    const userEl = document.getElementById('myUserLabel');
    [nickEl, avaEl, userEl].forEach(function(el) {
        if (el && el.parentElement) {
            el.style.cursor = 'pointer';
            el.title = 'Открыть настройки профиля';
            el.addEventListener('click', function(e) {
                e.stopPropagation();
                openMySettings(false);
            });
        }
    });
    if (typeof window.appendMessage === 'function') {
        const prevAppend = window.appendMessage;
        window.appendMessage = function(data, isPost, skipScroll) {
            prevAppend(data, isPost, skipScroll);
            if (typeof currentRoom !== 'undefined' && currentRoom === 'ai') return;
            const chatEl = document.getElementById('chat');
            const lastRow = chatEl ? chatEl.lastElementChild : null;
            if (lastRow) {
                linkifyMessageElement(lastRow);
            }
        };
    }
    // Обработка прямого перехода в веб-версии по пути /@username
    if (window.location && window.location.pathname && window.location.pathname.length > 1) {
        const pathTarget = window.location.pathname.replace(/^\/+/, '');
        if (pathTarget.startsWith('@')) {
            setTimeout(function() {
                handleSeroEntityClick(pathTarget);
            }, 900);
        }
    }
});

try {
    const { ipcRenderer } = require('electron');
    if (ipcRenderer) {
        ipcRenderer.on('sero-deep-link', function(event, rawUrl) {
            handleSeroEntityClick(rawUrl);
        });
    }
} catch (e) {}
if(typeof enhanceNativeSocialProfile==="function")enhanceNativeSocialProfile();

window.editUserReview=function(s,t){const b=document.getElementById("seroRevFormBox");if(b)b.style.display="block";if(typeof selectVoteStar==="function")selectVoteStar(s);const i=document.getElementById("voteCommentInput");if(i){i.value=t||"";i.focus();}};
window.editUserReview=function(s,btn){const b=document.getElementById("seroRevFormBox");if(b)b.style.display="block";if(typeof selectVoteStar==="function")selectVoteStar(s);const c=btn.closest("div").nextSibling;const i=document.getElementById("voteCommentInput");if(i){i.value=c?c.textContent:"";i.focus();}};
window.deleteUserReview=function(){const tu=window.curViewedPartner;if(!tu||!myProfile||!db)return;if(allUsersMap[tu]&&allUsersMap[tu].votes)delete allUsersMap[tu].votes[myProfile.username];db.ref("users/"+tu+"/votes/"+myProfile.username).remove();openPartnerProfile(tu);};