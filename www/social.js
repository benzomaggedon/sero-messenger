function copyLink(text, btn) {
  navigator.clipboard.writeText(text);
  const old = btn.textContent;
  btn.textContent = 'Скопировано!';
  setTimeout(() => btn.textContent = old, 1500);
}

function closeModal() {
  document.getElementById('modalOverlay').style.display = 'none';
}

function escapeHtmlSafe(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  return { avg, scoreStr, count, status, color, starsVisual: '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars), votesList: list };
}

function renderReviewsListHtml(votesList) {
  if (!votesList || votesList.length === 0) {
    return '<div style="font-size:13px; color:#64748b; text-align:center; padding:10px;">Отзывов пока нет</div>';
  }
  let html = '<div style="max-height:155px; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right:4px;">';
  votesList.forEach(v => {
    const isGood = Number(v.score) >= 4;
    const badgeColor = isGood ? '#4ade80' : (Number(v.score) === 3 ? '#facc15' : '#f87171');
    const dt = v.time ? new Date(v.time).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) : '';
    const isAdminReview = v.fromUser === 'admin_system';
    const cardBorder = isAdminReview ? 'rgba(250,204,21,0.45)' : 'rgba(255,255,255,0.07)';
    html += '<div style="background:rgba(15,23,42,0.75); border:1px solid ' + cardBorder + '; border-radius:10px; padding:8px 10px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:3px;">' +
        '<b style="color:' + (isAdminReview ? '#facc15' : '#e2e8f0') + ';">' + escapeHtmlSafe(v.from || 'Пользователь') + '</b>' +
        '<span style="color:' + badgeColor + '; font-weight:bold;">' + v.score + ' ★ <span style="color:#64748b; font-weight:normal;">' + dt + '</span></span>' +
      '</div>' +
      '<div style="font-size:13px; color:#cbd5e1; word-break:break-word;">' + escapeHtmlSafe(v.comment || v.reason || 'Без текста') + '</div>' +
    '</div>';
  });
  return html + '</div>';
}

function openMySettings(editMode) {
  const isEdit = Boolean(editMode), isLarge = document.body.classList.contains('large-text'), link = 'sero.me/@' + myProfile.username;
  const role = typeof getUserRole === 'function' ? getUserRole(myProfile.username) : 'user';
  const isAdm = role === 'owner' || role === 'admin';
  const isMod = role === 'mod';

  const rInfo = calcUserRating(allUsersMap[myProfile.username] || myProfile);
  const avaStyle = myProfile.isImg ? 'background-image:url(' + myProfile.ava + ')' : '';
  const avaInner = myProfile.isImg ? '' : '<span style="font-size:30px;">' + myProfile.ava + '</span>';

  let roleBadge = '';
  if (isAdm) roleBadge = '<span style="background:rgba(250,204,21,0.15); border:1px solid #facc15; color:#facc15; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🛡️ Админ sero</span>';
  else if (isMod) roleBadge = '<span style="background:rgba(56,189,248,0.15); border:1px solid #38bdf8; color:#38bdf8; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🔰 Модератор</span>';

  let editBlock = '';
  if (isEdit) {
    editBlock = '<div style="margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1);">' +
      '<input type="text" id="setNick" class="auth-input" value="' + escapeHtmlSafe(myProfile.nick) + '" placeholder="Имя">' +
      '<input type="text" id="setUser" class="auth-input" value="' + escapeHtmlSafe(myProfile.username) + '" placeholder="Юзернейм">' +
      '<input type="text" id="setBio" class="auth-input" value="' + escapeHtmlSafe(myProfile.bio || '') + '" placeholder="О себе...">' +
      '<label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; cursor:pointer; font-size:14px;"><input type="checkbox" id="setLargeFont" ' + (isLarge ? 'checked' : '') + '> Увеличенный шрифт в чате</label>' +
      '<div style="display:flex; gap:10px;"><button class="start-btn" style="flex:1;" onclick="saveMySettings()">💾 Сохранить</button><button class="copy-btn" style="padding:0 16px;" onclick="openMySettings(false)">Отмена</button></div></div>';
  } else {
    let staffBtnHtml = '';
    if (isAdm) staffBtnHtml = '<button class="copy-btn" style="border-color:#facc15; color:#facc15; background:rgba(250,204,21,0.15); font-weight:bold;" onclick="openAdminPanel()">🛡️ Админ-панель</button>';
    else if (isMod) staffBtnHtml = '<button class="copy-btn" style="border-color:#38bdf8; color:#38bdf8; background:rgba(56,189,248,0.15); font-weight:bold;" onclick="openAdminPanel()">🔰 Панель модератора</button>';

    editBlock = '<div style="display:flex; gap:10px; margin-top:12px;"><button class="start-btn" style="flex:1;" onclick="openMySettings(true)">✏️ Редактировать</button>' + staffBtnHtml + '</div>';
  }

  document.getElementById('modalBody').innerHTML =
    '<div class="gw-header"><b>👤 Мой профиль</b><button class="close-btn" onclick="closeModal()">✕</button></div>' +
    '<div style="position:relative; border-radius:16px; overflow:hidden; background:rgba(15,23,42,0.75); border:1px solid rgba(56,189,248,0.25); margin-bottom:12px;">' +
      '<div style="height:66px; background:linear-gradient(120deg, #0ea5e9, #6366f1, #a855f7);"></div>' +
      '<div style="padding:0 16px 14px; margin-top:-34px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:flex-end;"><label class="photo-upload" title="Сменить фото" style="margin:0; width:72px; height:72px; border:3px solid #0f172a; ' + avaStyle + '">' + avaInner + '<input type="file" accept="image/*" hidden onchange="updateMyPhoto(event)"></label>' + roleBadge + '</div>' +
        '<div style="margin-top:8px;"><div style="font-size:19px; font-weight:bold; color:#fff;">' + escapeHtmlSafe(myProfile.nick) + '</div><div style="font-size:13px; color:#38bdf8;">@' + escapeHtmlSafe(myProfile.username) + '</div><div style="font-size:13px; color:#cbd5e1; margin-top:4px;">' + (myProfile.bio ? escapeHtmlSafe(myProfile.bio) : '<span style="color:#64748b;">Нет описания</span>') + '</div></div>' +
      '</div></div>' +
    '<div style="background:rgba(30,41,59,0.65); border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:12px; margin-bottom:12px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><div><div style="font-size:12px; color:#94a3b8;">Мой рейтинг</div><div style="font-weight:bold; color:' + rInfo.color + '; font-size:14px;">' + rInfo.status + '</div></div>' +
      '<div style="text-align:right;"><div style="font-size:20px; font-weight:bold; color:#facc15;">' + rInfo.scoreStr + ' <span style="font-size:15px;">' + rInfo.starsVisual + '</span></div><div style="font-size:11px; color:#94a3b8;">Отзывов: ' + rInfo.count + '</div></div></div>' +
      renderReviewsListHtml(rInfo.votesList) + '</div>' +
    '<div class="link-box" style="margin:0;"><span>' + link + '</span><button class="copy-btn" onclick="copyLink(\'' + link + '\', this)">Копировать</button></div>' + editBlock;
  document.getElementById('modalOverlay').style.display = 'flex';
}

