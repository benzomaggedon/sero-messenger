let mediaRecorder = null, audioChunks = [], isRecording = false;
let pendingAttachment = null;

function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' ГБ';
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
  return Math.max(1, Math.round(bytes / 1024)) + ' КБ';
}

// Создаём панель вложений прямо над #inputArea (как в Discord)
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
      if (typeof openImagePreview === 'function') {
        openImagePreview(pendingAttachment.previewUrl);
      }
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
if(getComputedStyle(tray).position==="static")tray.style.position="relative";const cb=document.createElement("button");cb.type="button";cb.className="sero-tray-close";cb.textContent="\u00d7";cb.title="Убрать вложение";cb.style.cssText="position:absolute;top:10px;right:12px;width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,0.15);background:rgba(30,41,59,0.9);color:#cbd5e1;font-size:15px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;z-index:20";cb.onclick=e=>{e.stopPropagation();window.clearPendingAttachment();};tray.appendChild(cb);

  const inp = document.getElementById('msgInput');
  if (inp) inp.focus();
}

function clearPendingAttachment() {
  pendingAttachment = null;
  renderAttachmentTray();
}
window.clearPendingAttachment = clearPendingAttachment;

function uploadLargeFileToCloud(file) {
  return new Promise(function(resolve) {
    try {
      const fs = require('fs');
      const https = require('https');
      const filePath = file.path;

      if (typeof firebase !== 'undefined' && typeof firebase.storage === 'function') {
        const ref = firebase.storage().ref('uploads/' + Date.now() + '_' + file.name);
        ref.put(file).then(function(snap) { return snap.ref.getDownloadURL(); }).then(function(url) { resolve(url); }).catch(function() { resolve(''); });
        return;
      }

      if (!filePath || !fs.existsSync(filePath)) return resolve('');

      const isOver200Mb = file.size > 200 * 1024 * 1024;
      const host = isOver200Mb
        ? ['litterbox', 'catbox', 'moe'].join('.')
        : ['catbox', 'moe'].join('.');
      const apiPath = isOver200Mb ? '/resources/internals/api.php' : '/user/api.php';
      const boundary = '----SeroUploadBoundary' + Date.now();

      let head = '--' + boundary + '\r\n' +
        'Content-Disposition: form-data; name="reqtype"\r\n\r\nfileupload\r\n';
      if (isOver200Mb) {
        head += '--' + boundary + '\r\n' +
          'Content-Disposition: form-data; name="time"\r\n\r\n72h\r\n';
      }
      head += '--' + boundary + '\r\n' +
        'Content-Disposition: form-data; name="fileToUpload"; filename="' + encodeURIComponent(file.name) + '"\r\n' +
        'Content-Type: application/octet-stream\r\n\r\n';

      const tail = '\r\n--' + boundary + '--\r\n';
      const totalLen = Buffer.byteLength(head) + file.size + Buffer.byteLength(tail);

      const req = https.request({
        hostname: host,
        port: 443,
        path: apiPath,
        method: 'POST',
        headers: {
          'Content-Type': 'multipart/form-data; boundary=' + boundary,
          'Content-Length': totalLen
        }
      }, function(res) {
        let resp = '';
        res.on('data', function(c) { resp += c; });
        res.on('end', function() {
          const cleanUrl = resp.trim();
          if (cleanUrl.startsWith('http')) resolve(cleanUrl);
          else resolve('');
        });
      });

      req.on('error', function() { resolve(''); });
      req.write(head);

      const stream = fs.createReadStream(filePath);
      stream.on('end', function() {
        req.write(tail);
        req.end();
      });
      stream.on('error', function() {
        req.destroy();
        resolve('');
      });
      stream.pipe(req, { end: false });
    } catch (err) {
      resolve('');
    }
  });
}

