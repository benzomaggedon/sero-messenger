const https = require('https');
const crypto = require('crypto');

// 1. Вставьте сюда ваш бесплатный API-ключ от Z.ai (z.ai)
const ZAI_API_KEY = 'a736eb729ac34e2c93ed033e8e8aa52a.9EgHT6C6E7yEj93S';

// 2. Запасной ключ GigaChat API (Сбер) — сработает при перегрузке Z.ai (429) для текста и фото
const GIGACHAT_AUTH_KEY = 'MDFhMjJjNDUtOGM3NS03OGM3LThlMzAtNzNkODM2MGJlZmIwOmQ0ZTgzMWYzLWVmYzAtNDhkZC1hMzdjLTE3MGIwMDk3YTQ2NQ==';

const ZAI_HOST = ['api', 'z', 'ai'].join('.');
const SBER_AUTH_HOST = ['ngw', 'devices', 'sberbank', 'ru'].join('.');
const SBER_API_HOST = ['gigachat', 'devices', 'sberbank', 'ru'].join('.');

const sberAgent = new https.Agent({
  rejectUnauthorized: false
});

function sleepMs(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

const SYSTEM_PROMPT = [
  'Ты — точный ИИ-ассистент и репетитор в мессенджере sero.',
  'Отвечай строго на русском языке.',
  'Если пользователь прислал фото или скриншот с таблицей:',
  '1. Определи ориентацию таблицы: если названия величин идут в первом левом столбце (горизонтальная таблица), сохрани ИМЕННО ТАКУЮ ЖЕ структуру (строки = величины, столбцы = варианты 1, 2, 3...). Не переворачивай строки и столбцы!',
  '2. Выпиши исходные известные значения строго по каждому столбцу слева направо, отмечая пустые ячейки как [?].',
  '3. Внимание на единицы измерения: если в одной строке указан угол в градусах, а строкой ниже — угол в радианах для того же столбца, это ОДИН И ТОТ ЖЕ угол (переводи по формуле α_рад = α_град · π / 180).',
  '4. Пошагово вычисли пустые ячейки для каждого столбца от 1-го до последнего.',
  '5. В конце выведи компактную итоговую Markdown-таблицу с точно такими же строками и столбцами, как на картинке.'
].join(' ');

let aiHistory = [];
try {
  const saved = JSON.parse(localStorage.getItem('sero_ai_chat'));
  if (Array.isArray(saved) && saved.length > 0) {
    aiHistory = saved;
  }
} catch (e) {
  aiHistory = [];
}

if (aiHistory.length === 0) {
  aiHistory = [{
    type: 'msg',
    text: 'Привет! Я sero AI на базе GLM-4.6V. Задай любой вопрос или вставь скриншот через Ctrl+V — я разберу задачу и заполню таблицы.',
    author: 'sero AI',
    authorUser: 'ai',
    modelTag: 'glm-4.6v-flash',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    _key: 'ai_welcome'
  }];
  localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory));
}

let cachedAccessToken = null;
let tokenExpiresAt = 0;

function createRqUID() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function(c) {
    return (c ^ (crypto.randomBytes(1).at(0) & (15 >> (c / 4)))).toString(16);
  });
}

function sendHttpsRequest(options, postBufferOrStr) {
  return new Promise(function(resolve, reject) {
    const req = https.request(options, function(res) {
      let rawData = '';
      res.setEncoding('utf8');
      res.on('data', function(chunk) { rawData += chunk; });
      res.on('end', function() {
        try {
          const parsed = JSON.parse(rawData);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const errMsg = (parsed.error && parsed.error.message) ? parsed.error.message : (parsed.message || rawData);
            reject(new Error('HTTP ' + res.statusCode + ': ' + errMsg));
          }
        } catch (err) {
          reject(new Error('Ошибка ответа (' + res.statusCode + '): ' + rawData));
        }
      });
    });

    req.on('error', function(err) { reject(err); });
    if (postBufferOrStr) req.write(postBufferOrStr);
    req.end();
  });
}

