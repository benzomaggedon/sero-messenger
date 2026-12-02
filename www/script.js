const ADMIN_USERNAMES = ["benzo", "creator", "morda"];

const firebaseConfig = {
  apiKey: "AIzaSyDb9-EuDxR59nxdwV-AlCjeHRF0Awpm9NM",
  authDomain: "sero-chat-b983e.firebaseapp.com",
  databaseURL: "https://sero-chat-b983e-default-rtdb.firebaseio.com",
  projectId: "sero-chat-b983e",
  storageBucket: "sero-chat-b983e.firebasestorage.app",
  messagingSenderId: "896088424661",
  appId: "1:896088424661:web:be1e7a1f1666b59359225c"
};

let db = null;
try {
  if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    db = firebase.database();
  }
} catch (e) {
  console.error("Firebase init error:", e);
}

let myProfile = JSON.parse(localStorage.getItem('sero_profile')) || null;
let tempProfile = { nick: 'Создатель', username: 'creator', bio: '', ava: '', isImg: false };
let currentRoom = 'ai';
let isSubscribedOfficial = localStorage.getItem('sero_official_sub') !== 'false';
let hiddenChannels = JSON.parse(localStorage.getItem('sero_hidden_ch')) || [];
let activeDMs = JSON.parse(localStorage.getItem('sero_dms')) || [];
let allUsersMap = {};
let dmHistory = JSON.parse(localStorage.getItem('sero_dm_cache')) || {};
let channelPosts = JSON.parse(localStorage.getItem('sero_ch_cache')) || {};
let subscribedDMs = {};
let typingTimer = null;
let typingRef = null;
let editingMsgKey = null;
const lastMsgCount = {};

let channelsMap = {
  official: { id: 'official', title: 'Sero', username: 'sero', desc: 'Официальный канал sero', owner: 'ADMIN', verified: true }
};

if (localStorage.getItem('sero_large_text') === 'true') document.body.classList.add('large-text');

function playNotifySound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.25);
  } catch (e) {}
}

function triggerNotification(title, body, roomToOpen) {
  playNotifySound();
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    const n = new Notification(title, { body: body || 'Новое сообщение' });
    n.onclick = () => { window.focus(); if (roomToOpen) switchRoom(roomToOpen); };
  } else if (Notification.permission !== 'denied') Notification.requestPermission();
}

function safeCleanUser(raw) {
  return (raw || '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'user' + Math.floor(Math.random() * 999);
}

function loadAvatar(e) {
  const file = e.target.files && e.target.files.item(0);
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    tempProfile.ava = r.result; tempProfile.isImg = true;
    const prev = document.getElementById('avaPreview');
    if (prev) { prev.style.backgroundImage = 'url(' + r.result + ')'; prev.innerHTML = ''; }
  };
  r.readAsDataURL(file);
}

function enterApp() {
  const nickEl = document.getElementById('nickInput'), userEl = document.getElementById('userInput');
  tempProfile.nick = (nickEl ? nickEl.value.trim() : '') || 'Создатель';
  tempProfile.username = safeCleanUser((userEl ? userEl.value.trim() : '') || tempProfile.nick);
  if (!tempProfile.isImg) tempProfile.ava = tempProfile.nick.charAt(0).toUpperCase();
  myProfile = Object.assign({}, tempProfile);
  localStorage.setItem('sero_profile', JSON.stringify(myProfile));

  isSubscribedOfficial = true;
  localStorage.setItem('sero_official_sub', 'true');
  hiddenChannels = hiddenChannels.filter(id => id !== 'official');
  localStorage.setItem('sero_hidden_ch', JSON.stringify(hiddenChannels));

  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  applyProfile();
}

function applyProfile() {
  if (!myProfile.username) myProfile.username = safeCleanUser(myProfile.nick);
  myProfile.username = safeCleanUser(myProfile.username);
  if (!myProfile.ava) myProfile.ava = myProfile.nick.charAt(0).toUpperCase();

  if (localStorage.getItem('sero_official_sub') === null) {
    isSubscribedOfficial = true;
    localStorage.setItem('sero_official_sub', 'true');
  }

  const nickLabel = document.getElementById('myNick'), userLabel = document.getElementById('myUserLabel'), avaEl = document.getElementById('myAva');
  if (nickLabel) nickLabel.textContent = myProfile.nick;
  if (userLabel) userLabel.textContent = '@' + myProfile.username;
  if (avaEl) {
    if (myProfile.isImg) { avaEl.textContent = ''; avaEl.style.backgroundImage = 'url(' + myProfile.ava + ')'; }
    else { avaEl.style.backgroundImage = ''; avaEl.textContent = myProfile.ava; }
  }
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('mainApp').style.display = 'flex';
  if (db) {
    try {
      db.ref('users/' + myProfile.username).update({
        nick: myProfile.nick, username: myProfile.username,
        bio: myProfile.bio || '', ava: myProfile.ava, isImg: Boolean(myProfile.isImg)
      });
      db.ref('channels/official').update({
        id: 'official', title: 'Sero', username: 'sero',
        desc: 'Официальный канал sero', owner: 'ADMIN', verified: true
      });
    } catch (e) {}
    activeDMs.forEach(u => subscribeDM(u));
  }
  renderSidebarLists();
  switchRoom(currentRoom);
}

function logoutProfile() { localStorage.removeItem('sero_profile'); location.reload(); }

function getUserRole(uName) {
  const clean = safeCleanUser(uName || '').toLowerCase();
  if (!clean) return 'user';
  if (ADMIN_USERNAMES.some(a => a.toLowerCase() === clean)) return 'owner';
  const uObj = allUsersMap[clean];
  if (uObj && (uObj.role === 'admin' || uObj.role === 'owner')) return 'admin';
  if (uObj && (uObj.role === 'mod' || uObj.role === 'moderator')) return 'mod';
  return 'user';
}