function updateMyPhoto(e) {
  const file = e.target.files && e.target.files.item(0);
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    myProfile.ava = r.result;
    myProfile.isImg = true;
    localStorage.setItem('sero_profile', JSON.stringify(myProfile));
    applyProfile();
    openMySettings(false);
  };
  r.readAsDataURL(file);
}

function saveMySettings() {
  myProfile.nick = document.getElementById('setNick').value.trim() || myProfile.nick;
  const cleanFn = typeof safeCleanUser === 'function' ? safeCleanUser : (v => v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase());
  myProfile.username = cleanFn(document.getElementById('setUser').value) || myProfile.username;
  myProfile.bio = document.getElementById('setBio').value.trim();
  if (!myProfile.isImg) myProfile.ava = myProfile.nick.charAt(0).toUpperCase();
  const large = document.getElementById('setLargeFont').checked;
  document.body.classList.toggle('large-text', large);
  localStorage.setItem('sero_large_text', large);
  localStorage.setItem('sero_profile', JSON.stringify(myProfile));
  applyProfile();
  openMySettings(false);
}

let selectedVoteScore = 5;

function selectVoteStar(score) {
  selectedVoteScore = score;
  for (let i = 1; i <= 5; i++) {
    const btn = document.getElementById('starBtn_' + i);
    if (btn) btn.style.color = i <= score ? '#facc15' : '#475569';
  }
  const hint = document.getElementById('voteModeHint');
  if (hint) hint.innerHTML = score >= 4 ? '<span style="color:#4ade80;">▲ Повысит рейтинг</span>' : (score === 3 ? '<span style="color:#facc15;">● Нейтральный отзыв</span>' : '<span style="color:#f87171;">▼ Понизит рейтинг</span>');
}

function submitUserVote(targetUsername) {
  if (!db || !myProfile || !targetUsername || targetUsername === myProfile.username) return;
  const inp = document.getElementById('voteCommentInput'), comment = inp ? inp.value.trim() : '';
  if (!comment) { if (inp) inp.style.borderColor = '#ef4444'; return; }
  db.ref('users/' + targetUsername + '/votes/' + myProfile.username).set({
    score: selectedVoteScore, comment: comment, from: myProfile.nick, fromUser: myProfile.username, time: Date.now()
  }).then(() => openPartnerProfile(targetUsername));
}

function deleteMyUserVote(targetUsername) {
  if (!db || !myProfile || !targetUsername) return;
  if (allUsersMap[targetUsername] && allUsersMap[targetUsername].votes) {
    delete allUsersMap[targetUsername].votes[myProfile.username];
  }
  db.ref('users/' + targetUsername + '/votes/' + myProfile.username).remove()
    .then(() => openPartnerProfile(targetUsername));
}

