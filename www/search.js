function cleanUsername(raw) {
  return (raw || '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'user' + Math.floor(Math.random() * 999);
}

function normUser(raw) {
  return (raw || '').toString().replace(/^@+/, '').trim().toLowerCase();
}

function renderSearchAvatar(ava, fallback = '👤', extraStyle = '') {
  if (ava && (ava.startsWith('data:image') || ava.startsWith('http'))) {
    return `<div class="avatar" style="width:32px; height:32px; background-image:url('${ava}'); background-size:cover; background-position:center; ${extraStyle}"></div>`;
  }
  return `<div class="avatar" style="width:32px; height:32px; font-size:14px; ${extraStyle}">${ava || fallback}</div>`;
}

async function handleSearch(q) {
  const box = document.getElementById('searchResults');
  if (!box) return;
  const query = normUser(q);
  if (!query) {
    box.style.display = 'none';
    return;
  }

  // Если локальная карта пользователей ещё пуста — подтягиваем напрямую из Firebase
  if ((!window.allUsersMap || Object.keys(allUsersMap).length === 0) && typeof db !== 'undefined') {
    try {
      const snap = await db.ref('users').once('value');
      const data = snap.val() || {};
      window.allUsersMap = {};
      Object.entries(data).forEach(([key, val]) => {
        if (!val) return;
        const uname = normUser(val.username || key);
        allUsersMap[uname] = { ...val, username: uname };
      });
    } catch (e) {
      console.error('Ошибка подгрузки пользователей при поиске:', e);
    }
  }

  let html = '';
  const myUname = myProfile ? normUser(myProfile.username) : '';

  Object.entries(allUsersMap || {}).forEach(([key, u]) => {
    if (!u) return;
    const uname = normUser(u.username || key);
    const nick = (u.nick || uname).toString();
    if (!uname || (myUname && uname === myUname)) return;

    if (uname.includes(query) || nick.toLowerCase().includes(query)) {
      html += `<div class="search-item" onclick="startDM('${uname}')">
        ${renderSearchAvatar(u.ava, '👤')}
        <div><b>${nick}</b><br><small style="color:#38bdf8;">@${uname}</small></div>
      </div>`;
    }
  });

  Object.entries(channelsMap || {}).forEach(([key, c]) => {
    if (!c) return;
    const chId = c.id || key;
    const chUname = normUser(c.username || chId);
    const chTitle = (c.title || chUname).toString();

    if (chUname.includes(query) || chTitle.toLowerCase().includes(query)) {
      html += `<div class="search-item" onclick="openChannelFromSearch('${chId}')">
        ${renderSearchAvatar(c.ava, '📢', 'background-color:#0ea5e9;')}
        <div><b>${chTitle} ${c.verified ? '✅' : ''}</b><br><small style="color:#38bdf8;">@${chUname}</small></div>
      </div>`;
    }
  });

  box.innerHTML = html || '<div style="padding:10px; color:#94a3b8; font-size:12px;">Никого не найдено</div>';
  box.style.display = 'block';
}

function openChannelFromSearch(id) {
  const inp = document.getElementById('globalSearch');
  const box = document.getElementById('searchResults');
  if (inp) inp.value = '';
  if (box) box.style.display = 'none';
  if (id === 'official' && typeof toggleOfficialSub === 'function') toggleOfficialSub(true);
  switchRoom(id);
}

function startDM(targetUsername) {
  const cleanTarget = normUser(targetUsername);
  if (!cleanTarget) return;

  const inp = document.getElementById('globalSearch');
  const box = document.getElementById('searchResults');
  if (inp) inp.value = '';
  if (box) box.style.display = 'none';

  if (!Array.isArray(window.activeDMs)) window.activeDMs = [];
  if (!activeDMs.includes(cleanTarget)) {
    activeDMs.push(cleanTarget);
    localStorage.setItem('sero_dms', JSON.stringify(activeDMs));
  }
  renderSidebarLists();
  switchRoom('dm_' + cleanTarget);
}

function formatTextLinks(text) {
  return (text || '').replace(/(@[a-zA-Z0-9_]+|sero\.me\/@[a-zA-Z0-9_]+)/g, (match) => {
    const u = normUser(match.replace('sero.me/@', ''));
    return `<span class="mention" onclick="openByUsername('${u}')">${match}</span>`;
  });
}

function openByUsername(rawU) {
  const u = normUser(rawU);
  const foundCh = Object.values(channelsMap || {}).find(c => c && normUser(c.username) === u);
  if (foundCh) {
    if (foundCh.id === 'official' && typeof toggleOfficialSub === 'function') toggleOfficialSub(true);
    switchRoom(foundCh.id);
    return;
  }
  if (allUsersMap && allUsersMap[u]) {
    openPartnerProfile(u);
    return;
  }
  startDM(u);
}