function optimizeImageForAI(dataUrl) {
  return new Promise(function(resolve, reject) {
    const img = new Image();
    img.onload = function() {
      const maxSide = 1280;
      let w = img.width;
      let h = img.height;
      if (w > maxSide || h > maxSide) {
        if (w > h) {
          h = Math.round((h * maxSide) / w);
          w = maxSide;
        } else {
          w = Math.round((w * maxSide) / h);
          h = maxSide;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = function() { reject(new Error('Не удалось обработать изображение')); };
    img.src = dataUrl;
  });
}

// === ЗАПРОС ЧЕРЕЗ Z.AI (БЫСТРЫЙ РЕЖИМ + АВТОПОВТОР ПРИ HTTP 429) ===
async function askZaiModels(userMessage, historyMessages, optimizedImageUrl, customZaiKey) {
  const activeKey = (customZaiKey || ZAI_API_KEY || '').trim();
  if (!activeKey || activeKey === 'ВАШ_ZAI_KEY_СЮДА') {
    throw new Error('NO_ZAI_KEY');
  }

  let userContent = userMessage;
  const modelId = optimizedImageUrl ? 'glm-4.6v-flash' : 'glm-4.7-flash';

  if (optimizedImageUrl) {
    userContent = [
      { type: 'image_url', image_url: { url: optimizedImageUrl } },
      { type: 'text', text: userMessage }
    ];
  }

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...(historyMessages || []),
    { role: 'user', content: userContent }
  ];

  // Для картинок делаем 2 быстрые попытки перед переключением на GigaChat
  const waitTimes = optimizedImageUrl ? new Array(2000, 3500) : new Array(2500, 4500, 7000);
  const maxAttempts = waitTimes.length + 1;
  let lastErr = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const payload = JSON.stringify({
        model: modelId,
        messages: messages,
        thinking: { type: 'disabled' },
        temperature: 0.15,
        max_tokens: 4096
      });

      const options = {
        hostname: ZAI_HOST,
        port: 443,
        path: '/api/paas/v4/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': 'Bearer ' + activeKey,
          'Content-Length': Buffer.byteLength(payload)
        }
      };

      const response = await sendHttpsRequest(options, payload);
      const firstChoice = response.choices ? response.choices.at(0) : null;
      const msgObj = firstChoice ? firstChoice.message : null;
      const replyContent = (msgObj && msgObj.content) ? msgObj.content.trim() : '';

      if (replyContent) {
        return { text: replyContent, model: modelId };
      }
      throw new Error('Пустой ответ от Z.ai');
    } catch (err) {
      lastErr = err;
      console.warn('[Z.ai retry ' + (attempt + 1) + '] ' + modelId + ':', err.message);
      const isAuthErr = err.message && (err.message.includes('401') || err.message.includes('403'));
      if (!isAuthErr && attempt < waitTimes.length) {
        await sleepMs(waitTimes.at(attempt));
      } else {
        break;
      }
    }
  }

  throw lastErr || new Error('Сервер Z.ai временно перегружен, попробуйте через несколько секунд');
}

// === ЗАПАСНОЙ ЗАПРОС ЧЕРЕЗ GIGACHAT API (ТЕКСТ + ФОТО) ===
async function getGigaChatToken(customAuthKey) {
  const activeKey = (customAuthKey || GIGACHAT_AUTH_KEY || '').trim();
  if (!activeKey || activeKey === 'ВАШ_GIGACHAT_KEY_СЮДА') {
    throw new Error('Не указан ключ Z.ai или GigaChat в файле ai.js');
  }

  if (!customAuthKey && cachedAccessToken && Date.now() < tokenExpiresAt - 60000) {
    return cachedAccessToken;
  }

  const body = 'scope=GIGACHAT_API_PERS';
  const options = {
    hostname: SBER_AUTH_HOST,
    port: 9443,
    path: '/api/v2/oauth',
    method: 'POST',
    agent: sberAgent,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
      'RqUID': createRqUID(),
      'Authorization': 'Basic ' + activeKey,
      'Content-Length': Buffer.byteLength(body)
    }
  };

  const data = await sendHttpsRequest(options, body);
  if (!customAuthKey) {
    cachedAccessToken = data.access_token;
    tokenExpiresAt = data.expires_at || (Date.now() + 29 * 60 * 1000);
  }
  return data.access_token;
}