function isGlobalAdmin() {
  if (!myProfile || !myProfile.username) return false;
  const r = getUserRole(myProfile.username);
  return r === 'owner' || r === 'admin';
}

function isStaffMember() {
  if (!myProfile || !myProfile.username) return false;
  const r = getUserRole(myProfile.username);
  return r === 'owner' || r === 'admin' || r === 'mod';
}

function canWriteInChannel(ch) {
  if (!ch || !myProfile) return false;
  if (ch.id === 'official') return isStaffMember();
  return ch.owner === myProfile.nick || safeCleanUser(ch.ownerUser) === safeCleanUser(myProfile.username) || isGlobalAdmin();
}

function getDmKey(u1, u2) { return [u1, u2].sort().join('__'); }
function renderUserAvatarHtml(uObj, fallbackNick, sizePx) {
  const sz = sizePx || 36;
  const baseStyle = 'width:' + sz + 'px; height:' + sz + 'px; min-width:' + sz + 'px; border-radius:50%; background-size:cover; background-position:center; display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:' + Math.round(sz * 0.44) + 'px; color:#fff; background-color:#1e293b; border:1px solid rgba(56,189,248,0.3);';
  if (uObj && (uObj.isImg || (typeof uObj.ava === 'string' && uObj.ava.startsWith('data:image')))) {
    return '<div style="' + baseStyle + ' background-image:url(' + uObj.ava + ');"></div>';
  }
  const letter = (uObj && uObj.ava && uObj.ava !== '📷') ? uObj.ava : ((fallbackNick || 'U').charAt(0).toUpperCase());
  return '<div style="' + baseStyle + ' background:linear-gradient(135deg,#0284c7,#4f46e5);">' + letter + '</div>';
}

function renderSidebarLists() {
  const dmBox = document.getElementById('dmsContainer'); dmBox.innerHTML = '';
  activeDMs.forEach(uName => {
    const u = allUsersMap[uName] || { nick: uName, username: uName, ava: uName.charAt(0).toUpperCase() };
    dmBox.innerHTML += '<div class="chat-item ' + (currentRoom === 'dm_' + uName ? 'active' : '') + '" onclick="switchRoom(\'dm_' + uName + '\')">' +
      renderUserAvatarHtml(u, u.nick, 40) + '<div><b>' + u.nick + '</b><br><small style="color:#38bdf8;">@' + u.username + '</small></div></div>';
  });
  const chBox = document.getElementById('channelsContainer'); chBox.innerHTML = '';
  document.getElementById('rejoinNewsBtn').style.display = isSubscribedOfficial ? 'none' : 'block';
  Object.values(channelsMap).forEach(ch => {
    if ((ch.id === 'official' && !isSubscribedOfficial) || hiddenChannels.includes(ch.id)) return;
    chBox.innerHTML += '<div class="chat-item ' + (currentRoom === ch.id ? 'active' : '') + '" onclick="switchRoom(\'' + ch.id + '\')">' +
      '<div class="avatar" style="background: linear-gradient(45deg, #0ea5e9, #6366f1);">📢</div>' +
      '<div><b>' + ch.title + (ch.verified ? ' ✅' : '') + '</b><br><small style="color:#38bdf8;">@' + ch.username + '</small></div></div>';
  });
}

function toggleOfficialSub(sub) { isSubscribedOfficial = sub; localStorage.setItem('sero_official_sub', sub); renderSidebarLists(); switchRoom(sub ? 'official' : 'ai'); }
function leaveCurrentChannel() { if (currentRoom === 'official') return toggleOfficialSub(false); hiddenChannels.push(currentRoom); localStorage.setItem('sero_hidden_ch', JSON.stringify(hiddenChannels)); renderSidebarLists(); switchRoom('ai'); }

function deleteCurrentDM() {
  if (!currentRoom.startsWith('dm_') || !myProfile) return;
  const targetUser = currentRoom.replace('dm_', '');
  const dmKey = getDmKey(myProfile.username, targetUser);

  activeDMs = activeDMs.filter(u => u !== targetUser);
  localStorage.setItem('sero_dms', JSON.stringify(activeDMs));

  delete dmHistory[dmKey];
  localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));

  if (db) {
    db.ref('dms/' + dmKey).remove();
    db.ref('typing/' + dmKey).remove();
  }

  renderSidebarLists();
  switchRoom('ai');
}

function onHeaderClick() { if (currentRoom.startsWith('dm_')) openPartnerProfile(currentRoom.replace('dm_', '')); else if (currentRoom !== 'ai') openChannelSettings(); }
function watchPartnerTyping(targetUser) {
  if (typingRef) typingRef.off();
  if (!db || !myProfile) return;
  const key = getDmKey(myProfile.username, targetUser);
  typingRef = db.ref('typing/' + key + '/' + targetUser);
  typingRef.on('value', snap => {
    if (currentRoom !== 'dm_' + targetUser) return;
    const subEl = document.getElementById('roomSub');
    if (!subEl) return;
    if (snap.val() === true) subEl.innerHTML = '<span style="color:#4ade80; font-weight:bold;">✍️ печатает...</span>';
    else subEl.textContent = '@' + targetUser + ' • Нажми, чтобы открыть профиль';
  });
}