function openPartnerProfile(uName) {
  const u = allUsersMap[uName] || { nick: uName, username: uName, bio: 'Пользователь sero', ava: uName.charAt(0).toUpperCase() };
  const link = 'sero.me/@' + u.username, rInfo = calcUserRating(u);
  const myPrevVote = (u.votes && myProfile && u.votes[myProfile.username]) ? u.votes[myProfile.username] : null;
  selectedVoteScore = myPrevVote ? myPrevVote.score : 5;
  const prevText = myPrevVote ? escapeHtmlSafe(myPrevVote.comment || myPrevVote.reason || '') : '';
  let starsHtml = '';
  for (let i = 1; i <= 5; i++) starsHtml += '<span id="starBtn_' + i + '" onclick="selectVoteStar(' + i + ')" style="color:' + (i <= selectedVoteScore ? '#facc15' : '#475569') + '; transition:0.15s;">★</span>';
  const avaStyle = (u.isImg || (typeof u.ava === 'string' && u.ava.startsWith('data:image'))) ? 'background-image:url(' + u.ava + '); color:transparent;' : '';
  const avaLetter = (u.ava && u.ava !== '📷' && !String(u.ava).startsWith('data:image')) ? u.ava : u.nick.charAt(0).toUpperCase();

  let voteHtml = '';
  if (myProfile && u.username !== myProfile.username) {
    const delVoteBtn = myPrevVote
      ? '<button class="leave-btn" style="padding:8px 12px; font-weight:bold;" onclick="deleteMyUserVote(\'' + u.username + '\')" title="Удалить мой отзыв">🗑 Удалить</button>'
      : '';
    voteHtml = '<div style="background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.22); border-radius:14px; padding:12px; margin-bottom:10px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><div style="font-size:24px; cursor:pointer; user-select:none; line-height:1;">' + starsHtml + '</div><div id="voteModeHint" style="font-size:12px; font-weight:bold;"></div></div>' +
      '<input type="text" id="voteCommentInput" class="auth-input" style="margin:0 0 8px 0; padding:8px 12px; font-size:13px;" value="' + prevText + '" placeholder="Напиши отзыв о пользователе...">' +
      '<div style="display:flex; gap:8px;">' +
        '<button class="copy-btn" style="flex:1; padding:8px; font-weight:bold;" onclick="submitUserVote(\'' + u.username + '\')">' + (myPrevVote ? '💾 Обновить отзыв' : '✍️ Оставить отзыв') + '</button>' +
        delVoteBtn +
      '</div></div>';
  }

  document.getElementById('modalBody').innerHTML =
    '<div class="gw-header"><b>Профиль пользователя</b><button class="close-btn" onclick="closeModal()">✕</button></div>' +
    '<div style="position:relative; border-radius:16px; overflow:hidden; background:rgba(15,23,42,0.75); border:1px solid rgba(56,189,248,0.25); margin-bottom:10px;">' +
      '<div style="height:58px; background:linear-gradient(120deg, #0284c7, #4f46e5);"></div><div style="padding:0 16px 12px; margin-top:-30px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:flex-end;"><div class="avatar" style="width:62px; height:62px; font-size:24px; border:3px solid #0f172a; background-size:cover; background-position:center; ' + avaStyle + '">' + avaLetter + '</div>' +
        '<div style="text-align:right; background:rgba(15,23,42,0.85); padding:4px 10px; border-radius:12px; border:1px solid rgba(250,204,21,0.3);"><span style="color:#facc15; font-weight:bold; font-size:16px;">' + rInfo.scoreStr + ' ★</span> <span style="color:#94a3b8; font-size:11px;">(' + rInfo.count + ')</span></div></div>' +
        '<div style="margin-top:6px;"><b style="font-size:17px; color:#fff;">' + escapeHtmlSafe(u.nick) + '</b> • <span style="color:' + rInfo.color + '; font-size:12px; font-weight:bold;">' + rInfo.status + '</span><br><span style="color:#38bdf8; font-size:13px;">@' + escapeHtmlSafe(u.username) + '</span><p style="color:#cbd5e1; font-size:13px; margin:4px 0 0;">' + escapeHtmlSafe(u.bio || 'Пользователь sero') + '</p></div>' +
      '</div></div>' + voteHtml +
    '<div style="margin-bottom:10px;"><div style="font-size:12px; color:#94a3b8; margin-bottom:6px; font-weight:bold;">💬 Отзывы (' + rInfo.count + '):</div>' + renderReviewsListHtml(rInfo.votesList) + '</div>' +
    '<div class="link-box"><span>' + link + '</span><button class="copy-btn" onclick="copyLink(\'' + link + '\', this)">Ссылка</button></div>' +
    '<button class="start-btn" style="margin-top:8px;" onclick="closeModal(); startDM(\'' + u.username + '\');">💬 Написать сообщение</button>';
  selectVoteStar(selectedVoteScore);
  document.getElementById('modalOverlay').style.display = 'flex';
}

function openChannelSettings() {
  const ch = channelsMap[currentRoom]; if (!ch) return;
  const link = 'sero.me/@' + ch.username;
  if (!canWriteInChannel(ch)) {
    document.getElementById('modalBody').innerHTML = '<div class="gw-header"><b>📢 ' + ch.title + (ch.verified ? ' ✅' : '') + '</b><button class="close-btn" onclick="closeModal()">✕</button></div><p style="color:#cbd5e1; margin-bottom:12px;">' + ch.desc + '</p><div class="link-box"><span>' + link + '</span><button class="copy-btn" onclick="copyLink(\'' + link + '\', this)">Ссылка</button></div>';
  } else {
    document.getElementById('modalBody').innerHTML = '<div class="gw-header"><b>⚙️ Настройки канала</b><button class="close-btn" onclick="closeModal()">✕</button></div><input type="text" id="editChTitle" class="auth-input" value="' + ch.title + '"><input type="text" id="editChUser" class="auth-input" value="' + ch.username + '"><input type="text" id="editChDesc" class="auth-input" value="' + ch.desc + '"><div class="link-box"><span>' + link + '</span><button class="copy-btn" onclick="copyLink(\'' + link + '\', this)">Копировать</button></div><button class="start-btn" onclick="saveChannelSettings(\'' + ch.id + '\')">Сохранить</button>';
  }
  document.getElementById('modalOverlay').style.display = 'flex';
}

