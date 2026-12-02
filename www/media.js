let mediaRecorder = null, audioChunks = [], isRecording = false;
let pendingAttachment = null;

function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' ГБ';
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
  return Math.max(1, Math.round(bytes / 1024)) + ' КБ';
}

function ensureAttachmentTray() {
  let tray = document.getElementById('attachmentTray');
  if (tray) return tray;
  const inputArea = document.getElementById('inputArea');
  if (!inputArea || !inputArea.parentNode) return null;
  tray = document.createElement('div');
  tray.id = 'attachmentTray';
  inputArea.parentNode.insertBefore(tray, inputArea);
  return tray;
}

function renderAttachmentTray() {
  const tray = ensureAttachmentTray();
  if (!tray) return;
  if (!pendingAttachment) {
    tray.classList.remove('has-items');
    tray.innerHTML = '';
    return;
  }
  tray.classList.add('has-items');
  tray.innerHTML = '';

  const card = document.createElement('div');
  card.className = 'att-card';

  const actions = document.createElement('div');
  actions.className = 'att-actions';

  if (pendingAttachment.kind === 'image') {
    const viewBtn = document.createElement('button');
    viewBtn.className = 'att-act-btn';
    viewBtn.title = 'Просмотр';
    viewBtn.textContent = '👁';
    viewBtn.onclick = function() {
      if (typeof openImagePreview === 'function') openImagePreview(pendingAttachment.previewUrl);
    };
    actions.appendChild(viewBtn);
  }

  const delBtn = document.createElement('button');
  delBtn.className = 'att-act-btn danger';
  delBtn.title = 'Удалить вложение';
  delBtn.textContent = '🗑';
  delBtn.onclick = clearPendingAttachment;
  actions.appendChild(delBtn);

  const thumbBox = document.createElement('div');
  thumbBox.className = 'att-thumb-box';
  if (pendingAttachment.kind === 'image') {
    const img = document.createElement('img');
    img.src = pendingAttachment.previewUrl;
    thumbBox.appendChild(img);
  } else {
    const icon = document.createElement('div');
    icon.className = 'att-file-icon';
    icon.textContent = '📄';
    thumbBox.appendChild(icon);
  }

  const nameEl = document.createElement('div');
  nameEl.className = 'att-name';
  nameEl.title = pendingAttachment.name;
  nameEl.textContent = pendingAttachment.name;

  card.appendChild(actions);
  card.appendChild(thumbBox);
  card.appendChild(nameEl);
  tray.appendChild(card);
}

function clearPendingAttachment() {
  pendingAttachment = null;
  renderAttachmentTray();
}
window.clearPendingAttachment = clearPendingAttachment;

async function uploadLargeFileToCloud(file) {
  try {
    if (typeof firebase !== 'undefined' && typeof firebase.storage === 'function') {
      const ref = firebase.storage().ref('uploads/' + Date.now() + '_' + file.name);
      const snap = await ref.put(file);
      return await snap.ref.getDownloadURL();
    }
    const isOver200Mb = file.size > 200 * 1024 * 1024;
    const host = isOver200Mb ? ['litterbox', 'catbox', 'moe'].join('.') : ['catbox', 'moe'].join('.');
    const apiPath = isOver200Mb ? '/resources/internals/api.php' : '/user/api.php';
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    if (isOver200Mb) form.append('time', '72h');
    form.append('fileToUpload', file, file.name);

    const res = await fetch('https://' + host + apiPath, { method: 'POST', body: form });
    const txt = (await res.text()).trim();
    return txt.startsWith('http') ? txt : '';
  } catch (err) {
    return '';
  }
}

function sendImageFile(e) {
  const file = e.target.files && e.target.files.item(0);
  if (!file) return;
  const sizeLabel = formatFileSize(file.size);
  const isImg = file.type && file.type.startsWith('image/');

  if (isImg) {
    const reader = new FileReader();
    reader.onload = function() {
      pendingAttachment = {
        kind: 'image',
        name: file.name || ('photo_' + Date.now() + '.jpg'),
        sizeLabel: sizeLabel,
        fileObj: file,
        previewUrl: reader.result
      };
      renderAttachmentTray();
    };
    reader.readAsDataURL(file);
  } else {
    pendingAttachment = {
      kind: 'file',
      name: file.name,
      sizeLabel: sizeLabel,
      fileObj: file,
      previewUrl: ''
    };
    renderAttachmentTray();
  }
  e.target.value = '';
}