function switchRoom(roomId) {
  if (typingRef) { typingRef.off(); typingRef = null; }
  cancelEditMessage();
  currentRoom = roomId;
  document.getElementById('tabAI').classList.toggle('active', roomId === 'ai');
  renderSidebarLists();
  const isAI = roomId === 'ai', isDM = roomId.startsWith('dm_'), isChat = isAI || isDM, ch = channelsMap[roomId];
  document.getElementById('roomHeaderInfo').style.cursor = isAI ? 'default' : 'pointer';
  document.getElementById('channelSettingsBtn').style.display = (!isChat && ch) ? 'inline-block' : 'none';

  const leaveBtn = document.getElementById('leaveChannelBtn');
  if (leaveBtn) {
    if (isDM) {
      leaveBtn.style.display = 'inline-block';
      leaveBtn.textContent = '🗑 Удалить чат';
      leaveBtn.onclick = deleteCurrentDM;
    } else if (!isChat && ch) {
      leaveBtn.style.display = 'inline-block';
      leaveBtn.textContent = 'Выйти';
      leaveBtn.onclick = leaveCurrentChannel;
    } else {
      leaveBtn.style.display = 'none';
    }
  }

  document.getElementById('playerWrap').style.display = isChat ? 'flex' : 'none';
  if (!isChat) document.getElementById('playlistModal').classList.remove('open');
  document.getElementById('btnSticker').style.display = isChat ? 'inline-block' : 'none';
  document.getElementById('btnGame').style.display = isChat ? 'inline-block' : 'none';

  if (isAI) {
    document.getElementById('roomTitle').textContent = '🤖 sero AI';
    document.getElementById('roomSub').textContent = 'Личный чат с ИИ-ассистентом';
    document.getElementById('inputArea').style.display = 'flex';
    document.getElementById('readOnlyBar').style.display = 'none';
  } else if (isDM) {
    const uName = roomId.replace('dm_', ''), u = allUsersMap[uName] || { nick: uName, username: uName };
    document.getElementById('roomTitle').textContent = u.nick;
    document.getElementById('roomSub').textContent = '@' + u.username + ' • Нажми, чтобы открыть профиль';
    document.getElementById('inputArea').style.display = 'flex';
    document.getElementById('readOnlyBar').style.display = 'none';
    subscribeDM(uName); watchPartnerTyping(uName);
  } else if (ch) {
    document.getElementById('roomTitle').textContent = '📢 ' + ch.title + (ch.verified ? ' ✅' : '');
    document.getElementById('roomSub').textContent = 'sero.me/@' + ch.username + ' • ' + ch.desc;
    const canPost = canWriteInChannel(ch);
    document.getElementById('inputArea').style.display = canPost ? 'flex' : 'none';
    document.getElementById('readOnlyBar').style.display = canPost ? 'none' : 'block';
  }
  renderCurrentRoom(true);
}

const chat = document.getElementById('chat'), input = document.getElementById('msgInput');
if (input) {
  input.addEventListener('input', () => {
    if (!db || !myProfile || !currentRoom.startsWith('dm_')) return;
    const targetUser = currentRoom.replace('dm_', ''), key = getDmKey(myProfile.username, targetUser);
    const myTypeRef = db.ref('typing/' + key + '/' + myProfile.username);
    myTypeRef.set(true); clearTimeout(typingTimer);
    typingTimer = setTimeout(() => myTypeRef.remove(), 2000);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && editingMsgKey) cancelEditMessage();
  });
}

function startEditMessage(msgKey) {
  if (!msgKey) return;
  const inpEl = document.getElementById('msgInput');
  if (!inpEl) return;

  let targetItem = null;
  if (currentRoom.startsWith('dm_')) {
    const dmKey = getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
    targetItem = (dmHistory[dmKey] || []).find(m => m._key === msgKey);
  } else if (currentRoom !== 'ai') {
    targetItem = (channelPosts[currentRoom] || []).find(p => p._key === msgKey);
  }

  if (!targetItem) return;
  editingMsgKey = msgKey;
  inpEl.value = targetItem.text || '';
  inpEl.placeholder = '✏️ Редактирование (Enter — сохранить, Esc — отмена)...';
  inpEl.style.border = '1px solid #38bdf8';
  inpEl.focus();
}

function cancelEditMessage() {
  editingMsgKey = null;
  if (input) {
    input.value = '';
    input.placeholder = 'Написать сообщение...';
    input.style.border = '';
  }
}

function scrollToBottomInstant() { if (chat) requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; }); }

function openImagePreview(src) {
  const modal = document.getElementById('modalOverlay'), body = document.getElementById('modalBody');
  if (!modal || !body) return;
  body.innerHTML = '<div class="gw-header"><b>🖼️ Просмотр фото</b><button class="close-btn" onclick="closeModal()">✕</button></div>' +
    '<div style="text-align:center; background:#090d16; border-radius:12px; padding:8px; margin-bottom:12px;"><img src="' + src + '" style="max-width:82vw; max-height:72vh; border-radius:8px; object-fit:contain;"></div>' +
    '<a href="' + src + '" download="sero_photo.png" class="start-btn" style="display:block; text-align:center; text-decoration:none;">⬇️ Скачать изображение</a>';
  modal.style.display = 'flex';
}

function deleteMessageItem(msgKey) {
  if (!msgKey) return;
  if (currentRoom === 'ai') { aiHistory = aiHistory.filter(m => m._key !== msgKey); localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory)); renderCurrentRoom(); return; }
  if (currentRoom.startsWith('dm_')) {
    const dmKey = getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
    if (db) db.ref('dms/' + dmKey + '/' + msgKey).remove();
    else if (dmHistory[dmKey]) { dmHistory[dmKey] = dmHistory[dmKey].filter(m => m._key !== msgKey); localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory)); renderCurrentRoom(); }
    return;
  }
  const ch = channelsMap[currentRoom];
  if (ch && (canWriteInChannel(ch) || isStaffMember())) {
    if (db) db.ref('posts/' + currentRoom + '/' + msgKey).remove();
    else if (channelPosts[currentRoom]) { channelPosts[currentRoom] = channelPosts[currentRoom].filter(p => p._key !== msgKey); localStorage.setItem('sero_ch_cache', JSON.stringify(channelPosts)); renderCurrentRoom(); }
  }
}