function saveChannelSettings(id) {
  const ch = channelsMap[id]; if (!ch) return;
  ch.title = document.getElementById('editChTitle').value.trim() || ch.title;
  const cleanFn = typeof safeCleanUser === 'function' ? safeCleanUser : (v => v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase());
  ch.username = cleanFn(document.getElementById('editChUser').value) || ch.username;
  ch.desc = document.getElementById('editChDesc').value.trim();
  if (db) db.ref('channels/' + id).update({ title: ch.title, username: ch.username, desc: ch.desc });
  renderSidebarLists(); switchRoom(id); closeModal();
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

  const tabUsersStyle = adminTab === 'users' ? 'background:#0284c7; color:#fff;' : 'background:rgba(30,41,59,0.8); color:#94a3b8;';
  const tabChStyle = adminTab === 'channels' ? 'background:#0284c7; color:#fff;' : 'background:rgba(30,41,59,0.8); color:#94a3b8;';
  const tabSysStyle = adminTab === 'system' ? 'background:#0284c7; color:#fff;' : 'background:rgba(30,41,59,0.8); color:#94a3b8;';

  let contentHtml = '';

  if (adminTab === 'users') {
    if (isAdm) {
      contentHtml += '<div style="background:rgba(30,41,59,0.75); padding:10px; border-radius:12px; margin-bottom:10px; border:1px solid rgba(250,204,21,0.35);">' +
        '<div style="font-size:12px; color:#facc15; font-weight:bold; margin-bottom:6px;">👑 Выдать права Админа или Модератора по @username</div>' +
        '<div style="display:flex; gap:6px;">' +
          '<input type="text" id="admQuickRoleUser" class="auth-input" style="margin:0; padding:5px 8px; font-size:12px; flex:1;" placeholder="@username">' +
          '<select id="admQuickRoleVal" class="auth-input" style="margin:0; padding:5px 6px; font-size:12px; width:125px;">' +
            '<option value="mod">🔰 Модератор</option>' +
            '<option value="admin">🛡️ Админ</option>' +
            '<option value="user">👤 Снять права</option>' +
          '</select>' +
          '<button class="copy-btn" style="padding:5px 10px; font-size:11px; font-weight:bold;" onclick="adminAssignRoleByInput()">Выдать</button>' +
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
      if (uRole === 'owner') roleTag = '<span style="color:#facc15; font-size:11px; font-weight:bold;"> [👑 Создатель]</span>';
      else if (uRole === 'admin') roleTag = '<span style="color:#facc15; font-size:11px; font-weight:bold;"> [🛡️ Админ]</span>';
      else if (uRole === 'mod') roleTag = '<span style="color:#38bdf8; font-size:11px; font-weight:bold;"> [🔰 Модератор]</span>';

      let reviewsItemsHtml = '';
      if (voteKeys.length === 0) {
        reviewsItemsHtml = '<div style="font-size:11px; color:#64748b; padding:4px 0;">Отзывов нет</div>';
      } else {
        voteKeys.forEach(vKey => {
          const v = votesObj[vKey];
          reviewsItemsHtml += '<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(9,13,22,0.6); padding:5px 8px; border-radius:8px; margin-top:4px; font-size:12px;">' +
            '<div style="overflow:hidden; text-overflow:ellipsis;"><b>' + escapeHtmlSafe(v.from || vKey) + '</b> (' + v.score + '★): <span style="color:#cbd5e1;">' + escapeHtmlSafe(v.comment || v.reason || '') + '</span></div>' +
            '<button class="leave-btn" style="padding:2px 6px; font-size:11px; margin-left:6px;" onclick="adminDeleteSingleReview(\'' + uSafe + '\', \'' + escapeHtmlSafe(vKey) + '\')" title="Удалить отзыв">✕</button>' +
          '</div>';
        });
      }

      let adminOnlyControls = '';
      if (isAdm) {
        const roleSelectHtml = (
          '<div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">' +
            '<span style="font-size:11px; color:#94a3b8;">Роль:</span>' +
            '<select id="admRoleSel_' + uSafe + '" class="auth-input" style="margin:0; padding:3px 6px; font-size:12px; flex:1;">' +
              '<option value="user" ' + (uRole === 'user' ? 'selected' : '') + '>👤 Пользователь</option>' +
              '<option value="mod" ' + (uRole === 'mod' ? 'selected' : '') + '>🔰 Модератор</option>' +
              '<option value="admin" ' + (uRole === 'admin' ? 'selected' : '') + '>🛡️ Админ</option>' +
            '</select>' +
            '<button class="copy-btn" style="padding:3px 10px; font-size:11px;" onclick="adminSetUserRole(\'' + uSafe + '\')">Выдать</button>' +
          '</div>'
        );

        adminOnlyControls =
          roleSelectHtml +
          '<div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">' +
            '<input type="text" id="admNickInp_' + uSafe + '" class="auth-input" style="margin:0; padding:4px 8px; font-size:12px; flex:1;" value="' + escapeHtmlSafe(u.nick) + '" placeholder="Новый ник">' +
            '<button class="copy-btn" style="padding:4px 9px; font-size:11px;" onclick="adminSaveUserNick(\'' + uSafe + '\')">Ник 💾</button>' +
          '</div>' +
          '<div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">' +
            '<select id="admScore_' + uSafe + '" class="auth-input" style="margin:0; padding:4px 6px; font-size:12px; width:74px;">' +
              '<option value="5">5.0 ★</option><option value="4">4.0 ★</option><option value="3">3.0 ★</option><option value="2">2.0 ★</option><option value="1">1.0 ★</option>' +
            '</select>' +
            '<input type="text" id="admReason_' + uSafe + '" class="auth-input" style="margin:0; padding:4px 8px; font-size:12px; flex:1;" placeholder="Отзыв от администрации...">' +
            '<button class="copy-btn" style="padding:4px 10px; font-size:11px;" onclick="adminForceRating(\'' + uSafe + '\')">Ок</button>' +
          '</div>';
      }

      const topBtns = isAdm ? (
        '<button class="copy-btn" style="padding:4px 8px; font-size:11px;" onclick="adminResetVotes(\'' + uSafe + '\')" title="Сбросить все отзывы">🔄 Сброс ★</button>' +
        (u.username !== myProfile.username && uRole !== 'owner' ? '<button class="leave-btn" style="padding:4px 8px; font-size:11px;" onclick="adminDeleteUser(\'' + uSafe + '\')" title="Удалить аккаунт">🗑</button>' : '')
      ) : '';
        contentHtml += '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px; margin-bottom:10px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                '<div>' +
                    '<div style="font-weight:bold; font-size:15px;">' + escapeHtmlSafe(u.nick) + ' <span style="opacity:0.6; font-weight:normal;">@' + uSafe + '</span> ' + roleTag + '</div>' +
                    '<div style="font-size:13px; color:#fbbf24; margin-top:2px;">Рейтинг: ' + rInfo.scoreStr + ' ★ (отзывов: ' + rInfo.count + ')</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' + topBtns + '</div>' +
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
                '<div style="display:flex; gap:6px;">' +
                    '<input type="text" id="admChTitle_' + chIdSafe + '" value="' + escapeHtmlSafe(ch.title) + '" placeholder="Название канала" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                    '<button onclick="adminSaveChannelInfo(\'' + chIdSafe + '\')" style="padding:6px 10px; border-radius:6px; cursor:pointer;">💾</button>' +
                '</div>' +
                '<div style="display:flex; gap:6px; align-items:center;">' +
                    '<span style="font-size:12px; opacity:0.7;">Новый владелец:</span>' +
                    '<input type="text" id="admChOwner_' + chIdSafe + '" placeholder="@username" style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                    '<button onclick="adminChangeChannelOwner(\'' + chIdSafe + '\')" style="padding:6px 10px; border-radius:6px; cursor:pointer;">Передать 👑</button>' +
                '</div>' +
            '</div>'
        ) : '';
        const chTopBtns = isAdm ? (
            '<button onclick="adminToggleChannelVerify(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">' + (ch.verified ? 'Снять ✅' : 'Выдать ✅') + '</button>' +
            '<button onclick="adminClearChannelPosts(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">🧹 Посты</button>' +
            (!isOff ? '<button onclick="adminDeleteChannel(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; background:#ef4444; color:#fff; border:none; cursor:pointer;">🗑</button>' : '')
        ) : (
            '<button onclick="adminClearChannelPosts(\'' + chIdSafe + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">🧹 Очистить посты</button>'
        );
        contentHtml += '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px; margin-bottom:10px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                '<div>' +
                    '<div style="font-weight:bold; font-size:15px;">' + escapeHtmlSafe(ch.title) + (ch.verified ? ' ✅' : '') + '</div>' +
                    '<div style="font-size:12px; opacity:0.7; margin-top:2px;">@' + escapeHtmlSafe(ch.username) + ' • Владелец: ' + escapeHtmlSafe(ownerDisp) + '</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' + chTopBtns + '</div>' +
            '</div>' +
            adminChControls +
        '</div>';
    });
} else if (isAdm) {
    contentHtml = '<div style="display:flex; flex-direction:column; gap:12px;">' +
        '<div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px;">' +
            '<div style="font-weight:bold; margin-bottom:8px;">🧹 Очистить переписку двух пользователей</div>' +
            '<div style="display:flex; gap:8px; margin-bottom:8px;">' +
                '<input type="text" id="admDmUser1" placeholder="@user1" style="flex:1; padding:8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
                '<input type="text" id="admDmUser2" placeholder="@user2" style="flex:1; padding:8px; border-radius:6px; border:1px solid #333; background:rgba(0,0,0,0.2); color:inherit;">' +
            '</div>' +
            '<button onclick="adminClearDmBetween()" style="width:100%; padding:8px; border-radius:6px; background:#f59e0b; color:#000; font-weight:bold; border:none; cursor:pointer;">🗑️ Очистить переписку этих двоих</button>' +
        '</div>' +
        '<div style="background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:8px;">' +
            '<button onclick="adminClearAllDms()" style="width:100%; padding:10px; border-radius:6px; background:#ef4444; color:#fff; font-weight:bold; border:none; cursor:pointer;">💥 Очистить ВСЕ личные переписки в базе</button>' +
            '<button onclick="localStorage.clear(); location.reload();" style="width:100%; padding:10px; border-radius:6px; background:rgba(255,255,255,0.1); color:inherit; border:none; cursor:pointer;">🔄 Сбросить локальный кэш</button>' +
        '</div>' +
    '</div>';
}