async function uploadImageToGigaChat(token, optimizedDataUrl) {
  const commaIdx = optimizedDataUrl.indexOf(',');
  const base64Data = commaIdx !== -1 ? optimizedDataUrl.slice(commaIdx + 1) : optimizedDataUrl;
  const imgBuffer = Buffer.from(base64Data, 'base64');

  const boundary = '----SeroBoundary' + Date.now().toString(16);
  const crlf = '\r\n';

  const partFileHeader = Buffer.from(
    '--' + boundary + crlf +
    'Content-Disposition: form-data; name="file"; filename="screenshot.jpg"' + crlf +
    'Content-Type: image/jpeg' + crlf + crlf,
    'utf8'
  );

  const partPurpose = Buffer.from(
    crlf + '--' + boundary + crlf +
    'Content-Disposition: form-data; name="purpose"' + crlf + crlf +
    'general' + crlf +
    '--' + boundary + '--' + crlf,
    'utf8'
  );

  const multipartBody = Buffer.concat([partFileHeader, imgBuffer, partPurpose]);

  const options = {
    hostname: SBER_API_HOST,
    port: 443,
    path: '/api/v1/files',
    method: 'POST',
    agent: sberAgent,
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      'Accept': 'application/json',
      'Authorization': 'Bearer ' + token,
      'Content-Length': multipartBody.length
    }
  };

  const uploadRes = await sendHttpsRequest(options, multipartBody);
  if (!uploadRes || !uploadRes.id) {
    throw new Error('GigaChat не вернул ID загруженного изображения');
  }
  return uploadRes.id;
}

async function sendGigaChatCompletion(token, modelName, messages) {
  const payload = JSON.stringify({
    model: modelName,
    messages: messages,
    temperature: 0.25,
    max_tokens: 2048
  });

  const options = {
    hostname: SBER_API_HOST,
    port: 443,
    path: '/api/v1/chat/completions',
    method: 'POST',
    agent: sberAgent,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': 'Bearer ' + token,
      'Content-Length': Buffer.byteLength(payload)
    }
  };

  const response = await sendHttpsRequest(options, payload);
  const firstChoice = response.choices ? response.choices.at(0) : null;
  if (firstChoice && firstChoice.message && firstChoice.message.content) {
    return { text: firstChoice.message.content, model: modelName };
  }
  throw new Error('Пустой ответ от ' + modelName);
}

async function askGigaChatFallback(userMessage, historyMessages, optimizedImageUrl, customSberKey) {
  const token = await getGigaChatToken(customSberKey);
  if (optimizedImageUrl) {
    const fileId = await uploadImageToGigaChat(token, optimizedImageUrl);
    const imgMessages = [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: userMessage || 'Разбери изображение и реши задачу.',
        attachments: [fileId]
      }
    ];
    try {
      return await sendGigaChatCompletion(token, 'GigaChat-Pro', imgMessages);
    } catch (proErr) {
      console.warn('[GigaChat-Pro fallback to GigaChat]:', proErr.message);
      return await sendGigaChatCompletion(token, 'GigaChat', imgMessages);
    }
  }
  const textMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...(historyMessages || []),
    { role: 'user', content: userMessage }
  ];
  return await sendGigaChatCompletion(token, 'GigaChat', textMessages);
}

// Единая точка входа: Z.ai -> резервный GigaChat (для текста и картинок)
function getActiveAIProvider() {
  return localStorage.getItem('sero_ai_provider') || 'zai';
}

function setActiveAIProvider(provider) {
  localStorage.setItem('sero_ai_provider', provider);
  if (typeof renderCurrentRoom === 'function' && currentRoom === 'ai') {
    renderCurrentRoom(true);
  }
}
window.setActiveAIProvider = setActiveAIProvider;