function toggleReaction(msgKey, emoji) {
  if (!myProfile || !msgKey) return;
  const uKey = myProfile.username;
  if (currentRoom === 'ai') {
    const item = aiHistory.find(m => m._key === msgKey);
    if (!item) return;
    if (!item.reactions) item.reactions = {};
    if (!item.reactions[emoji]) item.reactions[emoji] = {};
    if (item.reactions[emoji][uKey]) delete item.reactions[emoji][uKey];
    else item.reactions[emoji][uKey] = true;
    localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory));
    renderCurrentRoom();
    return;
  }
  if (!db) return;
  const path = currentRoom.startsWith('dm_')
    ? 'dms/' + getDmKey(myProfile.username, currentRoom.replace('dm_', '')) + '/' + msgKey + '/reactions/' + emoji + '/' + uKey
    : 'posts/' + currentRoom + '/' + msgKey + '/reactions/' + emoji + '/' + uKey;
  db.ref(path).once('value', snap => {
    if (snap.exists()) db.ref(path).remove();
    else db.ref(path).set(true);
  });
}

function buildReactionsHtml(data, canDelete, canEdit) {
  const msgKey = data._key || '', reactions = data.reactions || {}, quickEmojis = ['👍', '❤️', '🔥', '😂', '😮'];
  let activeBadges = '';

  Object.keys(reactions).forEach(emo => {
    const users = reactions[emo] || {}, count = Object.keys(users).length;
    if (count > 0) {
      const isMine = myProfile && users[myProfile.username];
      const activeStyle = isMine
        ? 'background:rgba(56,189,248,0.28); border:1px solid #38bdf8;'
        : 'background:rgba(15,23,42,0.75); border:1px solid rgba(255,255,255,0.12);';
      activeBadges += '<span onclick="toggleReaction(\'' + msgKey + '\', \'' + emo + '\')" style="cursor:pointer; display:inline-flex; align-items:center; gap:3px; padding:2px 7px; border-radius:12px; font-size:12px; margin-right:4px; margin-top:4px; ' + activeStyle + '">' + emo + ' <b>' + count + '</b></span>';
    }
  });

  let pickerBtns = '';
  if (msgKey) {
    quickEmojis.forEach(emo => {
      pickerBtns += '<span onclick="toggleReaction(\'' + msgKey + '\', \'' + emo + '\')" style="cursor:pointer; padding:1px 4px; font-size:14px;">' + emo + '</span>';
    });
    if (canEdit) {
      pickerBtns += '<span onclick="startEditMessage(\'' + msgKey + '\')" style="cursor:pointer; padding:1px 5px; font-size:13px; color:#38bdf8; border-left:1px solid rgba(255,255,255,0.15); margin-left:3px;" title="Редактировать">✏️</span>';
    }
    if (canDelete) {
      pickerBtns += '<span onclick="deleteMessageItem(\'' + msgKey + '\')" style="cursor:pointer; padding:1px 5px; font-size:13px; color:#f87171; border-left:1px solid rgba(255,255,255,0.15); margin-left:3px;" title="Удалить">🗑</span>';
    }
  }

  const pickerBar = msgKey
    ? '<div class="react-bar" style="display:none; align-items:center; gap:2px; background:rgba(15,23,42,0.94); border:1px solid rgba(56,189,248,0.3); border-radius:14px; padding:2px 7px; margin-top:4px; width:fit-content;">' + pickerBtns + '</div>'
    : '';

  return (activeBadges ? '<div style="display:flex; flex-wrap:wrap;">' + activeBadges + '</div>' : '') + pickerBar;
}

function renderCurrentRoom(forceBottom) {
  const prevScroll = chat.scrollTop, wasAtBottom = forceBottom || (chat.scrollHeight - chat.scrollTop - chat.clientHeight) < 140;
  chat.innerHTML = '';
  if (currentRoom === 'ai') aiHistory.forEach((m, idx) => { if (!m._key) m._key = 'ai_' + idx; appendMessage(m, false, true); });
  else if (currentRoom.startsWith('dm_')) (dmHistory[getDmKey(myProfile.username, currentRoom.replace('dm_', ''))] || []).forEach(m => appendMessage(m, false, true));
  else (channelPosts[currentRoom] || []).forEach(p => appendMessage(p, true, true));
  if (wasAtBottom) scrollToBottomInstant(); else chat.scrollTop = prevScroll;
}