const titlePanel = isAdm ? '🛡️ Админ-панель' : '🔰 Панель модератора';
const sysTabBtn = isAdm ? '<button onclick="adminTab=\'sys\'; openAdminPanel();" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'sys' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">⚙️ База</button>' : '';

document.getElementById('modalBody').innerHTML =
    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">' +
        '<h3 style="margin:0;">' + titlePanel + ' <span style="font-size:13px; opacity:0.6; font-weight:normal;">(@' + escapeHtmlSafe(myProfile.username) + ')</span></h3>' +
        '<button onclick="document.getElementById(\'modalOverlay\').style.display=\'none\'" style="background:none; border:none; color:inherit; font-size:18px; cursor:pointer;">✕</button>' +
    '</div>' +
    '<div style="display:flex; gap:6px; margin-bottom:14px;">' +
        '<button onclick="adminTab=\'users\'; openAdminPanel();" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'users' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">👥 Пользователи (' + usersList.length + ')</button>' +
        '<button onclick="adminTab=\'channels\'; openAdminPanel();" style="flex:1; padding:8px; border-radius:8px; border:none; cursor:pointer; font-weight:bold; background:' + (adminTab === 'channels' ? '#3b82f6' : 'rgba(255,255,255,0.08)') + '; color:#fff;">📢 Каналы (' + chList.length + ')</button>' +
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
    const tEl = document.getElementById('admChTitle_' + chId), uEl = document.getElementById('admChUser_' + chId);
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
    const u1El = document.getElementById('admDmUser1'), u2El = document.getElementById('admDmUser2');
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

