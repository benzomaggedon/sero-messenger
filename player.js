let playlist = [
  { title: 'sero Synthwave Vibe', dur: 90, size: 'Встроенный трек', url: null },
  { title: 'Night Drive Lo-Fi', dur: 135, size: 'Встроенный трек', url: null }
];
let currentIdx = 0, isPlaying = false, isRepeat = false, dragIdx = null;
let synthTime = 0, synthTimer = null, audioCtx = null, synthInt = null;
const audio = document.getElementById('audioPlayer');

function fmtTime(sec) {
  if (!sec || isNaN(sec)) return '00:00';
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function renderPlaylist() {
  const list = document.getElementById('playlistItems');
  if (!list) return;
  list.innerHTML = '';
  if (!playlist.length) {
    list.innerHTML = '<div style="text-align:center; color:#9ca3af; padding:16px; font-size:13px;">Плейлист пуст. Добавь MP3 сверху!</div>';
    return;
  }
  playlist.forEach((tr, i) => {
    const active = i === currentIdx;
    const item = document.createElement('div');
    item.className = `pl-item ${active ? 'active' : ''}`;
    item.draggable = true;
    item.ondragstart = () => { dragIdx = i; item.classList.add('dragging'); };
    item.ondragend = () => item.classList.remove('dragging');
    item.ondragover = (e) => e.preventDefault();
    item.ondrop = () => {
      if (dragIdx === null || dragIdx === i) return;
      const moved = playlist.splice(dragIdx, 1).at(0);
      if (moved) playlist.splice(i, 0, moved);
      if (currentIdx === dragIdx) currentIdx = i;
      renderPlaylist();
    };
    const clickAction = active ? 'togglePlay()' : `playTrack(${i})`;
    item.innerHTML = `
      <div class="pl-left" onclick="${clickAction}">
        <div class="pl-play-icon">${active && isPlaying ? '⏸' : '▶'}</div>
        <div><b>${tr.title}</b><br><small style="color:#9ca3af;">${fmtTime(tr.dur)} • ${tr.size}</small></div>
      </div>
      <div class="pl-right">
        <button class="del-track-btn" onclick="deleteTrack(event, ${i})" title="Удалить трек">🗑️</button>
        <span class="drag-handle" title="Перетащить">☰</span>
      </div>`;
    list.appendChild(item);
  });
}

function deleteTrack(e, idx) {
  e.stopPropagation();
  const wasPlaying = (idx === currentIdx && isPlaying);
  const removed = playlist.splice(idx, 1).at(0);
  if (removed && removed.url) {
    URL.revokeObjectURL(removed.url);
  }

  if (!playlist.length) {
    isPlaying = false;
    if (audio) { audio.pause(); audio.src = ''; }
    stopSynth();
    synthTime = 0;
    document.getElementById('trackTitle').textContent = '🎵 Плейлист пуст';
    document.getElementById('playBtn').textContent = '▶';
    document.getElementById('seekBar').value = 0;
    const timeEl = document.getElementById('trackTime') || document.getElementById('timeLabel');
    if (timeEl) timeEl.textContent = '00:00 / 00:00';
    renderPlaylist();
    return;
  }

  if (idx < currentIdx) currentIdx--;
  else if (idx === currentIdx) {
    currentIdx = currentIdx % playlist.length;
    if (wasPlaying) { playTrack(currentIdx); return; }
    document.getElementById('trackTitle').textContent = '🎵 ' + playlist.at(currentIdx).title;
    synthTime = 0;
  }
  updateSeek();
  renderPlaylist();
}

function addTracks(e) {
  const files = e.target && e.target.files ? Array.from(e.target.files) : [];
  if (!files.length) return;
  const wasEmpty = playlist.length === 0;
  files.forEach(f => {
    const url = URL.createObjectURL(f);
    const obj = { title: f.name.replace(/\.[^/.]+$/, ""), dur: 0, size: (f.size / 1048576).toFixed(1) + ' MB', url };
    const tmp = new Audio(url);
    tmp.onloadedmetadata = () => { obj.dur = tmp.duration; renderPlaylist(); updateSeek(); };
    playlist.push(obj);
  });
  if (wasEmpty && playlist.length) {
    currentIdx = 0;
    document.getElementById('trackTitle').textContent = '🎵 ' + playlist.at(0).title;
  }
  e.target.value = '';
  renderPlaylist();
}

function togglePlaylist() {
  document.getElementById('playlistModal').classList.toggle('open');
  renderPlaylist();
}

function toggleRepeat() {
  isRepeat = !isRepeat;
  document.getElementById('repeatBtn').classList.toggle('active', isRepeat);
}

function playTrack(idx, keepTime = false) {
  if (!playlist.length) return;
  currentIdx = idx;
  isPlaying = true;
  const tr = playlist.at(idx);
  document.getElementById('trackTitle').textContent = '🎵 ' + tr.title;
  document.getElementById('playBtn').textContent = '⏸';
  stopSynth();
  if (audio) audio.pause();
  if (tr.url && audio) {
    if (audio.src !== tr.url) audio.src = tr.url;
    audio.play();
  } else {
    if (!keepTime) synthTime = 0;
    startSynth(tr.dur);
  }
  updateSeek();
  renderPlaylist();
}

function togglePlay() {
  if (!playlist.length) return;
  if (!isPlaying) { playTrack(currentIdx, true); return; }
  isPlaying = false;
  document.getElementById('playBtn').textContent = '▶';
  if (audio) audio.pause();
  stopSynth();
  renderPlaylist();
}

function updateSeek() {
  const bar = document.getElementById('seekBar');
  const timeEl = document.getElementById('trackTime');
  const tr = playlist.at(currentIdx);

  const cur = (tr && tr.url && audio) ? (audio.currentTime || 0) : synthTime;
  const dur = (tr && tr.url && audio && isFinite(audio.duration)) ? audio.duration : (tr ? tr.dur : 90);

  if (bar) bar.value = dur > 0 ? Math.round((cur / dur) * 100) : 0;
  if (timeEl) timeEl.textContent = fmtTime(cur) + ' / ' + fmtTime(dur);
}

function seekAudio(val) {
  const tr = playlist.at(currentIdx);
  if (!tr) return;
  const pct = Number(val) / 100;
  if (tr.url && audio && isFinite(audio.duration)) {
    audio.currentTime = pct * audio.duration;
  } else {
    synthTime = Math.round(pct * (tr.dur || 90));
  }
  updateSeek();
}

function onTrackEnded() {
  if (!playlist.length) return;
  playTrack(isRepeat ? currentIdx : (currentIdx + 1) % playlist.length);
}

function startSynth(maxDur) {
  stopSynth();
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const notes = [220, 261.6, 329.6, 392];
  let s = 0;
  synthInt = setInterval(() => {
    if (!audioCtx || audioCtx.state === 'closed') return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = notes.at(s++ % notes.length);
    g.gain.setValueAtTime(0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.3);
  }, 450);
  synthTimer = setInterval(() => {
    synthTime += 0.5;
    if (synthTime >= maxDur) { onTrackEnded(); return; }
    updateSeek();
  }, 500);
}

function stopSynth() {
  clearInterval(synthInt);
  clearInterval(synthTimer);
  if (audioCtx && audioCtx.state !== 'closed') {
    audioCtx.close().catch(function() {});
  }
  audioCtx = null;
}