function appendMessage(data, isPost, skipScroll) {
  const isMe = myProfile && (data.authorUser ? data.authorUser === myProfile.username : data.author === myProfile.nick), ch = channelsMap[currentRoom];
  const canDelete = isMe || (isPost && ch && canWriteInChannel(ch)) || isStaffMember();
  const isTextType = !data.type || data.type === 'msg';
  const canEdit = isTextType && currentRoom !== 'ai' && (isMe || (isPost && ch && canWriteInChannel(ch)));

  let bodyHtml = formatTextLinks(data.text);
  if (data.type === 'image') bodyHtml = '<img src="' + data.img + '" class="chat-img" onload="scrollToBottomInstant()" onclick="openImagePreview(\'' + data.img + '\')">';
  if (data.type === 'voice') bodyHtml = '<div class="voice-msg"><span>🎤</span><audio controls src="' + data.audio + '"></audio></div>';
  if (data.type === 'file') bodyHtml = '<a href="' + data.fileData + '" download="' + (data.fileName || 'file') + '" style="display:inline-flex; align-items:center; gap:8px; background:rgba(15,23,42,0.75); border:1px solid rgba(56,189,248,0.35); padding:8px 12px; border-radius:10px; color:#38bdf8; text-decoration:none; font-weight:bold;">📄 ' + (data.fileName || 'Скачать файл') + ' <small style="color:#94a3b8; font-weight:normal;">(' + (data.fileSize || '') + ')</small></a>';

  const editedTag = data.edited ? ' <span style="font-size:10px; opacity:0.65;">(изменено)</span>' : '';
  const reactHtml = buildReactionsHtml(data, canDelete, canEdit);

  if (isPost && ch) {
    const div = document.createElement('div');
    div.className = 'msg news-post';
    div.onmouseenter = () => { const b = div.querySelector('.react-bar'); if (b) b.style.display = 'flex'; };
    div.onmouseleave = () => { const b = div.querySelector('.react-bar'); if (b) b.style.display = 'none'; };
    div.innerHTML = '<div style="font-size:13px; color:#38bdf8; font-weight:bold; margin-bottom:4px;">📢 ' + ch.title + (ch.verified ? ' ✅' : '') + ' • ' + (data.time || '') + editedTag + '</div>' + bodyHtml + reactHtml;
    chat.appendChild(div);
    if (!skipScroll) scrollToBottomInstant();
    return;
  }

  const row = document.createElement('div');
  row.style.cssText = 'display:flex; align-items:flex-end; gap:8px; margin-bottom:6px; justify-content:' + (isMe ? 'flex-end' : 'flex-start') + ';';
  const authorObj = isMe ? myProfile : (currentRoom === 'ai' ? { ava: '🤖' } : (allUsersMap[data.authorUser] || allUsersMap[currentRoom.replace('dm_', '')]));
  const avaHtml = renderUserAvatarHtml(authorObj, data.author, 34);

  const div = document.createElement('div');
  div.style.margin = '0';
  div.onmouseenter = () => { const b = div.querySelector('.react-bar'); if (b) b.style.display = 'flex'; };
  div.onmouseleave = () => { const b = div.querySelector('.react-bar'); if (b) b.style.display = 'none'; };

  if (data.type === 'sticker') {
    div.className = 'msg ' + (isMe ? 'out' : 'in') + ' sticker-msg';
    div.innerHTML = '<div>' + data.text + '</div>' + reactHtml;
  } else if (data.type === 'invite') {
    div.className = 'msg ' + (isMe ? 'out' : 'in');
    div.innerHTML = '<div class="invite-card"><b>' + data.author + '</b> запустил игру:<br><span style="color:#38bdf8;">' + (data.gameType === 'chess' ? '♟️ Шахматы' : '🃏 Дурак') + '</span><button class="accept-btn" onclick="openGame(\'' + data.gameType + '\')">Играть</button></div>' + reactHtml;
  } else {
    div.className = 'msg ' + (isMe ? 'out' : 'in');
    div.innerHTML = (!isMe ? '<small style="color:#38bdf8; font-weight:bold;">' + data.author + '</small><br>' : '') + bodyHtml + (data.time ? '<div style="font-size:10px; opacity:0.6; text-align:right; margin-top:2px;">' + editedTag + ' ' + data.time + '</div>' : '') + reactHtml;
  }

  if (isMe) {
    row.appendChild(div);
    row.appendChild(document.createRange().createContextualFragment(avaHtml));
  } else {
    row.appendChild(document.createRange().createContextualFragment(avaHtml));
    row.appendChild(div);
  }
  chat.appendChild(row);
  if (!skipScroll) scrollToBottomInstant();
}

function mapSnapshotWithKeys(valObj) {
  if (!valObj) return [];
  const res = [], keys = Object.keys(valObj);
  for (let i = 0; i < keys.length; i++) {
    const item = Object.assign({}, valObj[keys[i]]);
    item._key = keys[i];
    res.push(item);
  }
  return res;
}

function dispatchPayload(payload) {
  payload.author = myProfile.nick;
  payload.authorUser = myProfile.username;
  payload.time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  payload._key = 'local_' + Date.now();
  if (currentRoom === 'ai') {
    if (payload.type === 'msg') return handleAIMessage(payload.text);
    aiHistory.push(payload);
    localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory));
    renderCurrentRoom(true);
  } else if (currentRoom.startsWith('dm_')) {
    const targetUser = currentRoom.replace('dm_', ''), key = getDmKey(myProfile.username, targetUser);
    if (db) {
      db.ref('typing/' + key + '/' + myProfile.username).remove();
      db.ref('dms/' + key).push(payload);
    } else {
      if (!dmHistory[key]) dmHistory[key] = [];
      dmHistory[key].push(payload);
      localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));
      renderCurrentRoom(true);
    }
  } else if (canWriteInChannel(channelsMap[currentRoom])) {
    if (db) {
      db.ref('posts/' + currentRoom).push(payload);
    } else {
      if (!channelPosts[currentRoom]) channelPosts[currentRoom] = [];
      channelPosts[currentRoom].push(payload);
      localStorage.setItem('sero_ch_cache', JSON.stringify(channelPosts));
      renderCurrentRoom(true);
    }
  }
}

function sendMsg() {
  const txt = input.value.trim();

  if (editingMsgKey) {
    if (!txt) return;
    const keyToEdit = editingMsgKey;
    cancelEditMessage();
    if (currentRoom.startsWith('dm_')) {
      const dmKey = getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
      if (db) db.ref('dms/' + dmKey + '/' + keyToEdit).update({ text: txt, edited: true });
    } else if (currentRoom !== 'ai' && canWriteInChannel(channelsMap[currentRoom])) {
      if (db) db.ref('posts/' + currentRoom + '/' + keyToEdit).update({ text: txt, edited: true });
    }
    return;
  }

  if (typeof window.hasPendingAttachment === 'function' && window.hasPendingAttachment()) {
    input.value = '';
    window.flushPendingAttachment(txt);
    return;
  }

  if (!txt) return;
  dispatchPayload({ type: 'msg', text: txt });
  input.value = '';
}