// Алиасы для совместимости кнопок в Админ-панели
const adminSaveChannelInfo = adminSaveChannel;
const adminToggleChannelVerify = (chId) => channelsMap[chId] && adminToggleVerify(chId, !channelsMap[chId].verified);
const adminClearDmBetween = adminWipeSpecificDM;
const adminClearAllDms = adminWipeAllDMs;

function formatLastSeen(ts) {
  if (!ts) return 'был(а) недавно';
  const diff = Math.floor((Date.now() - Number(ts)) / 1000);
  if (diff < 60) return 'был(а) только что';
  if (diff < 3600) return 'был(а) ' + Math.floor(diff / 60) + ' мин. назад';
  const d = new Date(Number(ts));
  return 'был(а) в ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function openMySettings(editMode) {
  const isEdit = Boolean(editMode), isLarge = document.body.classList.contains('large-text'), link = 'sero.me/@' + myProfile.username;
  const role = typeof getUserRole === 'function' ? getUserRole(myProfile.username) : 'user';
  const isAdm = role === 'owner' || role === 'admin';
  const isMod = role === 'mod';

  const savedZaiKey = localStorage.getItem('sero_zai_key') || '';
  const savedSberKey = localStorage.getItem('sero_gigachat_key') || '';

  const rInfo = calcUserRating(allUsersMap[myProfile.username] || myProfile);
  const avaStyle = myProfile.isImg ? 'background-image:url(' + myProfile.ava + ')' : '';
  const avaInner = myProfile.isImg ? '' : '<span style="font-size:30px;">' + myProfile.ava + '</span>';

  let roleBadge = '';
  if (isAdm) roleBadge = '<span style="background:rgba(250,204,21,0.15); border:1px solid #facc15; color:#facc15; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🛡️ Админ sero</span>';
  else if (isMod) roleBadge = '<span style="background:rgba(56,189,248,0.15); border:1px solid #38bdf8; color:#38bdf8; padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold;">🔰 Модератор</span>';

  let editBlock = '';
  if (isEdit) {
    editBlock = '<div style="margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1); max-height:42vh; overflow-y:auto; padding-right:4px;">' +
      '<div style="font-size:12px; color:#94a3b8; margin-bottom:4px;">Основные данные</div>' +
      '<input type="text" id="setNick" class="auth-input" value="' + escapeHtmlSafe(myProfile.nick) + '" placeholder="Имя">' +
      '<input type="text" id="setUser" class="auth-input" value="' + escapeHtmlSafe(myProfile.username) + '" placeholder="Юзернейм">' +
      '<input type="text" id="setBio" class="auth-input" value="' + escapeHtmlSafe(myProfile.bio || '') + '" placeholder="О себе...">' +
      '<div style="font-size:12px; color:#38bdf8; font-weight:bold; margin:10px 0 6px;">🤖 Личные ключи API (BYOK — необязательно)</div>' +
      '<input type="password" id="setZaiKey" class="auth-input" value="' + escapeHtmlSafe(savedZaiKey) + '" placeholder="Личный Z.ai API Key (оставь пустым для общего)">' +
      '<input type="password" id="setSberKey" class="auth-input" value="' + escapeHtmlSafe(savedSberKey) + '" placeholder="Личный GigaChat Auth Key (Base64)">' +
      '<label style="display:flex; align-items:center; gap:8px; margin:10px 0 12px; cursor:pointer; font-size:14px;"><input type="checkbox" id="setLargeFont" ' + (isLarge ? 'checked' : '') + '> Увеличенный шрифт в чате</label>' +
      '<div style="display:flex; gap:10px;"><button class="start-btn" style="flex:1;" onclick="saveMySettings()">💾 Сохранить</button><button class="copy-btn" style="padding:0 16px;" onclick="openMySettings(false)">Отмена</button></div></div>';
  } else {
    let staffBtnHtml = '';
    if (isAdm) staffBtnHtml = '<button class="copy-btn" style="border-color:#facc15; color:#facc15; background:rgba(250,204,21,0.15); font-weight:bold;" onclick="openAdminPanel()">🛡️ Админ-панель</button>';
    else if (isMod) staffBtnHtml = '<button class="copy-btn" style="border-color:#38bdf8; color:#38bdf8; background:rgba(56,189,248,0.15); font-weight:bold;" onclick="openAdminPanel()">🔰 Панель модератора</button>';

    const keysStatus = (savedZaiKey || savedSberKey)
      ? '<span style="color:#4ade80;">● Свои API-ключи подключены</span>'
      : '<span style="color:#94a3b8;">○ Используются общие серверные ключи ИИ</span>';

    editBlock = '<div style="font-size:12px; margin-top:10px; padding:6px 10px; border-radius:8px; background:rgba(15,23,42,0.6);">' + keysStatus + '</div>' +
      '<div style="display:flex; gap:10px; margin-top:10px;"><button class="start-btn" style="flex:1;" onclick="openMySettings(true)">✏️ Редактировать и API-ключи</button>' + staffBtnHtml + '</div>';
  }

  document.getElementById('modalBody').innerHTML =
    '<div class="gw-header"><b>👤 Мой профиль</b><button class="close-btn" onclick="closeModal()">✕</button></div>' +
    '<div style="position:relative; border-radius:16px; overflow:hidden; background:rgba(15,23,42,0.75); border:1px solid rgba(56,189,248,0.25); margin-bottom:12px;">' +
      '<div style="height:66px; background:linear-gradient(120deg, #0ea5e9, #6366f1, #a855f7);"></div>' +
      '<div style="padding:0 16px 14px; margin-top:-34px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:flex-end;"><label class="photo-upload" title="Сменить фото" style="margin:0; width:72px; height:72px; border:3px solid #0f172a; ' + avaStyle + '">' + avaInner + '<input type="file" accept="image/*" hidden onchange="updateMyPhoto(event)"></label>' + roleBadge + '</div>' +
        '<div style="margin-top:8px;"><div style="font-size:19px; font-weight:bold; color:#fff;">' + escapeHtmlSafe(myProfile.nick) + '</div><div style="font-size:13px; color:#38bdf8;">@' + escapeHtmlSafe(myProfile.username) + '</div><div style="font-size:13px; color:#cbd5e1; margin-top:4px;">' + (myProfile.bio ? escapeHtmlSafe(myProfile.bio) : '<span style="color:#64748b;">Нет описания</span>') + '</div></div>' +
      '</div></div>' +
    '<div style="background:rgba(30,41,59,0.65); border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:12px; margin-bottom:12px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><div><div style="font-size:12px; color:#94a3b8;">Мой рейтинг</div><div style="font-weight:bold; color:' + rInfo.color + '; font-size:14px;">' + rInfo.status + '</div></div>' +
      '<div style="text-align:right;"><div style="font-size:20px; font-weight:bold; color:#facc15;">' + rInfo.scoreStr + ' <span style="font-size:15px;">' + rInfo.starsVisual + '</span></div><div style="font-size:11px; color:#94a3b8;">Отзывов: ' + rInfo.count + '</div></div></div>' +
      renderReviewsListHtml(rInfo.votesList) + '</div>' +
    '<div class="link-box" style="margin:0;"><span>' + link + '</span><button class="copy-btn" onclick="copyLink(\'' + link + '\', this)">Копировать</button></div>' + editBlock;
  document.getElementById('modalOverlay').style.display = 'flex';
}