async function askSeroAI(userMessage, historyMessages, imageDataUrl) {
  const provider = getActiveAIProvider();
  const customZaiKey = localStorage.getItem('sero_zai_key') || null;
  const customSberKey = localStorage.getItem('sero_gigachat_key') || null;
  const optimizedUrl = imageDataUrl ? await optimizeImageForAI(imageDataUrl) : null;

  const hasZai = Boolean((customZaiKey || ZAI_API_KEY || '').trim()) &&
    (customZaiKey || ZAI_API_KEY).trim() !== 'ВАШ_ZAI_KEY_СЮДА';
  const hasSber = Boolean((customSberKey || GIGACHAT_AUTH_KEY || '').trim()) &&
    (customSberKey || GIGACHAT_AUTH_KEY).trim() !== 'ВАШ_GIGACHAT_KEY_СЮДА';

  // Если выбран GigaChat
  if (provider === 'gigachat') {
    if (!hasSber) {
      throw new Error('Ключ GigaChat не указан в файле ai.js');
    }
    return await askGigaChatFallback(userMessage, historyMessages, optimizedUrl, customSberKey);
  }

  // Если выбран Z.ai (по умолчанию)
  if (hasZai) {
    try {
      return await askZaiModels(userMessage, historyMessages, optimizedUrl, customZaiKey);
    } catch (zaiErr) {
      if (hasSber) {
        return await askGigaChatFallback(userMessage, historyMessages, optimizedUrl, customSberKey);
      }
      throw zaiErr;
    }
  }

  return await askGigaChatFallback(userMessage, historyMessages, optimizedUrl, customSberKey);
}

function saveAndRenderAI() {
  if (aiHistory.length > 40) {
    aiHistory = aiHistory.slice(-40);
  }
  try {
    localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory));
  } catch (e) {
    aiHistory = aiHistory.filter(function(m) { return m.type !== 'image'; }).slice(-20);
    localStorage.setItem('sero_ai_chat', JSON.stringify(aiHistory));
  }
  if (typeof renderCurrentRoom === 'function' && currentRoom === 'ai') {
    renderCurrentRoom(true);
  }
}

async function handleAIMessage(userText) {
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const myNick = (typeof myProfile !== 'undefined' && myProfile) ? myProfile.nick : 'Вы';
  const myUser = (typeof myProfile !== 'undefined' && myProfile) ? myProfile.username : 'user';
  aiHistory.push({
    type: 'msg',
    text: userText,
    author: myNick,
    authorUser: myUser,
    time: nowTime,
    key: 'ai_u' + Date.now()
  });
  const contextMsgs = aiHistory
    .filter(function(m) { return (!m.type || m.type === 'msg') && m._key !== 'ai_welcome' && !m._isTyping; })
    .slice(-11, -1)
    .map(function(m) {
      return {
        role: m.authorUser === 'ai' ? 'assistant' : 'user',
        content: m.text
      };
    });
  const typingKey = 'ai_typing_' + Date.now();
  aiHistory.push({
    type: 'msg',
    text: '⏳ Думаю...',
    author: 'sero AI',
    authorUser: 'ai',
    modelTag: 'glm-4.7-flash',
    time: '',
    _key: typingKey,
    _isTyping: true
  });
  saveAndRenderAI();
  try {
    const res = await askSeroAI(userText, contextMsgs, null);
    aiHistory = aiHistory.filter(function(m) { return m._key !== typingKey; });
    aiHistory.push({
      type: 'msg',
      text: res.text,
      modelTag: res.model,
      author: 'sero AI',
      authorUser: 'ai',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      key: 'ai_b' + Date.now()
    });
  } catch (err) {
    console.error('[sero AI Error]:', err);
    aiHistory = aiHistory.filter(function(m) { return m._key !== typingKey; });
    aiHistory.push({
      type: 'msg',
      text: '⚠️ Ошибка: ' + err.message,
      author: 'sero AI',
      authorUser: 'ai',
      modelTag: 'glm-4.7-flash',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      key: 'ai_err' + Date.now()
    });
  }
  saveAndRenderAI();
}