async function flushPendingAttachment(captionText) {
  const att = pendingAttachment;
  if (!att) return false;
  clearPendingAttachment();

  if (att.kind === 'image' && typeof currentRoom !== 'undefined' && currentRoom === 'ai' && typeof handleAIImage === 'function') {
    const prompt = captionText || 'Что изображено на этом скриншоте? Разбери подробно и реши задачу, если она есть.';
    handleAIImage(att.previewUrl, prompt);
    return true;
  }

  if (att.kind === 'file') {
    if (att.fileObj && att.fileObj.size > 2 * 1024 * 1024) {
      const inp = document.getElementById('msgInput');
      const oldPh = inp ? inp.placeholder : 'Написать сообщение...';
      if (inp) inp.placeholder = '⏳ Загрузка файла (' + att.sizeLabel + ')...';
      const cloudUrl = await uploadLargeFileToCloud(att.fileObj);
      if (inp) inp.placeholder = oldPh;
      const finalUrl = cloudUrl || URL.createObjectURL(att.fileObj);
      dispatchPayload({ type: 'file', fileData: finalUrl, fileName: att.name, fileSize: att.sizeLabel, text: '📎 Файл: ' + att.name });
    } else if (att.fileObj) {
      const reader = new FileReader();
      reader.onload = function() {
        dispatchPayload({ type: 'file', fileData: reader.result, fileName: att.name, fileSize: att.sizeLabel, text: '📎 Файл: ' + att.name });
      };
      reader.readAsDataURL(att.fileObj);
    }
    if (captionText) dispatchPayload({ type: 'msg', text: captionText });
    return true;
  }

  if (att.kind === 'image') {
    if (att.fileObj && att.fileObj.size > 2 * 1024 * 1024) {
      const cloudUrl = await uploadLargeFileToCloud(att.fileObj);
      dispatchPayload({ type: 'image', img: cloudUrl || att.previewUrl, text: '🖼️ Изображение' });
    } else {
      dispatchPayload({ type: 'image', img: att.previewUrl, text: '🖼️ Изображение' });
    }
    if (captionText) dispatchPayload({ type: 'msg', text: captionText });
    return true;
  }
  return false;
}
window.flushPendingAttachment = flushPendingAttachment;
window.hasPendingAttachment = function() { return Boolean(pendingAttachment); };

async function toggleVoiceRecord() {
  const btn = document.getElementById('micBtn');
  if (!isRecording) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];
      mediaRecorder.ondataavailable = function(ev) { if (ev.data.size > 0) audioChunks.push(ev.data); };
      mediaRecorder.onstop = function() {
        const blob = new Blob(audioChunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = function() {
          dispatchPayload({ type: 'voice', audio: reader.result, text: '🎤 Голосовое сообщение' });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(function(t) { t.stop(); });
      };
      mediaRecorder.start();
      isRecording = true;
      if (btn) { btn.classList.add('mic-recording'); btn.textContent = '⏹'; }
    } catch (err) {
      alert('Нет доступа к микрофону! Проверь разрешения приложения.');
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    if (btn) { btn.classList.remove('mic-recording'); btn.textContent = '🎤'; }
  }
}

document.addEventListener('paste', function(e) {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (let i = 0; i < items.length; i++) {
    const item = items.item(i);
    if (item && item.type && item.type.startsWith('image/')) {
      e.preventDefault();
      const file = item.getAsFile();
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function() {
        pendingAttachment = {
          kind: 'image',
          name: 'image_' + Date.now() + '.jpg',
          sizeLabel: formatFileSize(file.size),
          fileObj: file,
          previewUrl: reader.result
        };
        renderAttachmentTray();
      };
      reader.readAsDataURL(file);
      break;
    }
  }
});