function saveMySettings() {
  myProfile.nick = document.getElementById('setNick').value.trim() || myProfile.nick;
  const cleanFn = typeof safeCleanUser === 'function' ? safeCleanUser : (v => v.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase());
  myProfile.username = cleanFn(document.getElementById('setUser').value) || myProfile.username;
  myProfile.bio = document.getElementById('setBio').value.trim();
  if (!myProfile.isImg) myProfile.ava = myProfile.nick.charAt(0).toUpperCase();

  const zaiInp = document.getElementById('setZaiKey');
  const sberInp = document.getElementById('setSberKey');
  if (zaiInp) {
    const zVal = zaiInp.value.trim();
    if (zVal) localStorage.setItem('sero_zai_key', zVal);
    else localStorage.removeItem('sero_zai_key');
  }
  if (sberInp) {
    const sVal = sberInp.value.trim();
    if (sVal) localStorage.setItem('sero_gigachat_key', sVal);
    else localStorage.removeItem('sero_gigachat_key');
  }

  const large = document.getElementById('setLargeFont').checked;
  document.body.classList.toggle('large-text', large);
  localStorage.setItem('sero_large_text', large);
  localStorage.setItem('sero_profile', JSON.stringify(myProfile));
  applyProfile();
  openMySettings(false);
}