function sendSticker(e) { 
    dispatchPayload({ type: 'sticker', text: e }); 
    toggleDrawer('stickerDrawer'); 
}

function sendGameInvite() { 
    const g = document.getElementById('gameSelect').value; 
    dispatchPayload({ type: 'invite', gameType: g }); 
    toggleDrawer('inviteDrawer'); 
    openGame(g); 
}

function subscribeDM(targetUser) {
    const key = getDmKey(myProfile.username, targetUser);
    if (!db || subscribedDMs[key]) return;
    subscribedDMs[key] = true;
    db.ref('dms/' + key).on('value', snap => {
        const list = mapSnapshotWithKeys(snap.val()), prevLen = lastMsgCount[key];
        lastMsgCount[key] = list.length;
        dmHistory[key] = list;
        localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));
        if (currentRoom === 'dm_' + targetUser) renderCurrentRoom();
        if (prevLen !== undefined && list.length > prevLen) {
            const last = list[list.length - 1];
            if (last && last.authorUser !== myProfile.username && (!document.hasFocus() || currentRoom !== 'dm_' + targetUser)) {
                triggerNotification(last.author + ' (@' + targetUser + ')', last.type === 'msg' ? last.text : 'Новое вложение', 'dm_' + targetUser);
            }
        }
    });
}

if (db) {
    db.ref('users').on('value', snap => {
        const rawUsers = snap.val() || {};
        allUsersMap = {};
        Object.entries(rawUsers).forEach(([k, val]) => {
            if (!val) return;
            const cleanKey = (val.username || k).toString().replace(/^@+/, '').trim().toLowerCase();
            allUsersMap[cleanKey] = Object.assign({}, val, { username: cleanKey });
        });
        if (!currentRoom.startsWith('dm_') && currentRoom !== 'ai' && channelsMap[currentRoom]) {
            const canPost = canWriteInChannel(channelsMap[currentRoom]);
            const inpArea = document.getElementById('inputArea');
            const roBar = document.getElementById('readOnlyBar');
            if (inpArea) inpArea.style.display = canPost ? 'flex' : 'none';
            if (roBar) roBar.style.display = canPost ? 'none' : 'block';
        }
        renderSidebarLists();
        if (currentRoom.startsWith('dm_')) renderCurrentRoom();
    });

    db.ref('channels').on('value', snap => {
        Object.values(snap.val() || {}).forEach(c => channelsMap[c.id] = c);
        renderSidebarLists();
    });

    db.ref('posts').on('value', snap => {
        const all = snap.val() || {};
        Object.keys(channelPosts).forEach(k => {
            if (!all[k]) channelPosts[k] = [];
        });
        Object.keys(all).forEach(k => {
            const list = mapSnapshotWithKeys(all[k]), prevLen = lastMsgCount['ch_' + k];
            lastMsgCount['ch_' + k] = list.length;
            channelPosts[k] = list;
            if (prevLen !== undefined && list.length > prevLen && (!document.hasFocus() || currentRoom !== k)) {
                const ch = channelsMap[k], last = list[list.length - 1];
                if (ch && last && last.author !== myProfile.nick && !hiddenChannels.includes(k)) {
                    triggerNotification('📢 ' + ch.title, last.text || 'Новый пост', k);
                }
            }
        });
        localStorage.setItem('sero_ch_cache', JSON.stringify(channelPosts));
        if (!currentRoom.startsWith('dm_') && currentRoom !== 'ai') renderCurrentRoom();
    });

    db.ref('dms').on('value', snap => {
        if (!myProfile || !myProfile.username) return;
        const allDms = snap.val() || {};
        const me = myProfile.username;
        let changed = false;
        Object.keys(allDms).forEach(dmKey => {
            const parts = dmKey.split('__');
            if (parts.length === 2 && (parts.at(0) === me || parts.at(1) === me)) {
                const partner = parts.at(0) === me ? parts.at(1) : parts.at(0);
                if (partner && !activeDMs.includes(partner)) {
                    activeDMs.push(partner);
                    changed = true;
                    subscribeDM(partner);
                }
            }
        });
        activeDMs = activeDMs.filter(partner => {
            const dmKey = getDmKey(me, partner);
            if (!allDms[dmKey]) {
                delete dmHistory[dmKey];
                changed = true;
                return false;
            }
            return true;
        });
        if (changed) {
            localStorage.setItem('sero_dms', JSON.stringify(activeDMs));
            localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));
            renderSidebarLists();
            if (currentRoom.startsWith('dm_') && !activeDMs.includes(currentRoom.replace('dm_', ''))) {
                switchRoom('ai');
            }
        }
    });
}

function toggleDrawer(id) {
    const el = document.getElementById(id), act = el.classList.contains('active');
    document.querySelectorAll('.drawer').forEach(d => d.classList.remove('active'));
    if (!act) el.classList.add('active');
}

if (myProfile) applyProfile();
if (typeof renderPlaylist === 'function') renderPlaylist();
if (typeof updateSeek === 'function') updateSeek();

// === ОНЛАЙН-СТАТУСЫ, REPLY И ЗАКРЕПЛЁННЫЕ СООБЩЕНИЯ ===
let replyingToMsg = null;
let pinnedMessagesMap = JSON.parse(localStorage.getItem('sero_pins_cache')) || {};
let presenceInitialized = false;