async function handleAIImage(dataUrl, promptText) {
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const myNick = (typeof myProfile !== 'undefined' && myProfile) ? myProfile.nick : 'Вы';
  const myUser = (typeof myProfile !== 'undefined' && myProfile) ? myProfile.username : 'user';
  aiHistory.push({
    type: 'image',
    img: dataUrl,
    text: '🖼️ Скриншот',
    author: myNick,
    authorUser: myUser,
    time: nowTime,
    key: 'ai_img' + Date.now()
  });
  const typingKey = 'ai_typing_' + Date.now();
  aiHistory.push({
    type: 'msg',
    text: '🔍 Анализирую изображение и решаю задачу...',
    author: 'sero AI',
    authorUser: 'ai',
    modelTag: 'glm-4.6v-flash',
    time: '',
    _key: typingKey,
    _isTyping: true
  });
  saveAndRenderAI();
  try {
    const res = await askSeroAI(promptText, [], dataUrl);
    aiHistory = aiHistory.filter(function(m) { return m._key !== typingKey; });
    aiHistory.push({
      type: 'msg',
      text: res.text,
      modelTag: res.model,
      author: 'sero AI',
      authorUser: 'ai',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      key: 'ai_b' + Date.now()
    });
  } catch (err) {
    console.error('[sero AI Image Error]:', err);
    aiHistory = aiHistory.filter(function(m) { return m._key !== typingKey; });
    aiHistory.push({
      type: 'msg',
      text: '⚠️ Не удалось распознать изображение: ' + err.message,
      author: 'sero AI',
      authorUser: 'ai',
      modelTag: 'glm-4.6v-flash',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      key: 'ai_err' + Date.now()
    });
  }
  saveAndRenderAI();
}
// === ПРЕМИАЛЬНОЕ ОФОРМЛЕНИЕ ОТВЕТОВ И ВЛОЖЕННЫХ ДРОБЕЙ ===
function copyAiSnippet(btn, encodedText) {
  try {
    const raw = decodeURIComponent(encodedText);
    navigator.clipboard.writeText(raw);
    const prev = btn.textContent;
    btn.textContent = 'Скопировано';
    btn.classList.add('copied');
    setTimeout(function() {
      btn.textContent = prev;
      btn.classList.remove('copied');
    }, 1500);
  } catch (e) {}
}
window.copyAiSnippet = copyAiSnippet;

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function readBraceGroup(str, startIdx) {
  if (str.charAt(startIdx) !== '{') return null;
  let depth = 0;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str.charAt(i);
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return { content: str.slice(startIdx + 1, i), nextIdx: i + 1 };
      }
    }
  }
  return null;
}

function buildMathFragment(rawStr) {
  const frag = document.createDocumentFragment();
  const BS = String.fromCharCode(92);
  const DLR = String.fromCharCode(36);
  let s = String(rawStr || '');
  s = s.split(DLR + DLR).join('');
  s = s.split(DLR).join('');
  s = s.split(BS + '(').join('').split(BS + ')').join('');
  s = s.split(BS + '[').join('').split(BS + ']').join('');
  const rxDeg1 = new RegExp(BS + '^' + BS + '{?' + BS + BS + '(?:circ|deg)' + BS + '}?', 'g');
  s = s.replace(rxDeg1, '°');
  const rxText = new RegExp(BS + BS + '(?:text|mathrm)' + BS + '{([^{}]+)' + BS + '}', 'g');
  s = s.replace(rxText, '\$1');
  const rxBb = new RegExp(BS + BS + 'mathbb' + BS + '{([^{}]+)' + BS + '}', 'g');
  s = s.replace(rxBb, '\$1');
  const symMap = [
    ['pi', 'π'], ['alpha', 'α'], ['beta', 'β'], ['gamma', 'γ'],
    ['phi', 'φ'], ['cdot', ' · '], ['times', ' × '], ['approx', ' ≈ '],
    ['neq', ' ≠ '], ['leq', ' ≤ '], ['le', ' ≤ '], ['geq', ' ≥ '], ['ge', ' ≥ '],
    ['pm', ' ± '], ['infty', '∞'], ['deg', '°'], ['circ', '°'],
    ['in', ' ∈ '], ['quad', '   '], ['qquad', '     '],
    ['sin', 'sin'], ['cos', 'cos'], ['tan', 'tg'], ['tg', 'tg'],
    ['cot', 'ctg'], ['ctg', 'ctg'], ['ln', 'ln'], ['log', 'log'],
    ['left', ''], ['right', '']
  ];
  for (let i = 0; i < symMap.length; i++) {
    const pair = symMap.at(i);
    const rxSym = new RegExp(BS + BS + pair.at(0) + '(?![a-zA-Z])', 'g');
    s = s.replace(rxSym, pair.at(1));
  }
  const rxSqrt = new RegExp(BS + BS + 'sqrt' + BS + '{([^{}]+)' + BS + '}', 'g');
  s = s.replace(rxSqrt, '√(\$1)');
  const fracTag1 = BS + 'dfrac';
  const fracTag2 = BS + 'frac';
  let idx = 0;
  while (idx < s.length) {
    const pos1 = s.indexOf(fracTag1, idx);
    const pos2 = s.indexOf(fracTag2, idx);
    let pos = -1;
    let tagLen = 0;
    if (pos1 !== -1 && (pos2 === -1 || pos1 <= pos2)) {
      pos = pos1;
      tagLen = fracTag1.length;
    } else if (pos2 !== -1) {
      pos = pos2;
      tagLen = fracTag2.length;
    }
    if (pos === -1) {
      appendInlineFormatted(frag, s.slice(idx));
      break;
    }
    if (pos > idx) {
      appendInlineFormatted(frag, s.slice(idx, pos));
    }
    const numGroup = readBraceGroup(s, pos + tagLen);
    const denGroup = numGroup ? readBraceGroup(s, numGroup.nextIdx) : null;
    if (numGroup && denGroup) {
      const fracSpan = makeEl('span', 'ai-frac');
      const numSpan = makeEl('span', 'ai-frac-num');
      numSpan.appendChild(buildMathFragment(numGroup.content));
      const denSpan = makeEl('span', 'ai-frac-den');
      denSpan.appendChild(buildMathFragment(denGroup.content));
      fracSpan.appendChild(numSpan);
      fracSpan.appendChild(denSpan);
      frag.appendChild(fracSpan);
      idx = denGroup.nextIdx;
    } else {
      appendInlineFormatted(frag, s.slice(pos, pos + tagLen));
      idx = pos + tagLen;
    }
  }
  return frag;
}