function openPartnerProfile(uName) {
  const u = allUsersMap[uName] || { nick: uName, username: uName, bio: 'Пользователь sero', ava: uName.charAt(0).toUpperCase() };
  const link = 'sero.me/@' + u.username, rInfo = calcUserRating(u);
  const myPrevVote = (u.votes && myProfile && u.votes[myProfile.username]) ? u.votes[myProfile.username] : null;
  selectedVoteScore = myPrevVote ? myPrevVote.score : 5;
  const prevText = myPrevVote ? escapeHtmlSafe(myPrevVote.comment || myPrevVote.reason || '') : '';
  let starsHtml = '';
  for (let i = 1; i <= 5; i++) starsHtml += '<span id="starBtn_' + i + '" onclick="selectVoteStar(' + i + ')" style="color:' + (i <= selectedVoteScore ? '#facc15' : '#475569') + '; transition:0.15s;">★</span>';
  const avaStyle = (u.isImg || (typeof u.ava === 'string' && u.ava.startsWith('data:image'))) ? 'background-image:url(' + u.ava + '); color:transparent;' : '';
  const avaLetter = (u.ava && u.ava !== '📷' && !String(u.ava).startsWith('data:image')) ? u.ava : u.nick.charAt(0).toUpperCase();

  const onlineBadge = u.online
    ? '<span style="color:#4ade80; font-size:12px; font-weight:bold;">● в сети</span>'
    : '<span style="color:#94a3b8; font-size:12px;">○ ' + formatLastSeen(u.lastSeen) + '</span>';

  let voteHtml = '';
  if (myProfile && u.username !== myProfile.username) {
    const delVoteBtn = myPrevVote
      ? '<button class="leave-btn" style="padding:8px 12px; font-weight:bold;" onclick="deleteMyUserVote(\'' + u.username + '\')" title="Удалить мой отзыв">🗑 Удалить</button>'
      : '';
    voteHtml = '<div style="background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.22); border-radius:14px; padding:12px; margin-bottom:10px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><div style="font-size:24px; cursor:pointer; user-select:none; line-height:1;">' + starsHtml + '</div><div id="voteModeHint" style="font-size:12px; font-weight:bold;"></div></div>' +
            '<input type="text" id="voteCommentInput" value="' + prevText + '" placeholder="Ваш комментарий..." style="width:100%; box-sizing:border-box; padding:8px; border-radius:6px; border:1px solid #333; margin-bottom:8px;">' +
            '<div style="display:flex; gap:8px;">' +
                '<button onclick="submitUserVote(\'' + u.username + '\')" style="flex:1; padding:6px 10px; border-radius:6px; cursor:pointer;">' + (myPrevVote ? '💾 Обновить отзыв' : '✍️ Оставить отзыв') + '</button>' +
                delVoteBtn +
            '</div>' +
        '</div>';
    }
    
    document.getElementById('modalBody').innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">' +
            '<h3 style="margin:0;">Профиль пользователя</h3>' +
            '<button onclick="document.getElementById(\'modalOverlay\').style.display=\'none\'" style="background:none; border:none; color:inherit; font-size:18px; cursor:pointer;">✕</button>' +
        '</div>' +
        '<div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">' +
            '<div class="user-ava" style="width:54px; height:54px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:20px; ' + avaStyle + '">' + avaLetter + '</div>' +
            '<div>' +
                '<div style="font-size:13px; color:#fbbf24; margin-bottom:2px;">' + rInfo.scoreStr + ' ★ (' + rInfo.count + ')</div>' +
                '<div style="font-weight:bold; font-size:16px;">' + escapeHtmlSafe(u.nick) + ' • <span style="font-weight:normal; opacity:0.8;">' + rInfo.status + '</span></div>' +
                '<div style="font-size:13px; opacity:0.6;">@' + escapeHtmlSafe(u.username) + ' • ' + onlineBadge + '</div>' +
            '</div>' +
        '</div>' +
        '<div style="margin-bottom:12px; font-size:14px;">' + escapeHtmlSafe(u.bio || 'Пользователь sero') + '</div>' +
        voteHtml +
        '<div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1);">' +
            '<div style="font-weight:bold; margin-bottom:8px;">💬 Отзывы (' + rInfo.count + '):</div>' +
            '<div style="max-height:150px; overflow-y:auto;">' + renderReviewsListHtml(rInfo.votesList) + '</div>' +
        '</div>' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:14px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1);">' +
            '<span style="font-size:13px; opacity:0.7;">' + link + '</span>' +
            '<button onclick="navigator.clipboard.writeText(\'https://' + link + '\')" style="padding:4px 8px; border-radius:6px; cursor:pointer;">Ссылка</button>' +
        '</div>' +
        '<button onclick="openChatWith(\'' + u.username + '\'); document.getElementById(\'modalOverlay\').style.display=\'none\';" style="width:100%; margin-top:12px; padding:10px; border-radius:8px; font-weight:bold; cursor:pointer;">💬 Написать сообщение</button>';
        
    selectVoteStar(selectedVoteScore);
    document.getElementById('modalOverlay').style.display = 'flex';
}

// === ГАРАНТИРОВАННОЕ ОТКРЫТИЕ ПРОФИЛЯ И НАСТРОЕК ===
window.openMySettings = openMySettings;
window.saveMySettings = saveMySettings;
window.openPartnerProfile = openPartnerProfile;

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
});

// === ВНЕШНИЕ И ВНУТРЕННИЕ ССЫЛКИ (SERO-CHAT-B983E.WEB.APP + SERO://) ===
const SERO_PUBLIC_HOST = ['sero-chat-b983e', 'web', 'app'].join('.');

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
    if (typeof closeModal === 'function') closeModal();
    if (typeof switchRoom === 'function') switchRoom(chEntry.id);
    return;
  }

  if (typeof myProfile !== 'undefined' && myProfile && myProfile.username === clean) {
    if (typeof openMySettings === 'function') openMySettings(false);
  } else if (typeof openPartnerProfile === 'function') {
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

  const combinedRx = /((?:https?:\/\/)?(?:sero-chat-b983e\.web\.app|sero\.me)\/@[a-zA-Z0-9_]+|https?:\/\/[^\s<>"{}|\\^`[\]]+|(?:^|[\s(])@[a-zA-Z0-9_]{2,32})/gi;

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

// Автоматически подменяем старый sero.me/@ на рабочий домен sero-chat-b983e.web.app/@ в модалках
const _origOpenMySettingsLink = openMySettings;
openMySettings = function(editMode) {
  _origOpenMySettingsLink(editMode);
  const modal = document.getElementById('modalBody');
  if (modal) {
    modal.innerHTML = modal.innerHTML.split('sero.me/@').join('https://' + SERO_PUBLIC_HOST + '/@');
  }
};

const _origOpenPartnerProfileLink = openPartnerProfile;
openPartnerProfile = function(uName) {
  _origOpenPartnerProfileLink(uName);
  const modal = document.getElementById('modalBody');
  if (modal) {
    modal.innerHTML = modal.innerHTML.split('sero.me/@').join('https://' + SERO_PUBLIC_HOST + '/@');
    selectVoteStar(selectedVoteScore);
  }
};

const _origOpenChannelSettingsLink = openChannelSettings;
openChannelSettings = function() {
  _origOpenChannelSettingsLink();
  const modal = document.getElementById('modalBody');
  if (modal) {
    modal.innerHTML = modal.innerHTML.split('sero.me/@').join('https://' + SERO_PUBLIC_HOST + '/@');
  }
};

window.handleSeroEntityClick = handleSeroEntityClick;
window.openExternalUrlSafe = openExternalUrlSafe;
window.linkifyMessageElement = linkifyMessageElement;

window.addEventListener('DOMContentLoaded', function() {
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
});

// Слушатель внешних ссылок из main.js
try {
  const { ipcRenderer } = require('electron');
  if (ipcRenderer) {
    ipcRenderer.on('sero-deep-link', function(event, rawUrl) {
      handleSeroEntityClick(rawUrl);
    });
  }
} catch (e) {}