function initUserPresence() {
  if (!db || !myProfile || !myProfile.username || presenceInitialized) return;
  presenceInitialized = true;
  const userStatusRef = db.ref('users/' + myProfile.username);
  db.ref('.info/connected').on('value', function(snap) {
    if (snap.val() === true) {
      userStatusRef.onDisconnect().update({
        online: false,
        lastSeen: firebase.database.ServerValue.TIMESTAMP
      });
      userStatusRef.update({
        online: true,
        lastSeen: firebase.database.ServerValue.TIMESTAMP
      });
    }
  });

  db.ref('pins').on('value', function(snap) {
    pinnedMessagesMap = snap.val() || {};
    localStorage.setItem('sero_pins_cache', JSON.stringify(pinnedMessagesMap));
    renderPinnedBanner();
  });
}

function getCurrentPinRoomId() {
  if (!myProfile || currentRoom === 'ai') return null;
  if (currentRoom.startsWith('dm_')) {
    return getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
  }
  return currentRoom;
}

function setReplyMessage(msgKey) {
  if (!msgKey || currentRoom === 'ai') return;
  let targetItem = null;
  if (currentRoom.startsWith('dm_')) {
    const dmKey = getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
    targetItem = (dmHistory[dmKey] || []).find(function(m) { return m._key === msgKey; });
  } else {
    targetItem = (channelPosts[currentRoom] || []).find(function(p) { return p._key === msgKey; });
  }
  if (!targetItem) return;

  let preview = targetItem.text || '';
  if (targetItem.type === 'image') preview = '🖼️ Изображение';
  else if (targetItem.type === 'voice') preview = '🎤 Голосовое сообщение';
  else if (targetItem.type === 'file') preview = '📄 ' + (targetItem.fileName || 'Файл');
  else if (targetItem.type === 'invite') preview = '🎮 Приглашение в игру';

  replyingToMsg = {
    key: msgKey,
    author: targetItem.author || 'Пользователь',
    text: preview.slice(0, 90)
  };
  renderReplyPreviewBar();
  if (input) input.focus();
}

function cancelReplyMessage() {
  replyingToMsg = null;
  const bar = document.getElementById('seroReplyBar');
  if (bar) bar.remove();
}

function renderReplyPreviewBar() {
  let bar = document.getElementById('seroReplyBar');
  const inpArea = document.getElementById('inputArea');
  if (!inpArea) return;
  if (!replyingToMsg) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'seroReplyBar';
    bar.className = 'sero-reply-bar';
    inpArea.parentNode.insertBefore(bar, inpArea);
  }
  bar.innerHTML = '';
  const info = document.createElement('div');
  info.className = 'sero-reply-info';
  const title = document.createElement('div');
  title.className = 'sero-reply-author';
  title.textContent = '↩️ Ответ для ' + replyingToMsg.author;
  const sub = document.createElement('div');
  sub.className = 'sero-reply-snippet';
  sub.textContent = replyingToMsg.text;
  info.appendChild(title);
  info.appendChild(sub);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'sero-mini-close';
  closeBtn.textContent = '✕';
  closeBtn.onclick = cancelReplyMessage;

  bar.appendChild(info);
  bar.appendChild(closeBtn);
}

function pinMessageItem(msgKey) {
  const pinRoom = getCurrentPinRoomId();
  if (!pinRoom || !msgKey) return;
  let targetItem = null;
  if (currentRoom.startsWith('dm_')) {
    targetItem = (dmHistory[pinRoom] || []).find(function(m) { return m._key === msgKey; });
  } else {
    targetItem = (channelPosts[currentRoom] || []).find(function(p) { return p._key === msgKey; });
  }
  if (!targetItem) return;

  let preview = targetItem.text || '';
  if (targetItem.type === 'image') preview = '🖼️ Изображение';
  else if (targetItem.type === 'voice') preview = '🎤 Голосовое сообщение';
  else if (targetItem.type === 'file') preview = '📄 ' + (targetItem.fileName || 'Файл');

  const pinObj = {
    key: msgKey,
    author: targetItem.author || 'Сообщение',
    text: preview.slice(0, 100),
    pinnedBy: myProfile.nick
  };
  pinnedMessagesMap[pinRoom] = pinObj;
  localStorage.setItem('sero_pins_cache', JSON.stringify(pinnedMessagesMap));
  if (db) db.ref('pins/' + pinRoom).set(pinObj);
  renderPinnedBanner();
}

function unpinCurrentRoom() {
  const pinRoom = getCurrentPinRoomId();
  if (!pinRoom) return;
  delete pinnedMessagesMap[pinRoom];
  localStorage.setItem('sero_pins_cache', JSON.stringify(pinnedMessagesMap));
  if (db) db.ref('pins/' + pinRoom).remove();
  renderPinnedBanner();
}

function jumpToMessage(msgKey) {
  if (!msgKey || !chat) return;
  const el = chat.querySelector('[data-msg-key="' + msgKey + '"]');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('sero-msg-highlight');
    setTimeout(function() { el.classList.remove('sero-msg-highlight'); }, 1800);
  }
}

function renderPinnedBanner() {
  let banner = document.getElementById('seroPinBanner');
  const pinRoom = getCurrentPinRoomId();
  const pinData = pinRoom ? pinnedMessagesMap[pinRoom] : null;
  if (!pinData || !chat) {
    if (banner) banner.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'seroPinBanner';
    banner.className = 'sero-pin-banner';
    chat.parentNode.insertBefore(banner, chat);
  }
  banner.innerHTML = '';
  const body = document.createElement('div');
  body.className = 'sero-pin-body';
  body.onclick = function() { jumpToMessage(pinData.key); };

  const label = document.createElement('div');
  label.className = 'sero-pin-label';
  label.textContent = '📌 Закреплённое сообщение • ' + pinData.author;
  const txt = document.createElement('div');
  txt.className = 'sero-pin-text';
  txt.textContent = pinData.text;
  body.appendChild(label);
  body.appendChild(txt);

  banner.appendChild(body);

  const canUnpin = currentRoom.startsWith('dm_') || (channelsMap[currentRoom] && canWriteInChannel(channelsMap[currentRoom]));
  if (canUnpin) {
    const unpinBtn = document.createElement('button');
    unpinBtn.className = 'sero-mini-close';
    unpinBtn.title = 'Открепить';
    unpinBtn.textContent = '✕';
    unpinBtn.onclick = unpinCurrentRoom;
    banner.appendChild(unpinBtn);
  }
}