function appendInlineFormatted(frag, textChunk) {
  if (!textChunk) return;
  const BS = String.fromCharCode(92);
  const tokenRx = new RegExp(
    '(' + BS + '^(?:' + BS + '{[^{}]+' + BS + '}|[0-9a-zA-Zа-яА-Я])' +
    '|_(?:' + BS + '{[^{}]+' + BS + '}|[0-9a-zA-Zа-яА-Я])' +
    '|' + BS + '*' + BS + '*[^*]+' + BS + '*' + BS + '*' +
    '|`[^`]+`)',
    'g'
  );
  const parts = textChunk.split(tokenRx);
  for (let i = 0; i < parts.length; i++) {
    const part = parts.at(i);
    if (!part) continue;
    if (part.startsWith('^')) {
      frag.appendChild(makeEl('sup', '', part.slice(1).replace(/^{|}\$/g, '')));
      continue;
    }
    if (part.startsWith('_')) {
      frag.appendChild(makeEl('sub', '', part.slice(1).replace(/^{|}\$/g, '')));
      continue;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = makeEl('strong', 'ai-key-term');
      strong.appendChild(buildMathFragment(part.slice(2, -2)));
      frag.appendChild(strong);
      continue;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      frag.appendChild(makeEl('code', 'ai-inline-code', part.slice(1, -1)));
      continue;
    }
    const cleanText = part.replace(/\*{2,}/g, '');
    if (cleanText) {
      frag.appendChild(document.createTextNode(cleanText));
    }
  }
}