// === ВЫБОР ФАЙЛА ИЛИ ФОТО ЧЕРЕЗ СКРЕПКУ (СТАВИТ В ОЧЕРЕДЬ КАК В DISCORD) ===
function sendImageFile(e) {
  const file = e.target.files && e.target.files.item(0);
  if (!file) return;

  const MAX_15_GB = 15 * 1024 * 1024 * 1024;
  if (file.size > MAX_15_GB) {
    alert('Файл превышает лимит 15 ГБ!');
    e.target.value = '';
    return;
  }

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

// === ОТПРАВКА ВЛОЖЕНИЯ ВМЕСТЕ С ТЕКСТОМ ПО НАЖАТИЮ ENTER ИЛИ КНОПКИ ===
async function flushPendingAttachment(captionText) {
  const att = pendingAttachment;
  if (!att) return false;
  clearPendingAttachment();

  // Если мы в чате с ИИ и прикреплена картинка — отправляем фото + подпись на анализ
  if (att.kind === 'image' && typeof currentRoom !== 'undefined' && currentRoom === 'ai' && typeof handleAIImage === 'function') {
    const prompt = captionText || 'Что изображено на этом скриншоте? Разбери подробно и реши задачу, если она есть.';
    handleAIImage(att.previewUrl, prompt);
    return true;
  }

  // Если прикреплён обычный файл
  if (att.kind === 'file') {
    if (att.fileObj && att.fileObj.size > 2 * 1024 * 1024) {
      const inp = document.getElementById('msgInput');
      const oldPh = inp ? inp.placeholder : 'Написать сообщение...';
      if (inp) inp.placeholder = '⏳ Загрузка файла (' + att.sizeLabel + ')...';
      const cloudUrl = await uploadLargeFileToCloud(att.fileObj);
      if (inp) inp.placeholder = oldPh;
      const finalUrl = cloudUrl || URL.createObjectURL(att.fileObj);
      dispatchPayload({
        type: 'file',
        fileData: finalUrl,
        fileName: att.name,
        fileSize: att.sizeLabel,
        text: '📎 Файл: ' + att.name
      });
    } else if (att.fileObj) {
      const reader = new FileReader();
      reader.onload = function() {
        dispatchPayload({
          type: 'file',
          fileData: reader.result,
          fileName: att.name,
          fileSize: att.sizeLabel,
          text: '📎 Файл: ' + att.name
        });
      };
      reader.readAsDataURL(att.fileObj);
    }
    if (captionText) dispatchPayload({ type: 'msg', text: captionText });
    return true;
  }

  // Если прикреплена картинка в ЛС или канал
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

// === ЗАПИСЬ ГОЛОСОВОГО СООБЩЕНИЯ ===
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
      if (btn) {
        btn.classList.add('mic-recording');
        btn.textContent = '⏹';
      }
    } catch (err) {
      alert('Нет доступа к микрофону! Проверь разрешения приложения в настройках.');
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    if (btn) {
      btn.classList.remove('mic-recording');
        btn.textContent = '🎤';
    }
}
}

// === БЫСТРАЯ ВСТАВКА СКРИНШОТА ИЗ БУФЕРА ПО CTRL + V БЕЗ ЛАГОВ ===
document.addEventListener('paste', function(e) {
    try {
        const { clipboard } = require('electron');
        const formats = clipboard.availableFormats();
        const hasImg = formats.some(function(f) { return f.startsWith('image/'); });
        if (!hasImg) return;
        e.preventDefault();
        // Выполняем чтение и сжатие в JPEG асинхронно, чтобы окно не зависало
        setTimeout(function() {
            const img = clipboard.readImage();
            if (!img || img.isEmpty()) return;
            const jpegBuf = img.toJPEG(85);
            const dataUrl = 'data:image/jpeg;base64,' + jpegBuf.toString('base64');
            pendingAttachment = {
                kind: 'image',
                name: 'screenshot_' + new Date().toTimeString().slice(0, 8).replace(/:/g, '-') + '.jpg',
                sizeLabel: formatFileSize(jpegBuf.length),
                fileObj: null,
                previewUrl: dataUrl
            };
            renderAttachmentTray();
        }, 0);
    } catch (err) {
        console.warn('Clipboard paste error:', err);
    }
});

(function initImgbbChatOptimizer() {
  if (typeof dispatchPayload !== 'function') return;
  const _origDispatch = dispatchPayload;

  dispatchPayload = async function(payload) {
    if (payload && payload.type === 'image' && typeof payload.img === 'string' && payload.img.startsWith('data:image')) {
      try {
        const compressed = typeof compressImageDataUrl === 'function'
          ? await compressImageDataUrl(payload.img, 1280, 0.82)
          : payload.img;
        const base64Body = compressed.split(',').at(1);
        if (base64Body) {
          const imgbbHost = ['api', 'imgbb', 'com'].join('.');
          const formData = new FormData();
          formData.append('image', base64Body);
          const resp = await fetch('https://' + imgbbHost + '/1/upload?key=28acaf69a5d0f983cd321e90057e5cf6', {
            method: 'POST',
            body: formData
          });
          if (resp.ok) {
            const json = await resp.json();
            const uploadedUrl = json && json.data && json.data.url;
            if (uploadedUrl) {
              payload.img = uploadedUrl;
            }
          }
        }
      } catch (err) {
        console.warn('ImgBB fallback на base64:', err);
      }
    }
    return _origDispatch(payload);
  };
})();