// Перехватываем ключевые функции для бесшовной работы новых фич
const _origApplyProfile = applyProfile;
applyProfile = function() {
  _origApplyProfile();
  initUserPresence();
};

const _origSwitchRoom = switchRoom;
switchRoom = function(roomId) {
  cancelReplyMessage();
  _origSwitchRoom(roomId);
  renderPinnedBanner();
  if (roomId.startsWith('dm_')) {
    const uName = roomId.replace('dm_', '');
    const u = allUsersMap[uName];
    const subEl = document.getElementById('roomSub');
    if (subEl && u) {
      subEl.textContent = '@' + uName + ' • ' + (u.online ? '● в сети' : (typeof formatLastSeen === 'function' ? formatLastSeen(u.lastSeen) : 'не в сети'));
    }
  }
};

const _origRenderSidebarLists = renderSidebarLists;
renderSidebarLists = function() {
  _origRenderSidebarLists();
  const dmItems = document.querySelectorAll('#dmsContainer .chat-item');
  dmItems.forEach(function(item, idx) {
    const uName = activeDMs.at(idx);
    const u = uName ? allUsersMap[uName] : null;
    if (u && u.online) {
      const ava = item.firstElementChild;
      if (ava) {
        ava.style.position = 'relative';
        const dot = document.createElement('span');
        dot.className = 'sero-online-dot';
        ava.appendChild(dot);
      }
    }
  });
};

const _origDispatchPayload = dispatchPayload;
dispatchPayload = function(payload) {
  if (replyingToMsg && currentRoom !== 'ai') {
    payload.replyTo = Object.assign({}, replyingToMsg);
    cancelReplyMessage();
  }
  _origDispatchPayload(payload);
};

const _origAppendMessage = appendMessage;
appendMessage = function(data, isPost, skipScroll) {
  _origAppendMessage(data, isPost, skipScroll);
  if (!chat || !chat.lastElementChild || !data) return;
  const lastNode = chat.lastElementChild;
  if (data._key) lastNode.setAttribute('data-msg-key', data._key);

  const bubble = lastNode.classList.contains('msg') ? lastNode : lastNode.querySelector('.msg');
  if (!bubble) return;

  // Вставляем цитату Reply внутрь пузыря сообщения
  if (data.replyTo && data.replyTo.key) {
    const quote = document.createElement('div');
    quote.className = 'sero-msg-quote';
    quote.onclick = function() { jumpToMessage(data.replyTo.key); };
    const qAuth = document.createElement('div');
    qAuth.className = 'sero-msg-quote-author';
    qAuth.textContent = data.replyTo.author || 'Сообщение';
    const qTxt = document.createElement('div');
    qTxt.className = 'sero-msg-quote-text';
    qTxt.textContent = data.replyTo.text || '';
    quote.appendChild(qAuth);
    quote.appendChild(qTxt);
    bubble.insertBefore(quote, bubble.firstChild);
  }

  // Добавляем кнопки Reply и Pin в панель реакций
  const reactBar = bubble.querySelector('.react-bar');
  if (reactBar && data._key && currentRoom !== 'ai') {
    const replyBtn = document.createElement('span');
    replyBtn.textContent = '↩️';
    replyBtn.title = 'Ответить';
        replyBtn.style.cssText = 'cursor:pointer; padding:1px 5px; font-size:13px; border-left:1px solid rgba(255,255,255,0.15); margin-left:3px;';
        replyBtn.onclick = function() { setReplyMessage(data._key); };
        reactBar.appendChild(replyBtn);

        const canPin = currentRoom.startsWith('dm_') || (channelsMap[currentRoom] && canWriteInChannel(channelsMap[currentRoom]));
        if (canPin) {
            const pinBtn = document.createElement('span');
            pinBtn.textContent = '📌';
            pinBtn.title = 'Закрепить';
            pinBtn.style.cssText = 'cursor:pointer; padding:1px 5px; font-size:13px; border-left:1px solid rgba(255,255,255,0.15); margin-left:2px;';
            pinBtn.onclick = function() { pinMessageItem(data._key); };
            reactBar.appendChild(pinBtn);
        }
    }
};

if (myProfile) initUserPresence();

// === МОБИЛЬНАЯ НАВИГАЦИЯ (СПИСОК ЧАТОВ <-> ЧАТ) ===
window.addEventListener('DOMContentLoaded', function() {
  const header = document.querySelector('.header');
  if (header && !document.getElementById('mobileBackBtn')) {
    const backBtn = document.createElement('button');
    backBtn.id = 'mobileBackBtn';
    backBtn.className = 'mobile-back-btn';
    backBtn.textContent = '←';
    backBtn.onclick = function() {
      const appEl = document.querySelector('.app');
      if (appEl) appEl.classList.remove('mobile-chat-open');
    };
    header.insertBefore(backBtn, header.firstChild);
  }
});

const _origSwitchRoomMob = switchRoom;
switchRoom = function(roomId) {
  _origSwitchRoomMob(roomId);
  const appEl = document.querySelector('.app');
  if (appEl && window.innerWidth <= 768) {
    appEl.classList.add('mobile-chat-open');
  }
};