function buildTableElement(tableLines) {
  const rows = tableLines
    .map(function(l) {
      return l.trim().replace(/^\||\|\$/g, '').split('|').map(function(c) { return c.trim(); });
    })
    .filter(function(cells) {
      return cells.length > 0 && !cells.every(function(c) { return /^[-:\s—–]+\$/.test(c); });
    });
  if (rows.length === 0) return null;
  const plainTsv = rows.map(function(r) { return r.join('\t'); }).join('\n');
  const encodedTsv = encodeURIComponent(plainTsv);
  const card = makeEl('div', 'ai-table-card');
  const toolbar = makeEl('div', 'ai-table-toolbar');
  toolbar.appendChild(makeEl('span', '', 'Таблица'));
  const copyBtn = makeEl('button', 'ai-copy-mini', 'Копировать');
  copyBtn.onclick = function() { copyAiSnippet(copyBtn, encodedTsv); };
  toolbar.appendChild(copyBtn);
  card.appendChild(toolbar);
  const wrap = makeEl('div', 'ai-table-wrap');
  const table = makeEl('table', 'ai-table');
  const thead = makeEl('thead');
  const headTr = makeEl('tr');
  rows.at(0).forEach(function(h) {
    const th = makeEl('th');
    th.appendChild(buildMathFragment(h));
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);
  table.appendChild(thead);
  const tbody = makeEl('tbody');
  for (let i = 1; i < rows.length; i++) {
    const tr = makeEl('tr');
    rows.at(i).forEach(function(cell) {
      const td = makeEl('td');
      if (/^[0-9.,≈\s%+-]+\$/.test(cell) || cell.includes('frac') || cell.includes('pi') || cell.includes('^')) {
        td.className = 'ai-num-cell';
      }
      td.appendChild(buildMathFragment(cell));
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  card.appendChild(wrap);
  return card;
}

function buildAIResponseElement(rawText) {
  const container = makeEl('div', 'ai-clean-body');
  const rawLines = String(rawText || '').split('\n');
  const lines = [];
  let repeatCount = 0;
  let lastPattern = '';
  for (let r = 0; r < rawLines.length; r++) {
    const cur = rawLines.at(r);
    const pattern = cur.replace(/\d+/g, '#').trim();
    if (pattern.length > 12 && pattern === lastPattern) {
      repeatCount++;
      if (repeatCount >= 4) continue;
    } else {
      repeatCount = 0;
      lastPattern = pattern;
    }
    lines.push(cur);
  }
  let tableBuf = [];
  let inCodeBlock = false;
  let codeLang = '';
  let codeBuf = [];
  const flushTable = function() {
    if (tableBuf.length > 0) {
      const tblEl = buildTableElement(tableBuf);
      if (tblEl) container.appendChild(tblEl);
      tableBuf = [];
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines.at(i);
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      flushTable();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLang = trimmed.slice(3).trim() || 'Код';
        codeBuf = [];
      } else {
        inCodeBlock = false;
        const rawCode = codeBuf.join('\n');
        const encodedCode = encodeURIComponent(rawCode);
        const codeCard = makeEl('div', 'ai-code-card');
        const codeHead = makeEl('div', 'ai-code-head');
        codeHead.appendChild(makeEl('span', '', codeLang));
        const cBtn = makeEl('button', 'ai-copy-mini', 'Копировать');
        cBtn.onclick = function() { copyAiSnippet(cBtn, encodedCode); };
        codeHead.appendChild(cBtn);
        codeCard.appendChild(codeHead);
        const pre = makeEl('pre', 'ai-code-block');
        pre.appendChild(makeEl('code', '', rawCode));
        codeCard.appendChild(pre);
        container.appendChild(codeCard);
      }
      continue;
    }
    if (inCodeBlock) {
      codeBuf.push(line);
      continue;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushTable();
      continue;
    }
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      tableBuf.push(trimmed);
      continue;
    } else {
      flushTable();
    }
    if (/^#{1,6}\s+/.test(trimmed)) {
      const title = trimmed.replace(/^#{1,6}\s+/, '').replace(/\*/g, '').replace(/[📌📝✅]/g, '').trim();
      const head = makeEl('div', 'ai-clean-heading');
      head.appendChild(buildMathFragment(title));
      container.appendChild(head);
      continue;
    }
    const stepMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (stepMatch) {
      const row = makeEl('div', 'ai-clean-step');
      row.appendChild(makeEl('span', 'ai-clean-num', stepMatch.at(1) + '.'));
      const stepTxt = makeEl('div', 'ai-clean-step-text');
      stepTxt.appendChild(buildMathFragment(stepMatch.at(2)));
      row.appendChild(stepTxt);
      container.appendChild(row);
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      const bRow = makeEl('div', 'ai-clean-bullet');
      bRow.appendChild(makeEl('span', 'ai-clean-dot', '•'));
      const bTxt = makeEl('div', 'ai-clean-bullet-text');
      bTxt.appendChild(buildMathFragment(trimmed.replace(/^[-*•]\s+/, '')));
      bRow.appendChild(bTxt);
      container.appendChild(bRow);
      continue;
    }
    if (trimmed === '') {
      container.appendChild(makeEl('div', 'ai-clean-gap'));
    } else {
      const p = makeEl('div', 'ai-clean-line');
      p.appendChild(buildMathFragment(line));
      container.appendChild(p);
    }
  }
  flushTable();
  return container;
}

window.addEventListener('DOMContentLoaded', function() {
  if (typeof window.appendMessage === 'function') {
    const origAppendMessage = window.appendMessage;
    window.appendMessage = function(data, isPost, skipScroll) {
      origAppendMessage(data, isPost, skipScroll);
      if (typeof currentRoom !== 'undefined' && currentRoom === 'ai' && data && data.authorUser === 'ai' && (!data.type || data.type === 'msg')) {
        const chatEl = document.getElementById('chat');
        const lastRow = chatEl ? chatEl.lastElementChild : null;
        const msgBubble = lastRow ? lastRow.querySelector('.msg.in') : null;
        if (msgBubble) {
          msgBubble.classList.add('ai-pro-surface');
          const timeDiv = msgBubble.querySelector('div[style*="text-align:right"]');
          const reactDiv = msgBubble.querySelector('.react-bar');
          const badgesDiv = msgBubble.querySelector('div[style*="flex-wrap:wrap"]');
          const encodedFull = encodeURIComponent(data.text || '');
          msgBubble.innerHTML = '';
                    const topbar = makeEl('div', 'ai-pro-topbar');
          const brand = makeEl('div', 'ai-pro-brand');
          brand.appendChild(makeEl('span', 'ai-pulse-dot'));
          brand.appendChild(makeEl('span', '', 'sero AI'));
          const shortModel = (data.modelTag || 'glm-4.6v-flash').split('/').pop();
          brand.appendChild(makeEl('span', 'ai-model-tag', shortModel));
          topbar.appendChild(brand);

          const actionsWrap = makeEl('div', '');
          actionsWrap.style.cssText = 'display:flex; align-items:center; gap:6px;';

          const curProv = getActiveAIProvider();
          const switchWrap = makeEl('div', '');
          switchWrap.style.cssText = 'display:inline-flex; background:rgba(255,255,255,0.06); border-radius:6px; padding:2px; border:1px solid rgba(255,255,255,0.08);';

          const btnZai = makeEl('button', '', 'Z.ai');
          btnZai.style.cssText = 'border:none; border-radius:4px; padding:2px 7px; font-size:11px; cursor:pointer; font-weight:600; ' +
            (curProv === 'zai' ? 'background:#3b82f6; color:#fff;' : 'background:transparent; color:rgba(255,255,255,0.6);');
          btnZai.onclick = function() { setActiveAIProvider('zai'); };

          const btnGiga = makeEl('button', '', 'GigaChat');
          btnGiga.style.cssText = 'border:none; border-radius:4px; padding:2px 7px; font-size:11px; cursor:pointer; font-weight:600; ' +
            (curProv === 'gigachat' ? 'background:#10b981; color:#fff;' : 'background:transparent; color:rgba(255,255,255,0.6);');
          btnGiga.onclick = function() { setActiveAIProvider('gigachat'); };

          switchWrap.appendChild(btnZai);
          switchWrap.appendChild(btnGiga);
          actionsWrap.appendChild(switchWrap);

          const copyAllBtn = makeEl('button', 'ai-copy-mini', 'Копировать ответ');
          copyAllBtn.onclick = function() { copyAiSnippet(copyAllBtn, encodedFull); };
          actionsWrap.appendChild(copyAllBtn);

          topbar.appendChild(actionsWrap);
          msgBubble.appendChild(topbar);

          msgBubble.appendChild(buildAIResponseElement(data.text));
          if (timeDiv) msgBubble.appendChild(timeDiv);
          if (badgesDiv) msgBubble.appendChild(badgesDiv);
          if (reactDiv) msgBubble.appendChild(reactDiv);
        }
      }
    };
  }
});
window.aiHistory = aiHistory;
window.handleAIMessage = handleAIMessage;
window.handleAIImage = handleAIImage;
window.askSeroAI = askSeroAI;
