const ADMIN_USERNAMES = ["benzo"];

const fbHost = ['sero-chat-b983e-default-rtdb', 'firebaseio', 'com'].join('.');
const fbAuthDomain = ['sero-chat-b983e', 'firebaseapp', 'com'].join('.');
const fbBucket = ['sero-chat-b983e', 'firebasestorage', 'app'].join('.');

const firebaseConfig = {
  apiKey: "AIzaSyDb9-EuOxR59mxdWv-AlCjeHRF0AwpW9HM",
  authDomain: fbAuthDomain,
  databaseURL: 'https://' + fbHost,
  projectId: "sero-chat-b983e",
  storageBucket: fbBucket,
  messagingSenderId: "896088424661",
  appId: "1:896088424661:web:be1e7a1f1666b59359225c"
};

let db = null;
let auth = null;

function initFirebaseServices() {
  try {
    if (typeof firebase !== 'undefined') {
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      if (!db && typeof firebase.database === 'function') {
        db = firebase.database();
      }
      if (!auth && typeof firebase.auth === 'function') {
        auth = firebase.auth();
      }
    }
  } catch (e) {
    console.error("Firebase init error:", e);
  }
}

initFirebaseServices();

if (!auth && typeof document !== 'undefined') {
  const sdkVer = (typeof firebase !== 'undefined' && firebase.SDK_VERSION) ? firebase.SDK_VERSION : '10.12.2';
  const cdnHost = ['www', 'gstatic', 'com'].join('.');
  const isV8 = sdkVer.startsWith('8.');
  const fileName = isV8 ? 'firebase-auth.js' : 'firebase-auth-compat.js';
  const s = document.createElement('script');
  s.src = 'https://' + cdnHost + '/firebasejs/' + sdkVer + '/' + fileName;
  s.onload = initFirebaseServices;
  document.head.appendChild(s);
}

const EMAILJS_HOST = ['api', 'emailjs', 'com'].join('.');
const EMAILJS_SEND_URL = 'https://' + EMAILJS_HOST + '/api/v1.0/email/send';
const EMAILJS_ACCOUNTS = [
  { serviceId: 'service_ku3h6a1', templateId: 'template_3fgft4e', publicKey: 'WVS0BVOVV9XShgdlB' }
  // Можно добавить второй резервный аккаунт: { serviceId: 'service_xxx', templateId: 'template_xxx', publicKey: 'xxx' }
];
const IMGBB_KEY = '28acaf69a5d0f983cd321e90057e5cf6';

let authMode = 'login';
let pendingAuthData = null;
let generatedOtpCode = '';
let otpExpireTime = 0;
let otpResendTimer = null;
let otpCooldownEnd = 0;
let isSendingOtp = false;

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

function checkDailyOtpLimit() {
  const today = new Date().toISOString().slice(0, 10);
  const raw = JSON.parse(localStorage.getItem('sero_otp_daily') || '{}');
  if (raw.date !== today) return true;
  return (raw.count || 0) < 4;
}

function incrementDailyOtpLimit() {
  const today = new Date().toISOString().slice(0, 10);
  const raw = JSON.parse(localStorage.getItem('sero_otp_daily') || '{}');
  const nextCount = raw.date === today ? (raw.count || 0) + 1 : 1;
  localStorage.setItem('sero_otp_daily', JSON.stringify({ date: today, count: nextCount }));
}

function compressImageDataUrl(dataUrl, maxSide, quality) {
  return new Promise(function(resolve) {
    const img = new Image();
    img.onload = function() {
      let w = img.width || maxSide;
      let h = img.height || maxSide;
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
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality || 0.8));
      } else {
        resolve(dataUrl);
      }
    };
    img.onerror = function() { resolve(dataUrl); };
    img.src = dataUrl;
  });
}

async function getEmailAvatarPath(nick) {
  const cleanNick = String(nick || 'U').trim();
  const initial = cleanNick.charAt(0).toUpperCase() || 'U';
  let imageBase64 = '';

  if (tempProfile && tempProfile.isImg && tempProfile.ava) {
    const compressed = await compressImageDataUrl(tempProfile.ava, 128, 0.82);
    imageBase64 = compressed.split(',').at(1) || '';
  } else if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, 96, 96);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, 48, 50);
      imageBase64 = canvas.toDataURL('image/png').split(',').at(1) || '';
    }
  }

  if (!imageBase64) return '';

  try {
    const imgbbHost = ['api', 'imgbb', 'com'].join('.');
    const formData = new FormData();
    formData.append('image', imageBase64);

    const resp = await fetch('https://' + imgbbHost + '/1/upload?key=' + IMGBB_KEY, {
      method: 'POST',
      body: formData
    });

    if (resp.ok) {
      const json = await resp.json();
      const imgUrl = json && json.data && json.data.url;
      if (imgUrl) return imgUrl;
    }
  } catch (e) {
    console.warn('Ошибка загрузки превью в ImgBB:', e);
  }

  return '';
}

function startOtpResendCooldown(seconds) {
  const resendBtn = document.getElementById('otpResendBtn');
  if (!resendBtn) return;

  if (otpResendTimer) clearInterval(otpResendTimer);
  otpCooldownEnd = Date.now() + seconds * 1000;

  const updateBtnState = function() {
    const left = Math.ceil((otpCooldownEnd - Date.now()) / 1000);
    if (left <= 0) {
      clearInterval(otpResendTimer);
      otpResendTimer = null;
      resendBtn.disabled = false;
      resendBtn.style.opacity = '1';
      resendBtn.style.cursor = 'pointer';
      resendBtn.style.textDecoration = 'underline';
      resendBtn.textContent = 'Отправить код ещё раз';
    } else {
      resendBtn.disabled = true;
      resendBtn.style.opacity = '0.5';
      resendBtn.style.cursor = 'not-allowed';
      resendBtn.style.textDecoration = 'none';
      resendBtn.textContent = 'Повторить через ' + left + ' сек.';
    }
  };

  updateBtnState();
  otpResendTimer = setInterval(updateBtnState, 1000);
}

async function sendHtmlOtpViaMailer(targetEmail, nick, username) {
  if (isSendingOtp) return;
  if (!checkDailyOtpLimit()) {
    setAuthError('Превышен суточный лимит запросов кода с этого устройства. Попробуйте завтра.');
    return;
  }
  if (Date.now() < otpCooldownEnd) {
    const waitSec = Math.ceil((otpCooldownEnd - Date.now()) / 1000);
    setAuthError('Подождите ' + waitSec + ' сек. перед повторной отправкой.');
    return;
  }

  isSendingOtp = true;
  const resendBtn = document.getElementById('otpResendBtn');
  if (resendBtn) {
    resendBtn.disabled = true;
    resendBtn.textContent = 'Отправка...';
  }

  try {
    generatedOtpCode = String(Math.floor(100000 + Math.random() * 900000));
    otpExpireTime = Date.now() + 10 * 60 * 1000;

    const now = new Date();
    const timeStr = now.toLocaleDateString('ru-RU') + ' в ' + now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const cleanUser = String(username || '').replace(/^@+/, '') || 'user';
    const avatarUrl = await getEmailAvatarPath(nick);

    let sentOk = false;
    let lastErr = 'Ошибка отправки письма';

    for (let i = 0; i < EMAILJS_ACCOUNTS.length; i++) {
      const acc = EMAILJS_ACCOUNTS.at(i);
      const resp = await fetch(EMAILJS_SEND_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: acc.serviceId,
          template_id: acc.templateId,
          user_id: acc.publicKey,
          template_params: {
            to_email: targetEmail,
            nick: nick || 'пользователь',
            username: cleanUser,
            code: generatedOtpCode,
            time: timeStr,
            avatar_url: avatarUrl
          }
        })
      });

      if (resp.ok) {
        sentOk = true;
        break;
      } else {
        lastErr = await resp.text();
      }
    }

    if (!sentOk) {
      throw new Error(lastErr);
    }

    incrementDailyOtpLimit();
    setAuthError('Код подтверждения отправлен на ' + targetEmail + ' (если письма нет во «Входящих», проверьте папку «Спам»).', true);
    startOtpResendCooldown(60);
  } finally {
    isSendingOtp = false;
  }
}

async function validateEmailStrict(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const basicRx = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
  if (!basicRx.test(email) || email.includes('..')) {
    return { ok: false, msg: 'Некорректный формат почты. Проверьте адрес на опечатки.' };
  }

  const parts = email.split('@');
  const localPart = parts.at(0);
  const domainPart = parts.at(1);

  if (!localPart || !domainPart) {
    return { ok: false, msg: 'Укажите корректный адрес электронной почты.' };
  }

  const typoMap = {
    'gmal.com': 'gmail.com',
    'gmial.com': 'gmail.com',
    'gamil.com': 'gmail.com',
    'gnail.com': 'gmail.com',
    'gmail.ru': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmail.con': 'gmail.com',
    'yadex.ru': 'yandex.ru',
    'yandx.ru': 'yandex.ru',
    'yandex.ry': 'yandex.ru',
    'yandex.con': 'yandex.ru',
    'mal.ru': 'mail.ru',
    'mial.ru': 'mail.ru',
    'mail.ry': 'mail.ru',
    'mail.con': 'mail.ru',
    'bk.ry': 'bk.ru',
    'inbox.ry': 'inbox.ru',
    'list.ry': 'list.ru'
  };

  if (typoMap[domainPart]) {
    return {
      ok: false,
      msg: 'Опечатка в домене почты. Возможно, вы имели в виду ' + localPart + '@' + typoMap[domainPart] + '?'
    };
  }

  try {
    const dnsHost = ['dns', 'google'].join('.');
    const resp = await fetch('https://' + dnsHost + '/resolve?name=' + encodeURIComponent(domainPart) + '&type=MX');
    if (resp.ok) {
      const dnsData = await resp.json();
      if (dnsData.Status !== 0 || !dnsData.Answer || dnsData.Answer.length === 0) {
        return { ok: false, msg: 'Почтовый домен @' + domainPart + ' не существует или не принимает письма.' };
      }
    }
  } catch (e) {}

  return { ok: true, email: email };
}

function setAuthError(msg, isSuccess) {
  const errEl = document.getElementById('authErrorBox');
  if (!errEl) return;
  if (!msg) {
    errEl.style.display = 'none';
    errEl.textContent = '';
    return;
  }
  errEl.style.display = 'block';
  errEl.style.color = isSuccess ? '#4ade80' : '#f87171';
  errEl.style.borderColor = isSuccess ? 'rgba(74, 222, 128, 0.35)' : 'rgba(248, 113, 113, 0.35)';
  errEl.textContent = msg;
}

function switchAuthMode(mode) {
  authMode = mode;
  pendingAuthData = null;
  generatedOtpCode = '';
  otpCooldownEnd = 0;
  if (otpResendTimer) {
    clearInterval(otpResendTimer);
    otpResendTimer = null;
  }
  setAuthError('');

  const isReg = mode === 'register';
  const tabLogin = document.getElementById('tabAuthLogin');
  const tabReg = document.getElementById('tabAuthReg');
  const regFields = document.getElementById('authRegFields');
  const otpBlock = document.getElementById('authOtpBlock');
  const mainFields = document.getElementById('authMainFields');
  const submitBtn = document.getElementById('authSubmitBtn');
  const forgotBtn = document.getElementById('authForgotBtn');
  const emailInp = document.getElementById('emailInput');

  if (tabLogin) {
    tabLogin.style.background = !isReg ? '#0284c7' : 'rgba(30,41,59,0.85)';
    tabLogin.style.color = !isReg ? '#fff' : '#94a3b8';
  }
  if (tabReg) {
    tabReg.style.background = isReg ? '#0284c7' : 'rgba(30,41,59,0.85)';
    tabReg.style.color = isReg ? '#fff' : '#94a3b8';
  }
  if (mainFields) mainFields.style.display = 'block';
  if (otpBlock) otpBlock.style.display = 'none';
  if (regFields) regFields.style.display = isReg ? 'block' : 'none';
  if (submitBtn) submitBtn.textContent = isReg ? 'Получить код на почту' : 'Войти в sero';
  if (forgotBtn) forgotBtn.style.display = isReg ? 'none' : 'inline-block';
  if (emailInp) emailInp.placeholder = isReg ? 'Почта (Email)' : 'Почта (Email) или @username';
}

function initAuthScreenUI() {
  const authScreen = document.getElementById('authScreen');
  if (!authScreen || document.getElementById('authTabsWrap')) return;
  const box = authScreen.querySelector('.auth-box') || authScreen;

  const nickInp = document.getElementById('nickInput');
  const userInp = document.getElementById('userInput');
  const avaPrev = document.getElementById('avaPreview');
  const photoLabel = avaPrev ? avaPrev.closest('label') : null;
  const oldBtn = box.querySelector('.start-btn');

  const tabsWrap = document.createElement('div');
  tabsWrap.id = 'authTabsWrap';
  tabsWrap.style.cssText = 'display:flex; gap:8px; margin-bottom:14px;';

  const btnLogin = document.createElement('button');
  btnLogin.id = 'tabAuthLogin';
  btnLogin.type = 'button';
  btnLogin.textContent = 'Вход';
  btnLogin.style.cssText = 'flex:1; padding:8px; border-radius:10px; border:none; font-weight:bold; cursor:pointer; transition:0.15s;';
  btnLogin.onclick = function() { switchAuthMode('login'); };

  const btnReg = document.createElement('button');
  btnReg.id = 'tabAuthReg';
  btnReg.type = 'button';
  btnReg.textContent = 'Регистрация';
  btnReg.style.cssText = 'flex:1; padding:8px; border-radius:10px; border:none; font-weight:bold; cursor:pointer; transition:0.15s;';
  btnReg.onclick = function() { switchAuthMode('register'); };

  tabsWrap.appendChild(btnLogin);
  tabsWrap.appendChild(btnReg);

  const mainFields = document.createElement('div');
  mainFields.id = 'authMainFields';

  const regFields = document.createElement('div');
  regFields.id = 'authRegFields';
  if (photoLabel) regFields.appendChild(photoLabel);
  if (nickInp) regFields.appendChild(nickInp);
  if (userInp) regFields.appendChild(userInp);

  const emailInp = document.createElement('input');
  emailInp.id = 'emailInput';
  emailInp.type = 'email';
  emailInp.className = 'auth-input';
  emailInp.placeholder = 'Почта (Email) или @username';

  const passInp = document.createElement('input');
  passInp.id = 'passInput';
  passInp.type = 'password';
  passInp.className = 'auth-input';
  passInp.placeholder = 'Пароль (минимум 6 символов)';
  passInp.onkeydown = function(e) { if (e.key === 'Enter') enterApp(); };

  const forgotWrap = document.createElement('div');
  forgotWrap.style.cssText = 'text-align:right; margin:-4px 0 10px;';
  const forgotBtn = document.createElement('button');
  forgotBtn.id = 'authForgotBtn';
  forgotBtn.type = 'button';
  forgotBtn.textContent = 'Забыли пароль?';
  forgotBtn.style.cssText = 'background:none; border:none; color:#38bdf8; font-size:12px; cursor:pointer; text-decoration:underline;';
  forgotBtn.onclick = resetAccountPassword;
  forgotWrap.appendChild(forgotBtn);

  mainFields.appendChild(regFields);
  mainFields.appendChild(emailInp);
  mainFields.appendChild(passInp);
  mainFields.appendChild(forgotWrap);

  const otpBlock = document.createElement('div');
  otpBlock.id = 'authOtpBlock';
  otpBlock.style.display = 'none';

  const otpHint = document.createElement('div');
  otpHint.id = 'otpSentHint';
  otpHint.style.cssText = 'font-size:13px; color:#cbd5e1; margin-bottom:10px; line-height:1.4;';

  const otpInp = document.createElement('input');
  otpInp.id = 'otpCodeInput';
  otpInp.type = 'text';
  otpInp.maxLength = 6;
  otpInp.className = 'auth-input';
  otpInp.placeholder = '000000';
  otpInp.style.cssText = 'text-align:center; font-size:22px; letter-spacing:8px; font-weight:bold;';
  otpInp.onkeydown = function(e) { if (e.key === 'Enter') enterApp(); };

  const otpActions = document.createElement('div');
  otpActions.style.cssText = 'display:flex; justify-content:space-between; margin:-2px 0 10px; font-size:12px;';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.textContent = '← Изменить почту';
  backBtn.style.cssText = 'background:none; border:none; color:#94a3b8; cursor:pointer;';
  backBtn.onclick = function() { switchAuthMode(authMode); };

  const resendBtn = document.createElement('button');
  resendBtn.id = 'otpResendBtn';
  resendBtn.type = 'button';
  resendBtn.textContent = 'Отправить код ещё раз';
  resendBtn.style.cssText = 'background:none; border:none; color:#38bdf8; cursor:pointer; text-decoration:underline;';
    resendBtn.onclick = function() {
    if (pendingAuthData) {
      sendHtmlOtpViaMailer(pendingAuthData.email, pendingAuthData.nick, pendingAuthData.username)
        .catch(e => setAuthError(e.message));
    }
  };

  otpActions.appendChild(backBtn);
  otpActions.appendChild(resendBtn);
  otpBlock.appendChild(otpHint);
  otpBlock.appendChild(otpInp);
  otpBlock.appendChild(otpActions);

  const errBox = document.createElement('div');
  errBox.id = 'authErrorBox';
  errBox.style.cssText = 'display:none; font-size:12.5px; padding:8px 10px; border-radius:10px; background:rgba(15,23,42,0.85); border:1px solid rgba(248,113,113,0.35); margin-bottom:10px; text-align:left;';

  const anchor = oldBtn || box.lastElementChild;
  box.insertBefore(tabsWrap, anchor);
  box.insertBefore(mainFields, anchor);
  box.insertBefore(otpBlock, anchor);
  box.insertBefore(errBox, anchor);

  if (oldBtn) {
    oldBtn.id = 'authSubmitBtn';
    oldBtn.onclick = enterApp;
  }

  switchAuthMode('login');
}

function mapFirebaseAuthError(err) {
  const code = err && err.code ? err.code : '';
  if (code === 'auth/email-already-in-use') return 'Эта почта уже зарегистрирована. Переключитесь на «Вход».';
  if (code === 'auth/invalid-email') return 'Некорректный формат электронной почты.';
  if (code === 'auth/weak-password') return 'Пароль должен содержать минимум 6 символов.';
  if (code === 'auth/user-not-found' || code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Неверная почта/логин или пароль.';
  }
  if (code === 'auth/too-many-requests') return 'Слишком много попыток. Попробуйте позже.';
  return (err && err.message) ? err.message : 'Ошибка авторизации.';
}

async function resetAccountPassword() {
  if (!auth) return setAuthError('Модуль Firebase Auth не подключён.');
  const rawLogin = (document.getElementById('emailInput')?.value || '').trim().toLowerCase();
  if (!rawLogin) return setAuthError('Введите вашу почту в поле выше для сброса пароля.');

  let targetEmail = rawLogin;
  if (!rawLogin.includes('@') || rawLogin.startsWith('@')) {
    const cleanU = safeCleanUser(rawLogin.replace(/^@+/, ''));
    if (db) {
      const snap = await db.ref('users/' + cleanU + '/email').once('value');
      if (snap.exists()) targetEmail = snap.val();
      else return setAuthError('Почта для @' + cleanU + ' не найдена.');
    }
  }

  try {
    await auth.sendPasswordResetEmail(targetEmail);
    setAuthError('Письмо для сброса пароля отправлено на ' + targetEmail, true);
  } catch (e) {
    setAuthError(mapFirebaseAuthError(e));
  }
}

function playNotifySound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {}
}

function triggerNotification(title, body, roomToOpen) {
  playNotifySound();
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    const n = new Notification(title, { body: body || 'Новое сообщение' });
    n.onclick = () => {
      window.focus();
      if (roomToOpen) switchRoom(roomToOpen);
    };
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission();
  }
}

function safeCleanUser(raw) {
  return (raw || '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'user' + Math.floor(Math.random() * 999);
}
function loadAvatar(e) {
  const inp = e && e.target;
  const file = inp && inp.files && inp.files.item(0);
  if (!file) return;
  const r = new FileReader();
  r.onload = function() {
    if (inp) inp.value = String.fromCharCode(0).slice(0,0);
    const applyRes = function(cropped) {
      tempProfile.ava = cropped;
      tempProfile.isImg = true;
      const prev = document.getElementById('avaPreview');
      if (prev) {
        prev.style.backgroundImage = 'url(' + cropped + ')';
        prev.style.backgroundSize = 'cover';
        prev.style.backgroundPosition = 'center';
        Array.from(prev.childNodes).forEach(function(n){ if(n.nodeType === 3) n.nodeValue = ''; else if(n.tagName !== 'INPUT') n.style.display = 'none'; });
      }
    };
    if (typeof window.openSeroAvatarCropper === 'function') window.openSeroAvatarCropper(r.result, applyRes);
    else applyRes(r.result);
  };
  r.readAsDataURL(file);
}

async function enterApp() {
  setAuthError('');
  const submitBtn = document.getElementById('authSubmitBtn');
  if (!auth || !db) return setAuthError('Ошибка подключения к базе данных или Firebase Auth.');
  if (submitBtn) submitBtn.disabled = true;

  try {
    // ЭТАП 2: Подтверждение кода при регистрации
    if (pendingAuthData) {
      const enteredCode = (document.getElementById('otpCodeInput')?.value || '').trim();
      if (Date.now() > otpExpireTime) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError('Срок действия кода истёк. Нажмите «Отправить код ещё раз».');
      }
      if (enteredCode !== generatedOtpCode) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError('Неверный 6-значный код из письма.');
      }

      const cred = await auth.createUserWithEmailAndPassword(pendingAuthData.email, pendingAuthData.password);
      const uid = cred.user.uid;
      myProfile = {
        uid: uid,
        email: pendingAuthData.email,
        nick: pendingAuthData.nick,
        username: pendingAuthData.username,
        bio: '',
        ava: pendingAuthData.ava,
        isImg: pendingAuthData.isImg
      };

      await db.ref('users/' + pendingAuthData.username).update(myProfile);
      pendingAuthData = null;
      generatedOtpCode = '';
      finishLoginSuccess();
      return;
    }

    // ЭТАП 1: Проверка формы регистрации или прямой вход
    const emailRaw = (document.getElementById('emailInput')?.value || '').trim();
    const password = document.getElementById('passInput')?.value || '';
    if (!emailRaw || !password) {
      if (submitBtn) submitBtn.disabled = false;
      return setAuthError('Заполните почту и пароль.');
    }

    if (authMode === 'register') {
      const nickVal = (document.getElementById('nickInput')?.value || '').trim();
      const userRaw = (document.getElementById('userInput')?.value || '').trim();
      if (!nickVal || !userRaw) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError('Укажите имя и желаемый @username.');
      }
      if (password.length < 6) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError('Пароль должен содержать минимум 6 символов.');
      }

      const cleanEmail = emailRaw.toLowerCase();
      const emailCheck = await validateEmailStrict(cleanEmail);
      if (!emailCheck.ok) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError(emailCheck.msg);
      }

      const cleanU = safeCleanUser(userRaw);
      const existSnap = await db.ref('users/' + cleanU).once('value');
      if (existSnap.exists() && existSnap.val().uid) {
        if (submitBtn) submitBtn.disabled = false;
        return setAuthError('Юзернейм @' + cleanU + ' уже занят.');
      }

      const avaVal = tempProfile.isImg ? tempProfile.ava : nickVal.charAt(0).toUpperCase();
      pendingAuthData = {
        email: cleanEmail,
        password: password,
        nick: nickVal,
        username: cleanU,
        ava: avaVal,
        isImg: Boolean(tempProfile.isImg)
      };

      const regNickVal = (document.getElementById('regNick') || {}).value || '';
      const regUserVal = (document.getElementById('regUsername') || {}).value || '';
      await sendHtmlOtpViaMailer(cleanEmail, nickVal, cleanU);
      document.getElementById('authMainFields').style.display = 'none';
      document.getElementById('authOtpBlock').style.display = 'block';
      document.getElementById('otpSentHint').textContent =
  'Мы отправили письмо с 6-значным кодом на ' + cleanEmail + '. Если письма нет во «Входящих», проверьте папку «Спам».';
      document.getElementById('otpCodeInput').value = '';
      document.getElementById('otpCodeInput').focus();
      if (submitBtn) submitBtn.textContent = 'Подтвердить и создать аккаунт';
    } else {
      // Прямой вход по Email/логину и паролю
      let loginEmail = emailRaw.toLowerCase();
      if (!loginEmail.includes('@') || loginEmail.startsWith('@')) {
        const cleanU = safeCleanUser(loginEmail.replace(/^@+/, ''));
        const uSnap = await db.ref('users/' + cleanU).once('value');
        if (!uSnap.exists() || !uSnap.val().email) {
          if (submitBtn) submitBtn.disabled = false;
          return setAuthError('Аккаунт @' + cleanU + ' не найден или не привязан к почте.');
        }
        loginEmail = uSnap.val().email;
      }
      const cred = await auth.signInWithEmailAndPassword(loginEmail, password);
      const uid = cred.user.uid;
      const usersSnap = await db.ref('users').once('value');
      const allUsers = usersSnap.val() || {};
      const foundEntry = Object.entries(allUsers).find(([, val]) => val && (val.uid === uid || (val.email && val.email.toLowerCase() === loginEmail)));

      if (foundEntry) {
        const uData = foundEntry.at(1);
        myProfile = {
          uid: uid,
          email: loginEmail,
          nick: uData.nick || foundEntry.at(0),
          username: safeCleanUser(uData.username || foundEntry.at(0)),
          bio: uData.bio || '',
          ava: uData.ava || (uData.nick || 'U').charAt(0).toUpperCase(),
          isImg: Boolean(uData.isImg)
        };
      } else {
        const fallbackU = safeCleanUser(loginEmail.split('@').at(0));
        myProfile = {
          uid: uid,
          email: loginEmail,
          nick: fallbackU,
          username: fallbackU,
          bio: '',
          ava: fallbackU.charAt(0).toUpperCase(),
          isImg: false
        };
        await db.ref('users/' + fallbackU).update(myProfile);
      }

      finishLoginSuccess();
    }
  } catch (err) {
    pendingAuthData = null;
    setAuthError(mapFirebaseAuthError(err));
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

function finishLoginSuccess() {
  localStorage.setItem('sero_profile', JSON.stringify(myProfile));
  isSubscribedOfficial = true;
  localStorage.setItem('sero_official_sub', 'true');
  hiddenChannels = hiddenChannels.filter(id => id !== 'official');
  localStorage.setItem('sero_hidden_ch', JSON.stringify(hiddenChannels));
  
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
  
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
        if (myProfile.isImg) {
            avaEl.textContent = '';
            avaEl.style.backgroundImage = 'url(' + myProfile.ava + ')';
        } else {
            avaEl.style.backgroundImage = '';
            avaEl.textContent = myProfile.ava;
        }
    }
    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'flex';
    if (db) {
        try {
            const updateData = {
                nick: myProfile.nick,
                username: myProfile.username,
                bio: myProfile.bio || '',
                ava: myProfile.ava,
                isImg: Boolean(myProfile.isImg)
            };
            if (myProfile.uid) updateData.uid = myProfile.uid;
            if (myProfile.email) updateData.email = myProfile.email;
            db.ref('users/' + myProfile.username).update(updateData);
            db.ref('channels/official').update({
                id: 'official',
                title: 'Sero',
                username: 'sero',
                desc: 'Официальный канал sero',
                owner: 'ADMIN',
                verified: true
            });
        } catch (e) {}
        activeDMs.forEach(u => subscribeDM(u));
    }
    renderSidebarLists();
    switchRoom(currentRoom);
}

function logoutProfile() {
    if (auth && typeof auth.signOut === 'function') {
        auth.signOut().catch(() => {});
    }
    localStorage.removeItem('sero_profile');
    location.reload();
}

window.addEventListener('DOMContentLoaded', initAuthScreenUI);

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
    const chAvaHtml = (ch.isImg && ch.ava)
      ? '<div class="avatar" style="background-image:url(' + ch.ava + '); background-size:cover; background-position:center;"></div>'
      : '<div class="avatar" style="background: linear-gradient(45deg, #0ea5e9, #6366f1);">📢</div>';
    chBox.innerHTML += '<div class="chat-item ' + (currentRoom === ch.id ? 'active' : '') + '" onclick="switchRoom(\'' + ch.id + '\')">' +
      chAvaHtml +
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

function deleteMessageItem(msgKey) { if(msgKey&&typeof getCurrentPinRoomId==="function"){const pr=getCurrentPinRoomId();if(pr&&pinnedMessagesMap[pr]){if(pinnedMessagesMap[pr].key===msgKey)delete pinnedMessagesMap[pr];else if(pinnedMessagesMap[pr][msgKey])delete pinnedMessagesMap[pr][msgKey];localStorage.setItem("sero_pins_cache",JSON.stringify(pinnedMessagesMap));if(db)db.ref("pins/"+pr+"/"+msgKey).remove();if(typeof renderPinnedBanner==="function")renderPinnedBanner();}}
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

window.toggleReaction=toggleReaction;
function toggleReaction(msgKey, emoji){emoji=(emoji||"").replace(/\uFE0F/g,"");if(!myProfile||!msgKey)return;const uKey=myProfile.username;if(currentRoom==="ai"){const it=aiHistory.find(function(m){return m._key===msgKey;});if(!it)return;if(!it.reactions)it.reactions={};if(!it.reactions[emoji])it.reactions[emoji]={};if(it.reactions[emoji][uKey])delete it.reactions[emoji][uKey];else it.reactions[emoji][uKey]=true;localStorage.setItem("sero_ai_chat",JSON.stringify(aiHistory));renderCurrentRoom();return;}const isDm=currentRoom.startsWith("dm_");const dmKey=isDm?getDmKey(uKey,currentRoom.replace("dm_","")):"";const arr=isDm?dmHistory[dmKey]:channelPosts[currentRoom];const it=(arr||[]).find(function(x){return x._key===msgKey;});if(it){if(!it.reactions)it.reactions={};if(!it.reactions[emoji])it.reactions[emoji]={};if(it.reactions[emoji][uKey])delete it.reactions[emoji][uKey];else it.reactions[emoji][uKey]=true;renderCurrentRoom();}const path=(isDm?"dms/"+dmKey:"posts/"+currentRoom)+"/"+msgKey+"/reactions/"+emoji+"/"+uKey;db.ref(path).once("value",function(snap){if(snap.exists())db.ref(path).remove();else db.ref(path).set(true);});}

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
      activeBadges += '<span class="sero-active-react" onclick="toggleReaction(\'' + msgKey + '\', \'' + emo + '\')" style="cursor:pointer; display:inline-flex; align-items:center; gap:3px; padding:2px 7px; border-radius:12px; font-size:12px; margin-right:4px; margin-top:4px; ' + activeStyle + '">' + emo + ' <b>' + count + '</b></span>';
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

  let bodyHtml = typeof formatTextLinks === 'function'
  ? formatTextLinks(data.text)
  : String(data.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" class="sero-link">$1</a>');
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
  div.style.margin = '0'; if(data._key){row.setAttribute('data-msg-key',data._key);row.classList.add('sero-dm-row');if(isMe)row.classList.add('me');}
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
  db.ref('dms/' + key).limitToLast(60).on('value', snap => {
    const list = mapSnapshotWithKeys(snap.val()), prevLen = lastMsgCount[key];
    lastMsgCount[key] = list.length;
    dmHistory[key] = list;
    localStorage.setItem('sero_dm_cache', JSON.stringify(dmHistory));
    if (currentRoom === 'dm_' + targetUser) renderCurrentRoom();
    if (prevLen !== undefined && list.length > prevLen) {
      const last = list.at(list.length - 1);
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
            if (!allDms[dmKey] && !activeDMs.includes(partner)) {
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

function setReplyMessage(msgKey) { window._seroReplyRoom=currentRoom;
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

let seroPinIdxMap={};
function getPinList(pr){const raw=pr?pinnedMessagesMap[pr]:null;if(!raw)return[];if(raw.key)return[raw];return Object.values(raw).filter(x=>x&&x.key).sort((a,b)=>(a.time||0)-(b.time||0));}
function pinMessageItem(msgKey){const pr=getCurrentPinRoomId();if(!pr||!msgKey)return;let t=currentRoom.startsWith("dm_")?(dmHistory[pr]||[]).find(m=>m._key===msgKey):(channelPosts[currentRoom]||[]).find(p=>p._key===msgKey);if(!t)return;let pv=t.text||"";if(t.type==="image")pv="\u{1F5BC} Фото";else if(t.type==="voice")pv="\u{1F3A4} Голосовое";else if(t.type==="file")pv="\u{1F4CE} "+(t.filename||"Файл");const auth=(channelsMap[currentRoom]&&channelsMap[currentRoom].name)?channelsMap[currentRoom].name:(t.author||"Сообщение");const obj={key:msgKey,author:auth,text:pv.slice(0,160),pinnedBy:myProfile.nick,time:Date.now()};if(!pinnedMessagesMap[pr]||pinnedMessagesMap[pr].key){const old=pinnedMessagesMap[pr]&&pinnedMessagesMap[pr].key?pinnedMessagesMap[pr]:null;pinnedMessagesMap[pr]={};if(old)pinnedMessagesMap[pr][old.key]=old;}pinnedMessagesMap[pr][msgKey]=obj;const list=getPinList(pr);seroPinIdxMap[pr]=Math.max(0,list.findIndex(x=>x.key===msgKey));localStorage.setItem("sero_pins_cache",JSON.stringify(pinnedMessagesMap));if(db)db.ref("pins/"+pr+"/"+msgKey).set(obj);renderPinnedBanner();}
function unpinCurrentRoom(k){const pr=getCurrentPinRoomId();if(!pr)return;if(k&&pinnedMessagesMap[pr]&&!pinnedMessagesMap[pr].key){delete pinnedMessagesMap[pr][k];if(Object.keys(pinnedMessagesMap[pr]).length===0)delete pinnedMessagesMap[pr];if(db)db.ref("pins/"+pr+"/"+k).remove();}else{delete pinnedMessagesMap[pr];if(db)db.ref("pins/"+pr).remove();}localStorage.setItem("sero_pins_cache",JSON.stringify(pinnedMessagesMap));renderPinnedBanner();}
function jumpToMessage(msgKey){if(!msgKey||!chat)return;const el=Array.from(chat.querySelectorAll("[data-msg-key]")).find(n=>n.getAttribute("data-msg-key")===msgKey);if(el){el.scrollIntoView({behavior:"smooth",block:"center"});el.classList.add("sero-msg-highlight");setTimeout(()=>el.classList.remove("sero-msg-highlight"),1800);}}
window.openAllPinsModal=function(){const pr=getCurrentPinRoomId();const list=getPinList(pr);const mb=document.getElementById("modalBody");if(!mb)return;mb.innerHTML="";const w=document.createElement("div");w.style.cssText="text-align:left";const hd=document.createElement("div");hd.style.cssText="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px";const h3=document.createElement("h3");h3.style.cssText="margin:0;font-size:16px";h3.textContent="\u{1F4CC} Закреплённые сообщения ("+list.length+")";const cb=document.createElement("button");cb.style.cssText="background:none;border:none;color:inherit;font-size:20px;cursor:pointer";cb.textContent="\u00d7";cb.onclick=()=>document.getElementById("modalOverlay").style.display="none";hd.append(h3,cb);const box=document.createElement("div");box.style.cssText="max-height:340px;overflow-y:auto;display:flex;flex-direction:column;gap:8px";if(!list.length){const emp=document.createElement("div");emp.style.cssText="opacity:0.6;font-size:13px;padding:16px;text-align:center";emp.textContent="Нет закреплённых сообщений";box.append(emp);}list.forEach((it,idx)=>{const row=document.createElement("div");row.style.cssText="padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.2);display:flex;justify-content:space-between;align-items:center;gap:10px";const info=document.createElement("div");info.style.cssText="min-width:0;flex:1";const au=document.createElement("div");au.style.cssText="font-size:12px;font-weight:700;color:#38bdf8;margin-bottom:3px";au.textContent="#"+(idx+1)+" • "+it.author;const tx=document.createElement("div");tx.style.cssText="font-size:13px;opacity:0.9;word-break:break-word";tx.textContent=it.text;info.append(au,tx);const btns=document.createElement("div");btns.style.cssText="display:flex;gap:6px;flex-shrink:0";const go=document.createElement("button");go.textContent="Перейти";go.style.cssText="padding:5px 10px;border-radius:7px;border:none;background:#0284c7;color:#fff;font-size:11px;font-weight:600;cursor:pointer";go.onclick=()=>{document.getElementById("modalOverlay").style.display="none";jumpToMessage(it.key);};btns.append(go);const un=document.createElement("button");un.textContent="\u00d7";un.style.cssText="padding:5px 8px;border-radius:7px;border:1px solid rgba(248,113,113,0.4);background:rgba(248,113,113,0.15);color:#f87171;font-size:12px;font-weight:700;cursor:pointer";un.onclick=()=>{unpinCurrentRoom(it.key);window.openAllPinsModal();};btns.append(un);row.append(info,btns);box.append(row);});w.append(hd,box);mb.appendChild(w);document.getElementById("modalOverlay").style.display="flex";};
function renderPinnedBanner(){let b=document.getElementById("seroPinBanner");const pr=getCurrentPinRoomId();const list=getPinList(pr);if(!list.length||!chat){if(b)b.remove();return;}if(!b){b=document.createElement("div");b.id="seroPinBanner";b.className="sero-pin-banner";chat.parentNode.insertBefore(b,chat);}const curIdx=(seroPinIdxMap[pr]||0)%list.length;const pd=list[curIdx];b.innerHTML="";const body=document.createElement("div");body.className="sero-pin-body";body.style.cssText="flex:1;min-width:0;cursor:pointer";body.onclick=function(){jumpToMessage(pd.key);if(list.length>1){seroPinIdxMap[pr]=(curIdx+1)%list.length;renderPinnedBanner();}};const lbl=document.createElement("div");lbl.className="sero-pin-label";lbl.textContent="\u{1F4CC} Закреп"+(list.length>1?" #"+(curIdx+1)+"/"+list.length:"")+" • "+pd.author;const txt=document.createElement("div");txt.className="sero-pin-text";txt.textContent=pd.text;body.append(lbl,txt);const acts=document.createElement("div");acts.className="sero-pin-actions";const allB=document.createElement("button");allB.className="sero-pin-all-btn";allB.textContent="Все ("+list.length+")";allB.onclick=e=>{e.stopPropagation();window.openAllPinsModal();};acts.append(allB);const canU=currentRoom.startsWith("dm_")||(channelsMap[currentRoom]&&canWriteInChannel(channelsMap[currentRoom]));if(canU){const ub=document.createElement("button");ub.className="sero-pin-close";ub.textContent="\u00d7";ub.title="Открепить";ub.onclick=e=>{e.stopPropagation();unpinCurrentRoom(pd.key);};acts.append(ub);}b.append(body,acts);}
const _origDispatchPayload = dispatchPayload;
dispatchPayload = function(payload) {
  if (replyingToMsg && currentRoom !== 'ai') {
    payload.replyTo = Object.assign({}, replyingToMsg); if(channelsMap[currentRoom]&&channelsMap[currentRoom].name)payload.replyTo.author=channelsMap[currentRoom].name;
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
  if (data.replyTo && data.replyTo.key) { if(isPost&&channelsMap[currentRoom]&&channelsMap[currentRoom].name)data.replyTo.author=channelsMap[currentRoom].name;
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

  // Добавляем кнопки Reply и Pin в панель действий при наведении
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
      pinBtn.style.cssText = 'cursor:pointer; padding:1px 5px; font-size:13px; border-left:1px solid rgba(255,255,255,0.15); margin-left:3px;';
      pinBtn.onclick = function() { pinMessageItem(data._key); };
      reactBar.appendChild(pinBtn);
    }
  }
};

// === ПОЛНАЯ ОЧИСТКА ОСТАТКОВ ИГР В ИНТЕРФЕЙСЕ ===
(function removeAllGamesUI() {
  const cleanGames = function() {
    document.querySelectorAll('div, section').forEach(function(el) {
      if (el.children.length <= 4 && el.textContent && el.textContent.includes('Выбрать игру:')) {
        el.remove();
      }
    });
    const aiSub = document.querySelector('#tabAI small');
    if (aiSub) aiSub.textContent = 'Личный чат с ИИ';
    ['btnGame', 'inviteDrawer', 'gameSelect', 'chessModal', 'durakModal', 'gameModal'].forEach(function(id) {
      const node = document.getElementById(id);
      if (node) {
        const parentDrawer = node.closest('.drawer');
        if (parentDrawer) parentDrawer.remove();
        else node.remove();
      }
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cleanGames);
  } else {
    cleanGames();
  }
})();

// === МОДУЛЬ: СЧЁТЧИКИ НЕПРОЧИТАННЫХ, ПЕРЕСЫЛКА И ФИКС СЕТКИ ЧАТА ===
(function initUnreadAndForwardModule() {
  let readCountsMap = JSON.parse(localStorage.getItem('sero_read_counts') || '{}');

  function saveReadCounts() {
    localStorage.setItem('sero_read_counts', JSON.stringify(readCountsMap));
  }

  function markRoomAsRead(roomId) {
    if (!roomId || roomId === 'ai' || !myProfile) return;
    if (roomId.startsWith('dm_')) {
      const dmKey = getDmKey(myProfile.username, roomId.replace('dm_', ''));
      const list = dmHistory[dmKey] || [];
      readCountsMap['dm_' + dmKey] = list.length;
    } else {
      const list = channelPosts[roomId] || [];
      readCountsMap['ch_' + roomId] = list.length;
    }
    saveReadCounts();
  }

  function getUnreadCountForDM(partnerUser) {
    if (!myProfile || currentRoom === 'dm_' + partnerUser) return 0;
    const dmKey = getDmKey(myProfile.username, partnerUser);
    const list = dmHistory[dmKey] || [];
    const seen = readCountsMap['dm_' + dmKey];
    if (seen === undefined) {
      readCountsMap['dm_' + dmKey] = list.length;
      saveReadCounts();
      return 0;
    }
    return Math.max(0, list.length - seen);
  }

  function getUnreadCountForChannel(chId) {
    if (currentRoom === chId) return 0;
    const list = channelPosts[chId] || [];
    const seen = readCountsMap['ch_' + chId];
    if (seen === undefined) {
      readCountsMap['ch_' + chId] = list.length;
      saveReadCounts();
      return 0;
    }
    return Math.max(0, list.length - seen);
  }

  function createBadgeElement(count) {
    const badge = document.createElement('span');
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.style.cssText = 'margin-left:auto; background:#0284c7; color:#ffffff; font-size:11px; font-weight:bold; padding:2px 7px; border-radius:10px; min-width:18px; text-align:center;';
    return badge;
  }

  // Перехват переключения комнат для сброса счётчика непрочитанных
  const _prevSwitchRoom = switchRoom;
  switchRoom = function(roomId) {
    _prevSwitchRoom(roomId);
    markRoomAsRead(roomId);
    renderSidebarLists();
  };

  // Перехват отрисовки левого меню для добавления бейджей
  const _prevRenderSidebar = renderSidebarLists;
  renderSidebarLists = function() {
    if (currentRoom && currentRoom !== 'ai') {
      markRoomAsRead(currentRoom);
    }
    _prevRenderSidebar();

    const dmItems = document.querySelectorAll('#dmsContainer .chat-item');
    dmItems.forEach(function(item, idx) {
      const uName = activeDMs.at(idx);
      const unread = uName ? getUnreadCountForDM(uName) : 0;
      if (unread > 0) {
        item.appendChild(createBadgeElement(unread));
      }
    });

    const visibleChannels = Object.values(channelsMap).filter(function(ch) {
      return !((ch.id === 'official' && !isSubscribedOfficial) || hiddenChannels.includes(ch.id));
    });
    const chItems = document.querySelectorAll('#channelsContainer .chat-item');
    chItems.forEach(function(item, idx) {
      const ch = visibleChannels.at(idx);
      const unread = ch ? getUnreadCountForChannel(ch.id) : 0;
      if (unread > 0) {
        item.appendChild(createBadgeElement(unread));
      }
    });
  };

  // Функция открытия окна выбора получателя для пересылки
  window.openForwardModal = function(msgKey) {
    if (!msgKey || !myProfile) return;
    let sourceItem = null;
    if (currentRoom === 'ai') {
      sourceItem = aiHistory.find(function(m) { return m._key === msgKey; });
    } else if (currentRoom.startsWith('dm_')) {
      const dmKey = getDmKey(myProfile.username, currentRoom.replace('dm_', ''));
      sourceItem = (dmHistory[dmKey] || []).find(function(m) { return m._key === msgKey; });
    } else {
      sourceItem = (channelPosts[currentRoom] || []).find(function(p) { return p._key === msgKey; });
    }
    if (!sourceItem) return;

    const modal = document.getElementById('modalOverlay');
    const body = document.getElementById('modalBody');
    if (!modal || !body) return;

    body.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'gw-header';
    const title = document.createElement('b');
    title.textContent = '↪️ Переслать сообщение';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.textContent = '✕';
    closeBtn.onclick = closeModal;
    header.appendChild(title);
    header.appendChild(closeBtn);
    body.appendChild(header);

    const listWrap = document.createElement('div');
    listWrap.style.cssText = 'display:flex; flex-direction:column; gap:8px; max-height:320px; overflow-y:auto; margin-top:10px;';

    const targets = [];
    activeDMs.forEach(function(uName) {
      const u = allUsersMap[uName] || { nick: uName, username: uName };
      targets.push({ type: 'dm', id: uName, label: '👤 ' + u.nick + ' (@' + u.username + ')' });
    });
    Object.values(channelsMap).forEach(function(ch) {
      if (canWriteInChannel(ch)) {
        targets.push({ type: 'ch', id: ch.id, label: '📢 Канал: ' + ch.title });
      }
    });

    if (!targets.length) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText = 'color:#94a3b8; font-size:13px; text-align:center; padding:16px;';
      emptyMsg.textContent = 'Нет доступных чатов или каналов для пересылки.';
      listWrap.appendChild(emptyMsg);
    } else {
      targets.forEach(function(t) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = t.label;
        btn.style.cssText = 'text-align:left; padding:10px 12px; border-radius:10px; border:1px solid rgba(56,189,248,0.25); background:rgba(15,23,42,0.85); color:#f8fafc; cursor:pointer; font-size:13.5px;';
        btn.onclick = function() {
          const fwdPayload = Object.assign({}, sourceItem);
          delete fwdPayload._key;
          delete fwdPayload.reactions;
          delete fwdPayload.replyTo;
          fwdPayload.forwardedFrom = sourceItem.author || 'Пользователь';
          fwdPayload.author = myProfile.nick;
          fwdPayload.authorUser = myProfile.username;
          fwdPayload.time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          if (t.type === 'dm') {
            const targetKey = getDmKey(myProfile.username, t.id);
            if (db) db.ref('dms/' + targetKey).push(fwdPayload);
            closeModal();
            switchRoom('dm_' + t.id);
          } else {
            if (db) db.ref('posts/' + t.id).push(fwdPayload);
            closeModal();
            switchRoom(t.id);
          }
        };
        listWrap.appendChild(btn);
      });
    }

    body.appendChild(listWrap);
    modal.style.display = 'flex';
  };

  // Добавляем подпись «Переслано от...» и кнопку пересылки ↪️ при наведении
  const _prevAppendMsg = appendMessage;
  appendMessage = function(data, isPost, skipScroll) {
    _prevAppendMsg(data, isPost, skipScroll);
    if (!chat || !chat.lastElementChild || !data) return;
    const lastNode = chat.lastElementChild;
    const bubble = lastNode.classList.contains('msg') ? lastNode : lastNode.querySelector('.msg');
    if (!bubble) return;

    if (data.forwardedFrom) {
      const fwdTag = document.createElement('div');
      fwdTag.style.cssText = 'font-size:11.5px; color:#38bdf8; font-style:italic; margin-bottom:4px;';
      fwdTag.textContent = '↪️ Переслано от ' + data.forwardedFrom;
      bubble.insertBefore(fwdTag, bubble.firstChild);
    }

    const reactBar = bubble.querySelector('.react-bar');
    if (reactBar && data._key) {
      const fwdBtn = document.createElement('span');
      fwdBtn.textContent = '↪️';
      fwdBtn.title = 'Переслать';
      fwdBtn.style.cssText = 'cursor:pointer; padding:1px 5px; font-size:13px; border-left:1px solid rgba(255,255,255,0.15); margin-left:3px;';
      fwdBtn.onclick = function() { window.openForwardModal(data._key); };
      reactBar.appendChild(fwdBtn);
    }
  };
})();

// === УНИВЕРСАЛЬНЫЙ КРОППЕР АВАТАРОК (РЕГИСТРАЦИЯ, ПРОФИЛЬ, КАНАЛЫ) ===
(function initSeroAllFeatures(){const THEMES=[{id:"default",label:"\u041a\u043e\u0441\u043c\u043e\u0441",color:"#38bdf8"},{id:"emerald",label:"\u0418\u0437\u0443\u043c\u0440\u0443\u0434",color:"#10b981"},{id:"purple",label:"\u041f\u0443\u0440\u043f\u0443\u0440",color:"#a855f7"},{id:"obsidian",label:"\u0413\u0440\u0430\u0444\u0438\u0442",color:"#a1a1aa"},{id:"crimson",label:"\u0420\u0443\u0431\u0438\u043d",color:"#f43f5e"},{id:"amber",label:"\u042f\u043d\u0442\u0430\u0440\u044c",color:"#f59e0b"},{id:"ocean",label:"\u041e\u043a\u0435\u0430\u043d",color:"#06b6d4"},{id:"rose",label:"\u0421\u0430\u043a\u0443\u0440\u0430",color:"#ec4899"}];let subsMap=JSON.parse(localStorage.getItem("sero_ch_subs_cache")||"{}"),commentsMap=JSON.parse(localStorage.getItem("sero_post_comments_cache")||"{}"),openDrawers={},viewedCache={};function applyTheme(id){const c=id||"default";document.body.classList.remove("theme-emerald","theme-purple","theme-obsidian","theme-crimson","theme-amber","theme-ocean","theme-rose");if(c!=="default")document.body.classList.add("theme-"+c);localStorage.setItem("sero_ui_theme",c);}applyTheme(localStorage.getItem("sero_ui_theme")||"default");function pluralSubs(n){const m10=n%10,m100=n%100;if(m10===1&&m100!==11)return n+" \u043f\u043e\u0434\u043f\u0438\u0441\u0447\u0438\u043a";if(m10>=2&&m10<=4&&(m100<10||m100>=20))return n+" \u043f\u043e\u0434\u043f\u0438\u0441\u0447\u0438\u043a\u0430";return n+" \u043f\u043e\u0434\u043f\u0438\u0441\u0447\u0438\u043a\u043e\u0432";}function updateHeaderSubs(chId){const ch=channelsMap[chId],subEl=document.getElementById("roomSub");if(!ch||!subEl||currentRoom!==chId)return;const cnt=Math.max(1,Object.keys(subsMap[chId]||{}).length),host=["sero","me"].join(".");subEl.textContent=host+"/@"+ch.username+" \u2022 "+pluralSubs(cnt)+(ch.desc?" \u2022 "+ch.desc:"");}function buildDrawer(drawer,chId,postKey){drawer.innerHTML="";const map=(commentsMap[chId]&&commentsMap[chId][postKey])?commentsMap[chId][postKey]:{},keys=Object.keys(map),ch=channelsMap[chId],canMod=(ch&&typeof canWriteInChannel==="function"&&canWriteInChannel(ch))||(typeof isStaffMember==="function"&&isStaffMember()),list=document.createElement("div");list.className="sero-comments-list";if(!keys.length){const emp=document.createElement("div");emp.className="sero-comments-empty";emp.textContent="\u041a\u043e\u043c\u043c\u0435\u043d\u0442\u0430\u0440\u0438\u0435\u0432 \u043f\u043e\u043a\u0430 \u043d\u0435\u0442";list.appendChild(emp);}else{keys.forEach(function(k){const c=map[k];if(!c)return;const row=document.createElement("div");row.className="sero-comment-row";row.style.position="relative";const uObj=allUsersMap[c.authorUser]||{nick:c.author,ava:(c.author||"U").charAt(0).toUpperCase()};const ava=document.createElement("div");ava.appendChild(document.createRange().createContextualFragment(renderUserAvatarHtml(uObj,c.author,28)));const body=document.createElement("div");body.className="sero-comment-body";const top=document.createElement("div");top.className="sero-comment-top";const auth=document.createElement("span");auth.className="sero-comment-author";auth.textContent=c.author||"User";const meta=document.createElement("div");meta.className="sero-comment-meta";const tm=document.createElement("span");tm.textContent=c.time||"";meta.appendChild(tm);if((myProfile&&c.authorUser===safeCleanUser(myProfile.username))||canMod){const del=document.createElement("button");del.type="button";del.className="sero-comment-del";del.textContent="\u2715";del.onclick=function(){db.ref("post_comments/"+chId+"/"+postKey+"/"+k).remove();};meta.appendChild(del);}top.appendChild(auth);top.appendChild(meta);const txt=document.createElement("div");txt.className="sero-comment-text";txt.textContent=c.text||"";body.appendChild(top);body.appendChild(txt);row.appendChild(ava);row.appendChild(body);row.style.position="relative";if(c.replyTo&&c.replyTo.text){const rq=document.createElement("div");rq.style.cssText="border-left:2px solid #38bdf8;padding:3px 8px;margin-bottom:4px;background:rgba(56,189,248,0.08);border-radius:4px;font-size:11px";rq.textContent=(c.replyTo.author||"")+": "+c.replyTo.text;body.insertBefore(rq,body.children[1]||null);}if(c.reactions){const rb=document.createElement("div");rb.style.cssText="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px";Object.keys(c.reactions).forEach(em=>{const cnt=Object.keys(c.reactions[em]||{}).length;if(!cnt)return;const bg=document.createElement("span");bg.style.cssText="padding:2px 7px;border-radius:12px;font-size:11px;cursor:pointer;border:1px solid rgba(56,189,248,0.4);background:rgba(15,23,42,0.75)";bg.textContent=em+" "+cnt;bg.onclick=()=>window.toggleCommentReaction(chId,postKey,k,em);rb.append(bg);});body.append(rb);}if(typeof window._buildCommentDcToolbar==="function"){const cm=[];if(myProfile&&(c.authorUser===myProfile.username||canMod))cm.push({label:"\u{1F5D1} Удалить",danger:true,fn:()=>db.ref("comments/"+chId+"/"+postKey+"/"+k).remove()});row.append(window._buildCommentDcToolbar({onReact:em=>window.toggleCommentReaction(chId,postKey,k,em),onReply:()=>{window._seroCommentReply={author:c.author||c.authorUser||"Пользователь",text:(c.text||"").slice(0,120)};const inp=drawer.querySelector("input");if(inp){inp.placeholder="Ответ: "+window._seroCommentReply.author;inp.focus();}},onForward:()=>window.openForwardModal({author:c.author||c.authorUser,text:c.text||"",type:"text"}),more:cm}));}list.appendChild(row);});}const form=document.createElement("div");form.className="sero-comment-form";const inp=document.createElement("input");inp.type="text";inp.className="sero-comment-input";inp.placeholder="\u041d\u0430\u043f\u0438\u0441\u0430\u0442\u044c \u043a\u043e\u043c\u043c\u0435\u043d\u0442\u0430\u0440\u0438\u0439...";const send=function(){if(!db||!myProfile||!inp.value.trim())return;const val=inp.value.trim();inp.value="";db.ref("post_comments/"+chId+"/"+postKey).push({text:val,author:myProfile.nick,authorUser:safeCleanUser(myProfile.username),time:new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),ts:Date.now()});};inp.onkeydown=function(e){if(e.key==="Enter")send();};const btn=document.createElement("button");btn.type="button";btn.className="sero-comment-send";btn.textContent="\u27a4";btn.onclick=send;form.appendChild(inp);form.appendChild(btn);drawer.appendChild(list);drawer.appendChild(form);}const origSwitch=switchRoom;switchRoom=function(roomId){origSwitch(roomId);if(db&&myProfile&&myProfile.username&&roomId&&roomId!=="ai"&&!roomId.startsWith("dm_")&&channelsMap[roomId]){const uKey=safeCleanUser(myProfile.username);if(!subsMap[roomId])subsMap[roomId]={};subsMap[roomId][uKey]=true;db.ref("channel_subs/"+roomId+"/"+uKey).set(true);updateHeaderSubs(roomId);}};const origAppend=appendMessage;appendMessage=function(data,isPost,skipScroll){origAppend(data,isPost,skipScroll);if(!isPost||!data||!data._key||!chat||!chat.lastElementChild)return;const card=chat.lastElementChild;if(!card.classList.contains("news-post")||card.querySelector(".sero-post-footer"))return;const chId=currentRoom,postKey=data._key;if(db&&myProfile&&myProfile.username&&!postKey.startsWith("local_")&&!viewedCache[chId+postKey]){viewedCache[chId+postKey]=true;db.ref("posts/"+chId+"/"+postKey+"/views/"+safeCleanUser(myProfile.username)).set(true);}const vCnt=Math.max(1,Object.keys(data.views||{}).length),cCnt=Object.keys((commentsMap[chId]&&commentsMap[chId][postKey])?commentsMap[chId][postKey]:{}).length,dKey=chId+"__"+postKey;const footer=document.createElement("div");footer.className="sero-post-footer";const cBtn=document.createElement("button");cBtn.type="button";cBtn.className="sero-post-comment-btn"+(openDrawers[dKey]?" active":"");cBtn.textContent=cCnt>0?("\ud83d\udcac "+cCnt):"\ud83d\udcac \u041a\u043e\u043c\u043c\u0435\u043d\u0442\u0438\u0440\u043e\u0432\u0430\u0442\u044c";const vSpan=document.createElement("span");vSpan.className="sero-post-views";vSpan.textContent="\ud83d\udc41 "+vCnt;footer.appendChild(cBtn);footer.appendChild(vSpan);const drawer=document.createElement("div");drawer.className="sero-comments-drawer";drawer.style.display=openDrawers[dKey]?"block":"none";if(openDrawers[dKey])buildDrawer(drawer,chId,postKey);cBtn.onclick=function(){openDrawers[dKey]=!openDrawers[dKey];cBtn.classList.toggle("active",openDrawers[dKey]);drawer.style.display=openDrawers[dKey]?"block":"none";if(openDrawers[dKey])buildDrawer(drawer,chId,postKey);};card.appendChild(footer);card.appendChild(drawer);};if(db){db.ref("channel_subs").on("value",function(snap){subsMap=snap.val()||{};localStorage.setItem("sero_ch_subs_cache",JSON.stringify(subsMap));if(currentRoom&&currentRoom!=="ai"&&!currentRoom.startsWith("dm_"))updateHeaderSubs(currentRoom);});db.ref("post_comments").on("value",function(snap){commentsMap=snap.val()||{};localStorage.setItem("sero_post_comments_cache",JSON.stringify(commentsMap));if(currentRoom&&currentRoom!=="ai"&&!currentRoom.startsWith("dm_")&&typeof renderCurrentRoom==="function")renderCurrentRoom();});}window.openCreateChannelModal=function(){if(!myProfile)return;const modal=document.getElementById("modalOverlay")||document.getElementById("customModal"),body=document.getElementById("modalBody");if(!modal||!body)return;body.innerHTML="";const title=document.createElement("h3");title.style.cssText="margin:0 0 12px 0;font-size:17px;color:#f8fafc;text-align:center;";title.textContent="\u0421\u043e\u0437\u0434\u0430\u0442\u044c \u043a\u0430\u043d\u0430\u043b";body.appendChild(title);const nameInp=document.createElement("input");nameInp.type="text";nameInp.className="sero-profile-field";nameInp.placeholder="\u041d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u043a\u0430\u043d\u0430\u043b\u0430";body.appendChild(nameInp);const userInp=document.createElement("input");userInp.type="text";userInp.className="sero-profile-field";userInp.placeholder="@username (\u043b\u0430\u0442\u0438\u043d\u0438\u0446\u0430)";body.appendChild(userInp);const descInp=document.createElement("textarea");descInp.className="sero-profile-field";descInp.rows=2;descInp.placeholder="\u041e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u043a\u0430\u043d\u0430\u043b\u0430...";body.appendChild(descInp);const row=document.createElement("div");row.style.cssText="display:flex;gap:8px;margin-top:16px;";const createBtn=document.createElement("button");createBtn.type="button";createBtn.style.cssText="flex:1;padding:10px;border-radius:10px;border:none;background:linear-gradient(135deg,#0ea5e9,#6366f1);color:#fff;font-weight:700;cursor:pointer;";createBtn.textContent="\u0421\u043e\u0437\u0434\u0430\u0442\u044c";createBtn.onclick=function(){const t=nameInp.value.trim(),u=typeof cleanFun==="function"?cleanFun(userInp.value):userInp.value.trim().toLowerCase().replace(/[^a-z0-9_]/g,"");if(!t||!u)return;const taken=Object.values(channelsMap||{}).some(function(x){return x&&x.username&&x.username.toLowerCase()===u;})||Boolean(allUsersMap&&allUsersMap[u]);if(taken){userInp.classList.add("sero-field-error");userInp.oninput=function(){userInp.classList.remove("sero-field-error");};userInp.value="";userInp.placeholder="\u042d\u0442\u043e\u0442 @username \u0443\u0436\u0435 \u0437\u0430\u043d\u044f\u0442!";return;}const chId="ch_"+u+"_"+Date.now().toString(36),ownerKey=safeCleanUser(myProfile.username),chObj={id:chId,title:t,username:u,desc:descInp.value.trim(),ava:t.charAt(0).toUpperCase(),owner:myProfile.nick,ownerUser:ownerKey,verified:false,createdAt:Date.now()};channelsMap[chId]=chObj;if(typeof saveChannelsCache==="function")saveChannelsCache();if(db)db.ref("channels/"+chId).set(chObj);modal.style.display="none";if(typeof renderSidebar==="function")renderSidebar();if(typeof switchRoom==="function")switchRoom(chId);};const cancelBtn=document.createElement("button");cancelBtn.type="button";cancelBtn.style.cssText="padding:10px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:transparent;color:#cbd5e1;cursor:pointer;";cancelBtn.textContent="\u041e\u0442\u043c\u0435\u043d\u0430";cancelBtn.onclick=function(){modal.style.display="none";};row.appendChild(createBtn);row.appendChild(cancelBtn);body.appendChild(row);modal.style.display="flex";};})();

(function initChannelDeleteButton(){if(typeof openChannelSettings!=="function")return;const origSettings=openChannelSettings;openChannelSettings=function(){origSettings();const ch=channelsMap[currentRoom],body=document.getElementById("modalBody"),modal=document.getElementById("modalOverlay")||document.getElementById("customModal");if(!ch||!body||ch.id==="official"||body.querySelector(".sero-del-ch-btn"))return;const uKey=myProfile?safeCleanUser(myProfile.username):"",isOwner=(ch.ownerUser&&ch.ownerUser===uKey)||(typeof isStaffMember==="function"&&isStaffMember());if(!isOwner)return;let armed=false;const delBtn=document.createElement("button");delBtn.type="button";delBtn.className="sero-del-ch-btn";delBtn.style.cssText="width:100%;margin-top:10px;padding:10px;border-radius:10px;border:1px solid rgba(239,68,68,0.45);background:rgba(239,68,68,0.14);color:#f87171;font-weight:700;font-size:13px;cursor:pointer;";delBtn.textContent="\u0423\u0434\u0430\u043b\u0438\u0442\u044c \u043a\u0430\u043d\u0430\u043b";delBtn.onclick=function(){if(!armed){armed=true;delBtn.style.background="#ef4444";delBtn.style.color="#ffffff";delBtn.textContent="\u0422\u043e\u0447\u043d\u043e \u0443\u0434\u0430\u043b\u0438\u0442\u044c \u043d\u0430\u0432\u0441\u0435\u0433\u0434\u0430?";return;}const targetId=ch.id;delete channelsMap[targetId];if(typeof channelPosts!=="undefined")delete channelPosts[targetId];if(typeof saveChannelsCache==="function")saveChannelsCache();if(db){db.ref("channels/"+targetId).remove();db.ref("posts/"+targetId).remove();db.ref("post_comments/"+targetId).remove();db.ref("channel_subs/"+targetId).remove();}if(modal)modal.style.display="none";if(typeof renderSidebar==="function")renderSidebar();if(typeof switchRoom==="function")switchRoom("ai");};body.appendChild(delBtn);};})();

window.handleGlobalSearch=function(q){const box=document.getElementById("searchResultsBox")||document.getElementById("searchResults");const inp=document.getElementById("globalSearchInput")||document.getElementById("globalSearch");if(box)box.id="searchResults";if(inp)inp.id="globalSearch";if(typeof handleSearch==="function")handleSearch(q);};

(function enhanceNativeSocialProfile(){const THEMES=[{id:"default",label:"\u041a\u043e\u0441\u043c\u043e\u0441",color:"#38bdf8"},{id:"emerald",label:"\u0418\u0437\u0443\u043c\u0440\u0443\u0434",color:"#10b981"},{id:"purple",label:"\u041f\u0443\u0440\u043f\u0443\u0440",color:"#a855f7"},{id:"obsidian",label:"\u0413\u0440\u0430\u0444\u0438\u0442",color:"#a1a1aa"},{id:"crimson",label:"\u0420\u0443\u0431\u0438\u043d",color:"#f43f5e"},{id:"amber",label:"\u042f\u043d\u0442\u0430\u0440\u044c",color:"#f59e0b"},{id:"ocean",label:"\u041e\u043a\u0435\u0430\u043d",color:"#06b6d4"},{id:"rose",label:"\u0421\u0430\u043a\u0443\u0440\u0430",color:"#ec4899"}];function applyTheme(id){const c=id||"default";document.body.classList.remove("theme-emerald","theme-purple","theme-obsidian","theme-crimson","theme-amber","theme-ocean","theme-rose");if(c!=="default")document.body.classList.add("theme-"+c);localStorage.setItem("sero_ui_theme",c);}applyTheme(localStorage.getItem("sero_ui_theme")||"default");function paintBannerOnProfile(uKey){const body=document.getElementById("modalBody");if(!body)return;const uObj=(myProfile&&safeCleanUser(myProfile.username)===uKey)?myProfile:(allUsersMap&&allUsersMap[uKey]);const bUrl=uObj&&uObj.banner;if(!bUrl)return;const divs=Array.from(body.querySelectorAll("div"));for(let i=0;i<divs.length;i++){const el=divs.at(i),st=el.getAttribute("style")||"";if(st.includes("linear-gradient")&&(st.includes("height")||(el.offsetHeight>=55&&el.offsetHeight<=150))){el.style.setProperty("background","url("+bUrl+") center center / cover no-repeat","important");break;}}}window.addEventListener("load",function(){setTimeout(function(){if(typeof window.openMySettings==="function"){window.pickSeroProfileAvatar=function(){const inp=document.createElement("input");inp.type="file";inp.accept="image/*";inp.onchange=function(){const f=inp.files&&inp.files[0];if(!f)return;const r=new FileReader();r.onload=function(){const save=function(url){myProfile.ava=url;myProfile.isImg=true;localStorage.setItem("sero_profile",JSON.stringify(myProfile));if(db&&myProfile.username)db.ref("users/"+myProfile.username).update({ava:url,isImg:true});const pa=document.getElementById("myProfAva");if(pa){pa.style.backgroundImage="url("+url+")";pa.textContent="";}if(typeof applyProfile==="function")applyProfile();};if(typeof window.openSeroAvatarCropper==="function")window.openSeroAvatarCropper(r.result,save);else save(r.result);};r.readAsDataURL(f);};inp.click();}
const origSettings=window.openMySettings;window.openMySettings=function(editMode){const pa=document.getElementById("myProfAva");if(pa){pa.style.cursor="pointer";pa.title="\u0421\u043c\u0435\u043d\u0438\u0442\u044c \u0430\u0432\u0430\u0442\u0430\u0440\u043a\u0443";pa.onclick=pickSeroProfileAvatar;}if(editMode){const mb=document.getElementById("modalBody");const nInp=document.getElementById("setNick");if(mb&&nInp&&!document.getElementById("seroChangeAvaBtn")){const btn=document.createElement("button");btn.id="seroChangeAvaBtn";btn.type="button";btn.textContent="\u0421\u043c\u0435\u043d\u0438\u0442\u044c \u0430\u0432\u0430\u0442\u0430\u0440\u043a\u0443";btn.style.cssText="width:100%;padding:9px 12px;margin-bottom:10px;border-radius:10px;border:1px solid rgba(56,189,248,0.4);background:rgba(56,189,248,0.14);color:#38bdf8;font-size:13px;font-weight:600;cursor:pointer";btn.onclick=pickSeroProfileAvatar;nInp.parentElement.insertBefore(btn,nInp);}}};window.openMySettings=function(editMode){origSettings(editMode);if(!myProfile)return;const uKey=safeCleanUser(myProfile.username),body=document.getElementById("modalBody");if(!body)return;paintBannerOnProfile(uKey);if(!editMode)return;let nextBanner=myProfile.banner||(allUsersMap[uKey]&&allUsersMap[uKey].banner)||"",bannerDirty=false,imgObj=null,zoom=1,offX=0,offY=0,dragging=false,startX=0,startY=0;const box=document.createElement("div");box.style.cssText="margin:10px 0;padding:10px;border-radius:12px;border:1px solid rgba(148,163,184,0.22);background:rgba(15,23,42,0.55);";const bPrev=document.createElement("div");bPrev.style.cssText="width:100%;height:92px;border-radius:10px;background:linear-gradient(135deg,#0ea5e9,#a855f7);background-size:cover;background-position:center;margin-bottom:8px;overflow:hidden;position:relative;";if(nextBanner)bPrev.style.backgroundImage="url("+nextBanner+")";const cv=document.createElement("canvas");cv.width=600;cv.height=200;cv.style.cssText="width:100%;height:100%;display:none;cursor:grab;touch-action:none;";bPrev.appendChild(cv);box.appendChild(bPrev);const zoomBar=document.createElement("div");zoomBar.style.cssText="display:none;align-items:center;gap:6px;margin-bottom:8px;";const mBtn=document.createElement("button");mBtn.type="button";mBtn.className="sero-ed-btn-ghost";mBtn.textContent="\u2212";const zInp=document.createElement("input");zInp.type="range";zInp.min="100";zInp.max="250";zInp.value="100";zInp.style.flex="1";const pBtn=document.createElement("button");pBtn.type="button";pBtn.className="sero-ed-btn-ghost";pBtn.textContent="+";zoomBar.appendChild(mBtn);zoomBar.appendChild(zInp);zoomBar.appendChild(pBtn);box.appendChild(zoomBar);function drawBannerCanvas(){if(!imgObj)return;const ctx=cv.getContext("2d"),base=Math.max(600/imgObj.width,200/imgObj.height),w=imgObj.width*base*zoom,h=imgObj.height*base*zoom,maxX=Math.max(0,(w-600)/2),maxY=Math.max(0,(h-200)/2);offX=Math.max(-maxX,Math.min(maxX,offX));offY=Math.max(-maxY,Math.min(maxY,offY));ctx.clearRect(0,0,600,200);ctx.drawImage(imgObj,(600-w)/2+offX,(200-h)/2+offY,w,h);nextBanner=cv.toDataURL("image/jpeg",0.85);bannerDirty=true;}function setZoom(val){zoom=Math.max(1,Math.min(2.5,val));zInp.value=String(Math.round(zoom*100));drawBannerCanvas();}zInp.oninput=function(){setZoom(Number(zInp.value)/100);};mBtn.onclick=function(){setZoom(zoom-0.15);};pBtn.onclick=function(){setZoom(zoom+0.15);};cv.onwheel=function(e){e.preventDefault();setZoom(zoom+(e.deltaY<0?0.1:-0.1));};cv.onpointerdown=function(e){dragging=true;startX=e.clientX;startY=e.clientY;cv.style.cursor="grabbing";cv.setPointerCapture(e.pointerId);};cv.onpointermove=function(e){if(!dragging)return;const rect=cv.getBoundingClientRect(),sx=600/(rect.width||600),sy=200/(rect.height||200);offX+=(e.clientX-startX)*sx;offY+=(e.clientY-startY)*sy;startX=e.clientX;startY=e.clientY;drawBannerCanvas();};cv.onpointerup=function(){dragging=false;cv.style.cursor="grab";};const bRow=document.createElement("div");bRow.style.cssText="display:flex;gap:6px;margin-bottom:10px;";const bPick=document.createElement("button");bPick.type="button";bPick.className="sero-ed-btn-soft";bPick.style.flex="1";bPick.textContent="\u0418\u0437\u043c\u0435\u043d\u0438\u0442\u044c \u0431\u0430\u043d\u043d\u0435\u0440";const fInp=document.createElement("input");fInp.type="file";fInp.accept="image/*";fInp.style.display="none";fInp.onchange=function(){const f=fInp.files&&fInp.files.item(0);if(!f)return;const r=new FileReader();r.onload=function(ev){const im=new Image();im.onload=function(){imgObj=im;zoom=1;offX=0;offY=0;zInp.value="100";bPrev.style.backgroundImage="none";cv.style.display="block";zoomBar.style.display="flex";drawBannerCanvas();};im.src=ev.target.result;};r.readAsDataURL(f);};bPick.onclick=function(){fInp.click();};const bClear=document.createElement("button");bClear.type="button";bClear.className="sero-ed-btn-ghost";bClear.textContent="\u0421\u0431\u0440\u043e\u0441";bClear.onclick=function(){imgObj=null;nextBanner="";bannerDirty=true;cv.style.display="none";zoomBar.style.display="none";bPrev.style.backgroundImage="";};bRow.appendChild(bPick);bRow.appendChild(bClear);bRow.appendChild(fInp);box.appendChild(bRow);const activeTheme=localStorage.getItem("sero_ui_theme")||"default",tGrid=document.createElement("div");tGrid.className="sero-theme-grid-4";THEMES.forEach(function(item){const btn=document.createElement("button");btn.type="button";btn.className="sero-theme-chip"+(activeTheme===item.id?" active":"");const dot=document.createElement("span");dot.className="sero-theme-dot";dot.style.background=item.color;const lbl=document.createElement("span");lbl.textContent=item.label;btn.appendChild(dot);btn.appendChild(lbl);btn.onclick=function(){applyTheme(item.id);tGrid.querySelectorAll(".sero-theme-chip").forEach(function(b){b.classList.remove("active");});btn.classList.add("active");};tGrid.appendChild(btn);});box.appendChild(tGrid);const saveNativeBtn=Array.from(body.querySelectorAll("button")).find(function(b){return(b.textContent||"").includes("\u0421\u043e\u0445\u0440\u0430\u043d\u0438\u0442\u044c");});if(saveNativeBtn){const pRow=saveNativeBtn.parentElement;if(pRow&&pRow.parentElement)pRow.parentElement.insertBefore(box,pRow);else body.appendChild(box);const origSave=saveNativeBtn.onclick;saveNativeBtn.onclick=function(e){if(bannerDirty){myProfile.banner=nextBanner;localStorage.setItem("sero_profile",JSON.stringify(myProfile));if(db&&uKey)db.ref("users/"+uKey+"/banner").set(nextBanner);if(allUsersMap[uKey])allUsersMap[uKey].banner=nextBanner;}if(typeof origSave==="function")origSave.call(this,e);setTimeout(function(){paintBannerOnProfile(uKey);},80);};}else{body.appendChild(box);}};}if(typeof window.openPartnerProfile==="function"){const origP=window.openPartnerProfile;window.openPartnerProfile=function(u){origP(u);paintBannerOnProfile(safeCleanUser(u));};}window.openMyProfile=function(){window.openMySettings(false);};},500);});})();

window.openSeroAvatarCropper=function(rawUrl,onDone){const old=document.getElementById("seroRegCropModal");if(old)old.remove();const ov=document.createElement("div");ov.id="seroRegCropModal";ov.style.cssText="position:fixed;inset:0;z-index:999999;background:rgba(5,9,18,0.9);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;";const card=document.createElement("div");card.style.cssText="width:100%;max-width:320px;background:#0f172a;border:1px solid rgba(56,189,248,0.4);border-radius:18px;padding:16px;text-align:center;";const ttl=document.createElement("div");ttl.style.cssText="font-size:15px;font-weight:800;color:#f8fafc;margin-bottom:12px;";ttl.textContent="\u041d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0430 \u0430\u0432\u0430\u0442\u0430\u0440\u0430";card.appendChild(ttl);const box=document.createElement("div");box.style.cssText="width:220px;height:220px;margin:0 auto 12px auto;border-radius:50%;overflow:hidden;border:3px solid #38bdf8;background:#020617;";const cv=document.createElement("canvas");cv.width=220;cv.height=220;cv.style.cssText="width:100%;height:100%;display:block;cursor:grab;touch-action:none;";box.appendChild(cv);card.appendChild(box);const zBar=document.createElement("div");zBar.style.cssText="display:flex;align-items:center;gap:8px;margin-bottom:14px;";const mBtn=document.createElement("button");mBtn.type="button";mBtn.style.cssText="width:34px;height:34px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:#1e293b;color:#fff;font-size:18px;font-weight:700;cursor:pointer;";mBtn.textContent="-";const zRange=document.createElement("input");zRange.type="range";zRange.min="100";zRange.max="300";zRange.value="100";zRange.style.cssText="flex:1;height:6px;accent-color:#38bdf8;cursor:pointer;";const pBtn=document.createElement("button");pBtn.type="button";pBtn.style.cssText="width:34px;height:34px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:#1e293b;color:#fff;font-size:18px;font-weight:700;cursor:pointer;";pBtn.textContent="+";zBar.appendChild(mBtn);zBar.appendChild(zRange);zBar.appendChild(pBtn);card.appendChild(zBar);let img=new Image(),zoom=1,ox=0,oy=0,drag=false,sx=0,sy=0;function redraw(){if(!img.naturalWidth)return;const ctx=cv.getContext("2d"),base=Math.max(220/img.naturalWidth,220/img.naturalHeight),w=img.naturalWidth*base*zoom,h=img.naturalHeight*base*zoom,mx=Math.max(0,(w-220)/2),my=Math.max(0,(h-220)/2);ox=Math.max(-mx,Math.min(mx,ox));oy=Math.max(-my,Math.min(my,oy));ctx.clearRect(0,0,220,220);ctx.drawImage(img,(220-w)/2+ox,(220-h)/2+oy,w,h);}function updZoom(v){zoom=Math.max(1,Math.min(3,v));zRange.value=String(Math.round(zoom*100));redraw();}zRange.oninput=function(){updZoom(Number(zRange.value)/100);};mBtn.onclick=function(){updZoom(zoom-0.2);};pBtn.onclick=function(){updZoom(zoom+0.2);};cv.onwheel=function(e){e.preventDefault();updZoom(zoom+(e.deltaY<0?0.15:-0.15));};cv.onpointerdown=function(e){drag=true;sx=e.clientX;sy=e.clientY;cv.style.cursor="grabbing";cv.setPointerCapture(e.pointerId);};cv.onpointermove=function(e){if(!drag)return;ox+=e.clientX-sx;oy+=e.clientY-sy;sx=e.clientX;sy=e.clientY;redraw();};cv.onpointerup=function(){drag=false;cv.style.cursor="grab";};img.onload=function(){redraw();};img.src=rawUrl;const row=document.createElement("div");row.style.cssText="display:flex;gap:8px;";const okBtn=document.createElement("button");okBtn.type="button";okBtn.style.cssText="flex:1;padding:10px;border-radius:10px;border:none;background:linear-gradient(135deg,#38bdf8,#818cf8);color:#090d16;font-weight:800;cursor:pointer;";okBtn.textContent="\u041f\u0440\u0438\u043c\u0435\u043d\u0438\u0442\u044c";okBtn.onclick=function(){const out=document.createElement("canvas");out.width=160;out.height=160;out.getContext("2d").drawImage(cv,0,0,160,160);const dataUrl=out.toDataURL("image/jpeg",0.86);ov.remove();if(typeof onDone==="function")onDone(dataUrl);};const noBtn=document.createElement("button");noBtn.type="button";noBtn.style.cssText="padding:10px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.3);background:#1e293b;color:#cbd5e1;cursor:pointer;";noBtn.textContent="\u041e\u0442\u043c\u0435\u043d\u0430";noBtn.onclick=function(){ov.remove();};row.appendChild(okBtn);row.appendChild(noBtn);card.appendChild(row);ov.appendChild(card);document.body.appendChild(ov);};

(function(){let tRef=null,tListener=null,actDm=null,remSync=false,watchDm=null,watchRef=null,watchFn=null;
function updBtn(){const b=document.getElementById("seroTogetherBtn");if(!b)return;b.textContent=actDm?"\u0421\u043e\u0432\u043c\u0435\u0441\u0442\u043d\u043e (ON)":"\u0421\u043b\u0443\u0448\u0430\u0442\u044c \u0432\u043c\u0435\u0441\u0442\u0435";b.style.background=actDm?"rgba(16,185,129,0.22)":"rgba(56,189,248,0.12)";b.style.borderColor=actDm?"rgba(16,185,129,0.6)":"rgba(56,189,248,0.4)";b.style.color=actDm?"#34d399":"#38bdf8";}
function sendSysTogether(txt){if(!actDm||!db||!myProfile)return;db.ref("dms/"+actDm).push({sender:"system",user:"sero",text:txt,time:firebase.database.ServerValue.TIMESTAMP,isSystem:true});}function stopT(sendOff){if(sendOff&&actDm&&myProfile)sendSysTogether("\u23f9 "+myProfile.nick+" \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043b(\u0430) \u0441\u043e\u0432\u043c\u0435\u0441\u0442\u043d\u043e\u0435 \u043f\u0440\u043e\u0441\u043b\u0443\u0448\u0438\u0432\u0430\u043d\u0438\u0435");if(sendOff&&tRef&&myProfile)tRef.update({active:false,updatedBy:myProfile.username});if(tRef&&tListener)tRef.off("value",tListener);tRef=null;tListener=null;actDm=null;updBtn();}
function watchCurrentDm(dmKey){if(watchDm===dmKey)return;if(watchRef&&watchFn)watchRef.off("value",watchFn);watchDm=dmKey;if(!dmKey||!db)return;watchRef=db.ref("together/"+dmKey);watchFn=watchRef.on("value",s=>{const d=s.val();if(!d)return;if(d.active&&!actDm&&d.updatedBy!==myProfile.username){joinTogether(dmKey,d);}else if(d.active===false&&actDm===dmKey&&d.updatedBy!==myProfile.username){stopT(false);}}); }
function ensBtn(){const rs=document.getElementById("roomSub");if(!rs||!rs.parentElement||!rs.parentElement.parentElement)return;const hd=rs.parentElement.parentElement;let b=document.getElementById("seroTogetherBtn");if(!b){b=document.createElement("button");b.id="seroTogetherBtn";b.style.cssText="margin-left:auto;padding:6px 12px;border-radius:9px;border:1px solid rgba(56,189,248,0.4);background:rgba(56,189,248,0.12);color:#38bdf8;font-size:12px;font-weight:600;cursor:pointer;flex-shrink:0";b.onclick=togT;hd.appendChild(b);}const isDm=typeof currentRoom==="string"&&currentRoom.startsWith("dm_")&&typeof myProfile!=="undefined"&&myProfile;b.style.display=isDm?"inline-flex":"none";if(isDm){const dk=getDmKey(myProfile.username,currentRoom.replace("dm_",""));watchCurrentDm(dk);}else{watchCurrentDm(null);if(actDm)stopT(false);}updBtn();}
async function getTp(){const i=typeof currentIdx!=="undefined"?currentIdx:0;const tr=(typeof playlist!=="undefined"&&playlist[i])?playlist[i]:null;const title=(tr&&tr.title)||"sero Synthwave Vibe";let u=(tr&&tr.url)||"";if(u.startsWith("blob:")){try{const res=await fetch(u);const bl=await res.blob();if(bl.size>=6500000){alert("Max 6MB");return null;}u=await new Promise(r=>{const fr=new FileReader();fr.onloadend=()=>r(fr.result);fr.readAsDataURL(bl);});}catch(e){u="";}}return{idx:i,title:title,url:u,dur:(tr&&tr.dur)||90,size:(tr&&tr.size)||""};}
window._seroPushT=pushT;async function pushT(ft){if(!tRef||remSync)return;const a=document.getElementById("audioPlayer");const tr=(typeof playlist!=="undefined"&&typeof currentIdx!=="undefined")?playlist[currentIdx]:null;const pos=(tr&&tr.url&&a)?(a.currentTime||0):(typeof synthTime!=="undefined"?synthTime:0);const pl=typeof isPlaying!=="undefined"?!!isPlaying:(a&&!a.paused);const p={active:true,isPlaying:pl,position:pos,updatedAt:firebase.database.ServerValue.TIMESTAMP,updatedBy:myProfile.username};if(ft){const tp=await getTp();if(tp){p.track=tp;await tRef.set(p);return;}}await tRef.update(p);}
function appT(d){remSync=true;try{const lag=d.updatedAt?Math.max(0,(Date.now()-d.updatedAt)/1000):0;const tt=(d.position||0)+(d.isPlaying?lag:0);let idx=0;if(d.track&&typeof playlist!=="undefined"){idx=playlist.findIndex(t=>t.title===d.track.title&&(!d.track.url||t.url===d.track.url));if(idx===-1&&d.track.url){playlist.push({title:d.track.title,url:d.track.url,dur:d.track.dur||90,size:d.track.size||"Shared"});idx=playlist.length-1;if(typeof renderPlaylist==="function")renderPlaylist();}if(idx===-1)idx=d.track.idx||0;}if(d.isPlaying){if(typeof synthTime!=="undefined")synthTime=tt;if(typeof playTrack==="function")playTrack(idx,true);const a=document.getElementById("audioPlayer");if(a&&a.src&&Math.abs((a.currentTime||0)-tt)>1.5)a.currentTime=tt;}else{if(typeof isPlaying!=="undefined"&&isPlaying&&typeof togglePlay==="function")togglePlay();const a=document.getElementById("audioPlayer");if(a&&a.src)a.currentTime=tt;if(typeof synthTime!=="undefined")synthTime=tt;if(typeof updateSeek==="function")updateSeek();}}finally{setTimeout(()=>{remSync=false;},450);}}
function joinTogether(dmKey,initData){if(actDm===dmKey)return;stopT(false);actDm=dmKey;tRef=db.ref("together/"+actDm);updBtn();if(initData&&initData.track)appT(initData);tListener=tRef.on("value",s=>{const d=s.val();if(!d||d.updatedBy===myProfile.username)return;if(d.active===false){stopT(false);return;}appT(d);});}
async function togT(){if(!currentRoom||!currentRoom.startsWith("dm_")||!myProfile)return;if(actDm){stopT(true);return;}const dk=getDmKey(myProfile.username,currentRoom.replace("dm_",""));db.ref("dms/"+dk+"/together").remove();joinTogether(dk,null);sendSysTogether("\u{1F3A7} "+myProfile.nick+" \u043d\u0430\u0447\u0430\u043b(\u0430) \u0441\u043e\u0432\u043c\u0435\u0441\u0442\u043d\u043e\u0435 \u043f\u0440\u043e\u0441\u043b\u0443\u0448\u0438\u0432\u0430\u043d\u0438\u0435");await pushT(true);}
function bindP(){const pb=document.getElementById("playBtn");if(pb&&!pb._st){pb.addEventListener("click",()=>{if(!remSync)setTimeout(()=>pushT(true),120);});pb._st=true;}const sb=document.getElementById("seekBar");if(sb&&!sb._st){sb.addEventListener("change",()=>{if(!remSync)setTimeout(()=>pushT(false),100);});sb._st=true;}document.addEventListener("click",e=>{if(!actDm||remSync)return;if(e.target.closest(".playlist-item,.pl-item"))setTimeout(()=>pushT(true),180);},true);}
bindP();setInterval(()=>{bindP();ensBtn();},500);})();
window.seekToTimestamp=function(sec){const a=document.getElementById("audioPlayer");const tr=(typeof playlist!=="undefined"&&typeof currentIdx!=="undefined")?playlist[currentIdx]:null;if(tr&&tr.url&&a){a.currentTime=sec;if(a.paused)a.play().catch(()=>{});}else{if(typeof synthTime!=="undefined")synthTime=sec;if(typeof playTrack==="function"&&typeof currentIdx!=="undefined")playTrack(currentIdx,true);if(typeof updateSeek==="function")updateSeek();}const sb=document.getElementById("seekBar");if(sb)sb.dispatchEvent(new Event("change"));if(typeof window._seroPushT==="function")window._seroPushT(false);};document.addEventListener("click",function(e){const el=e.target.closest(".sero-timecode");if(el){e.preventDefault();e.stopPropagation();window.seekToTimestamp(Number(el.getAttribute("data-sec"))||0);}},true);setInterval(function(){const lt=String.fromCharCode(60),gt=String.fromCharCode(62);const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null,false);const nodes=[];let n;while(n=w.nextNode()){const p=n.parentElement;if(!p||p.closest(".sero-timecode,.sidebar,.chat-header,.audio-player,.player-bar,.modal,.reactions,button,input,textarea,script,style"))continue;const cls=(p.className||"").toString();if(/time|date|meta|sub|dur/i.test(cls))continue;if(/(^|\s)\d{1,2}:\d{2}(?=\s|$|[.,!?])/.test(n.nodeValue))nodes.push(n);}nodes.forEach(tn=>{const sp=document.createElement("span");sp.innerHTML=tn.nodeValue.replace(/(^|\s)(\d{1,2}):(\d{2})(?=\s|$|[.,!?])/g,function(m,s1,mm,ss){const sec=Number(mm)*60+Number(ss);return s1+lt+"span class=sero-timecode data-sec="+sec+" style=background:rgba(0,0,0,0.32);color:#7dd3fc;padding:1px 6px;border-radius:5px;font-weight:700;cursor:pointer;text-decoration:underline"+gt+mm+":"+ss+lt+"/span"+gt;});tn.parentNode.replaceChild(sp,tn);});},600);
(function(){
function rngEm(rs){const out=[];const re=/\p{Extended_Pictographic}/u;rs.forEach(([a,b])=>{for(let c=a;c<=b;c++){if(c>=0x1F170&&c<=0x1F251)continue;if(c>=0x1FA70)continue;if(c>=0x231A&&c<=0x27BF&&![0x2764,0x2705,0x274C,0x2728,0x26A1,0x2615,0x2620,0x2757,0x2753,0x2744,0x2600,0x2601,0x2614,0x26BD,0x26BE,0x26F3,0x26F5,0x26FA,0x2708,0x270C,0x270D,0x270F,0x2712,0x2714,0x2716,0x2733,0x2734,0x2747,0x2763].includes(c))continue;const ch=String.fromCodePoint(c);if(re.test(ch))out.push(ch);}});return out;}const FLAGS=["RU","US","UA","BY","KZ","DE","FR","GB","JP","KR","CN","IT","ES","BR","CA","TR","PL","SE","FI","NO","AE","IN","AM","GE","UZ"].map(cc=>String.fromCodePoint(127397+cc.charCodeAt(0),127397+cc.charCodeAt(1)));const CATS=[{id:"fav",icon:"\u2605",name:"Избранное",list:[]},{id:"recent",icon:"\u{1F552}",name:"Часто используемые",list:["\u{1F44D}","\u{1F525}","\u2620\uFE0F","\u2764\uFE0F","\u{1F44C}","\u{1F480}","\u2705","\u{1F62D}","\u{1F602}","\u{1F389}"]},{id:"smileys",icon:"\u{1F600}",name:"Эмоции",list:rngEm([[0x1F600,0x1F64F],[0x1F910,0x1F93A],[0x1F970,0x1F97A],[0x1FAE0,0x1FAE8]])},{id:"people",icon:"\u{1F44B}",name:"Жесты и люди",list:rngEm([[0x1F440,0x1F487],[0x1F574,0x1F596],[0x1F90C,0x1F90F],[0x1F9B5,0x1F9CF],[0x1FAC0,0x1FAC5]])},{id:"nature",icon:"\u{1F33F}",name:"Природа и животные",list:rngEm([[0x1F300,0x1F32C],[0x1F330,0x1F343],[0x1F400,0x1F43F],[0x1F980,0x1F9AE],[0x1FAB0,0x1FABF]])},{id:"food",icon:"\u{1F354}",name:"Еда и напитки",list:rngEm([[0x1F32D,0x1F32F],[0x1F344,0x1F37F],[0x1F950,0x1F96F],[0x1F9C0,0x1F9CB],[0x1FAD0,0x1FADF]])},{id:"travel",icon:"\u{1F697}",name:"Транспорт и места",list:rngEm([[0x1F3D4,0x1F3F0],[0x1F680,0x1F6C5],[0x1F6E0,0x1F6FA],[0x1F9F3,0x1F9FF]])},{id:"act",icon:"\u{1F3AE}",name:"Игры и спорт",list:rngEm([[0x1F380,0x1F3CE],[0x1F3F3,0x1F3FA],[0x1F93C,0x1F94F],[0x1FA80,0x1FA88]])},{id:"obj",icon:"\u{1F4A1}",name:"Предметы",list:rngEm([[0x1F488,0x1F492],[0x1F4A0,0x1F53D],[0x1F550,0x1F567],[0x1F5A4,0x1F5FF],[0x1F9E0,0x1F9F2],[0x1FA70,0x1FA7C],[0x1FA90,0x1FAAF]])},{id:"sym",icon:"\u2764\uFE0F",name:"Символы",list:rngEm([[0x231A,0x23FA],[0x2600,0x27BF],[0x1F170,0x1F251],[0x1F493,0x1F49F],[0x1F7E0,0x1F7EB]])},{id:"flags",icon:"\u{1F3C1}",name:"Флаги",list:FLAGS}];
const NAMES={"\u{1F44D}":":thumbsup:","\u{1F525}":":fire:","\u2620\uFE0F":":skull_crossbones:","\u{1F480}":":skull:","\u2764\uFE0F":":heart:","\u{1F602}":":joy:","\u{1F970}":":smiling_face_with_3_hearts:","\u{1F60D}":":heart_eyes:","\u{1F62D}":":sob:","\u{1F60E}":":sunglasses:","\u{1F914}":":thinking:","\u{1F4AF}":":100:","\u2705":":white_check_mark:","\u{1F389}":":tada:"};
function getFavs(){try{return JSON.parse(localStorage.getItem("sero_fav_emojis")||"[]");}catch(e){return[];}}
function toggleFav(em){let f=getFavs();if(f.includes(em))f=f.filter(x=>x!==em);else f.unshift(em);localStorage.setItem("sero_fav_emojis",JSON.stringify(f.slice(0,24)));}
function addRecent(em){let r=JSON.parse(localStorage.getItem("sero_rec_emojis")||"[]");r=[em].concat(r.filter(x=>x!==em)).slice(0,18);localStorage.setItem("sero_rec_emojis",JSON.stringify(r));}
})();
(function(){
function clearAttPanel(){if(typeof window.clearPendingAttachment==="function")window.clearPendingAttachment();const inp=document.getElementById("fileAttachInput");if(inp)inp.value="";if(typeof pendingFiles!=="undefined"&&Array.isArray(pendingFiles))pendingFiles.length=0;if(typeof selectedFiles!=="undefined"&&Array.isArray(selectedFiles))selectedFiles.length=0;if(typeof clearAttachments==="function")clearAttachments();document.querySelectorAll("#attachmentTray").forEach(el=>{el.innerHTML="";el.style.display="none";});}
setInterval(function(){document.querySelectorAll("#attachmentTray").forEach(box=>{if(!box.offsetParent||box.children.length===0||box.querySelector(".sero-att-close"))return;if(getComputedStyle(box).position==="static")box.style.position="relative";const cb=document.createElement("button");cb.type="button";cb.className="sero-att-close";cb.textContent="\u00d7";cb.title="Убрать вложения";cb.style.cssText="position:absolute;top:10px;right:12px;width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,0.15);background:rgba(30,41,59,0.9);color:#cbd5e1;font-size:15px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;z-index:20";cb.onclick=e=>{e.stopPropagation();clearAttPanel();};box.append(cb);});},350);
document.addEventListener("keydown",function(e){if(e.key!=="Escape")return;const tr=document.getElementById("attachmentTray");if(tr&&tr.classList.contains("has-items")){if(typeof window.clearPendingAttachment==="function")window.clearPendingAttachment();return;}const rb=document.querySelector("#replyPreview .close-btn,#replyBar button,.sero-reply-close,[onclick*=cancelReply]");if(rb)rb.click();else if(typeof cancelReplyMessage==="function")cancelReplyMessage();else if(typeof cancelReply==="function")cancelReply();});
})();
(function(){
var EMS=["\u{1F44D}","\u{1F44E}","\u2764","\u{1F525}","\u{1F602}","\u{1F62D}","\u{1F60D}","\u{1F60E}","\u{1F914}","\u{1F631}","\u{1F621}","\u{1F92F}","\u{1F973}","\u{1F389}","\u{1F4AF}","\u2705","\u274C","\u2620","\u{1F480}","\u{1F44C}","\u{1F64F}","\u{1F44F}","\u{1F4AA}","\u{1F91D}","\u{1F600}","\u{1F605}","\u{1F609}","\u{1F618}","\u{1F60F}","\u{1F612}","\u{1F614}","\u{1F97A}","\u{1F436}","\u{1F431}","\u{1F98A}","\u{1F43B}","\u{1F355}","\u{1F354}","\u{1F363}","\u2615","\u{1F3AE}","\u{1F3C6}","\u{1F3A7}","\u{1F48E}","\u{1F451}","\u26A1","\u2728","\u{1F308}","\u{1F1F7}\u{1F1FA}","\u{1F1FA}\u{1F1F8}","\u{1F1FA}\u{1F1E6}","\u{1F1E7}\u{1F1FE}","\u{1F1F0}\u{1F1FF}","\u{1F1E9}\u{1F1EA}","\u{1F1EB}\u{1F1F7}","\u{1F1EC}\u{1F1E7}"];
window.openSeroEmojiPicker=function(anc,onPick){document.querySelectorAll(".sero-emoji-pop").forEach(function(x){x.remove();});var cv=document.createElement("canvas");cv.width=24;cv.height=24;var cx=cv.getContext("2d");cx.font="18px Segoe UI Emoji";cx.clearRect(0,0,24,24);cx.fillText("\uFFFF",2,18);var bad=cx.getImageData(0,0,24,24).data.join(",");function okEm(ch){cx.clearRect(0,0,24,24);cx.fillText(ch,2,18);var d=cx.getImageData(0,0,24,24).data;if(d.join(",")===bad)return false;var col=0;for(var i=0;i<d.length;i+=4)if(d[i+3]>80&&(Math.abs(d[i]-d[i+1])>15||Math.abs(d[i+1]-d[i+2])>15))col++;return col>45;}function rng(rs){var o=[],re=/\p{Extended_Pictographic}/u;rs.forEach(function(p){for(var c=p[0];c<=p[1];c++){var ch=String.fromCodePoint(c);if(re.test(ch)&&okEm(ch))o.push(ch);}});return o;}var cats=[{id:"fav",ic:"\u2605",nm:"Избранное",ls:JSON.parse(localStorage.getItem("sero_fav_em")||"[]")},{id:"rec",ic:"\u{1F552}",nm:"Частые",ls:(JSON.parse(localStorage.getItem("sero_rec_em")||"null")||["\u{1F44D}","\u{1F525}","\u2620\uFE0F","\u2764\uFE0F","\u{1F602}","\u{1F62D}","\u{1F480}","\u{1F389}"])},{id:"em",ic:"\u{1F600}",nm:"Эмоции",ls:rng([[0x1F600,0x1F64F],[0x1F910,0x1F93A],[0x1F970,0x1F97A],[0x1FAE0,0x1FAE8]])},{id:"hd",ic:"\u{1F44B}",nm:"Жесты и люди",ls:rng([[0x1F440,0x1F487],[0x1F574,0x1F596],[0x1F90C,0x1F90F],[0x1F9B5,0x1F9CF]])},{id:"nt",ic:"\u{1F33F}",nm:"Природа",ls:rng([[0x1F300,0x1F343],[0x1F400,0x1F43F],[0x1F980,0x1F9AE]])},{id:"fd",ic:"\u{1F354}",nm:"Еда и напитки",ls:rng([[0x1F32D,0x1F32F],[0x1F344,0x1F37F],[0x1F950,0x1F96F],[0x1F9C0,0x1F9CB]])},{id:"tr",ic:"\u{1F697}",nm:"Транспорт",ls:rng([[0x1F3D4,0x1F3F0],[0x1F680,0x1F6C5],[0x1F6E0,0x1F6FA]])},{id:"gm",ic:"\u{1F3AE}",nm:"Игры и спорт",ls:rng([[0x1F380,0x1F3CE],[0x1F3F3,0x1F3FA],[0x1F93C,0x1F94F]])},{id:"ob",ic:"\u{1F4A1}",nm:"Предметы",ls:rng([[0x1F488,0x1F53D],[0x1F550,0x1F5FF],[0x1F9E0,0x1F9F2]])},{id:"sy",ic:"\u2764\uFE0F",nm:"Сердца и знаки",ls:["\u2764\uFE0F","\u{1F9E1}","\u{1F49B}","\u{1F49A}","\u{1F499}","\u{1F49C}","\u{1F5A4}","\u{1F90D}","\u{1F90E}","\u{1F494}","\u2763\uFE0F","\u{1F495}","\u{1F49E}","\u{1F493}","\u{1F497}","\u{1F496}","\u{1F498}","\u{1F49D}","\u{1F49F}","\u2728","\u2B50","\u{1F31F}","\u{1F4AB}","\u26A1","\u{1F525}","\u{1F4A5}","\u{1F4AF}","\u2705","\u274C","\u2620\uFE0F","\u{1F480}","\u{1F47B}","\u{1F47D}","\u{1F916}","\u{1F4A9}"]}];var pop=document.createElement("div");pop.className="sero-emoji-pop";var r=anc.getBoundingClientRect();pop.style.left=Math.max(10,Math.min(window.innerWidth-450,r.left-300))+"px";pop.style.top=Math.max(10,Math.min(window.innerHeight-450,r.top-445<10?r.bottom+6:r.top-445))+"px";var top=document.createElement("div");top.style.cssText="padding:10px;background:#232428;border-bottom:1px solid rgba(255,255,255,0.08);display:flex";var srch=document.createElement("input");srch.placeholder="\u{1F50D} Поиск категории или смайла...";srch.style.cssText="flex:1;padding:8px 11px;border-radius:6px;border:none;background:#1e1f22;color:#fff;font-size:13px;outline:none";top.append(srch);var mid=document.createElement("div");mid.style.cssText="display:flex;flex:1;overflow:hidden";var rail=document.createElement("div");rail.style.cssText="width:46px;background:#1e1f22;display:flex;flex-direction:column;align-items:center;padding:6px 0;gap:4px;overflow-y:auto;scrollbar-width:none";var grid=document.createElement("div");grid.style.cssText="flex:1;overflow-y:auto;padding:8px 10px";var foot=document.createElement("div");foot.style.cssText="height:40px;background:#232428;border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;padding:0 12px;gap:8px;font-size:12px;color:#949ba4";function setF(em){var favs=JSON.parse(localStorage.getItem("sero_fav_em")||"[]"),isF=favs.indexOf(em)!==-1;foot.innerHTML="";var sp=document.createElement("span");sp.style.fontSize="24px";sp.textContent=em;var st=document.createElement("span");st.textContent=isF?"\u2605":"\u2606";st.style.cssText="cursor:pointer;color:#fbbf24;font-size:18px";st.onpointerdown=function(e){e.stopPropagation();var f=JSON.parse(localStorage.getItem("sero_fav_em")||"[]");if(f.indexOf(em)!==-1)f=f.filter(function(x){return x!==em;});else f.unshift(em);localStorage.setItem("sero_fav_em",JSON.stringify(f.slice(0,28)));cats[0].ls=f;setF(em);draw(srch.value);};var tx=document.createElement("span");tx.textContent=isF?"В избранном":"Нажмите ★ чтобы добавить в избранное";foot.append(sp,st,tx);}setF("\u{1F600}");function draw(q){grid.innerHTML="";var ql=(q||"").trim().toLowerCase();cats.forEach(function(c){if(!c.ls.length)return;var fl=ql?c.ls.filter(function(em){return em.indexOf(ql)!==-1||c.nm.toLowerCase().indexOf(ql)!==-1;}):c.ls;if(!fl.length)return;var hd=document.createElement("div");hd.id="ec_"+c.id;hd.style.cssText="font-size:11px;font-weight:700;color:#949ba4;text-transform:uppercase;margin:8px 0 6px";hd.textContent=c.ic+" "+c.nm;grid.append(hd);var rw=document.createElement("div");rw.style.cssText="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:10px";fl.forEach(function(em){var b=document.createElement("button");b.type="button";b.textContent=em;b.style.cssText="background:none;border:none;font-size:32px;padding:6px;border-radius:8px;cursor:pointer;line-height:1.1";b.onmouseenter=function(){b.style.background="rgba(255,255,255,0.12)";setF(em);};b.onmouseleave=function(){b.style.background="none";};b.onpointerdown=function(ev){ev.preventDefault();ev.stopPropagation();var rc=JSON.parse(localStorage.getItem("sero_rec_em")||"[]");rc=[em].concat(rc.filter(function(x){return x!==em;})).slice(0,21);localStorage.setItem("sero_rec_em",JSON.stringify(rc));pop.remove();if(typeof onPick==="function")onPick(em);};rw.append(b);});grid.append(rw);});}cats.forEach(function(c){var rb=document.createElement("button");rb.type="button";rb.textContent=c.ic;rb.title=c.nm;rb.style.cssText="width:34px;height:34px;border:none;background:none;color:#b5bac1;font-size:19px;border-radius:8px;cursor:pointer;flex-shrink:0";rb.onpointerdown=function(e){e.stopPropagation();var el=grid.querySelector("#ec_"+c.id);if(el)el.scrollIntoView({behavior:"smooth"});};rail.append(rb);});srch.oninput=function(){draw(srch.value);};draw("");mid.append(rail,grid);pop.append(top,mid,foot);document.body.append(pop);setTimeout(function(){var cl=function(ev){if(!pop.contains(ev.target)){pop.remove();document.removeEventListener("pointerdown",cl);}};document.addEventListener("pointerdown",cl);},40);};
document.addEventListener("pointerdown",function(e){var sb=e.target.closest("#btnSticker");if(!sb)return;e.preventDefault();e.stopPropagation();window.openSeroEmojiPicker(sb,function(em){var inp=document.getElementById("msgInput");if(!inp)return;var st=inp.selectionStart||inp.value.length;inp.value=inp.value.slice(0,st)+em+inp.value.slice(st);inp.focus();inp.selectionStart=inp.selectionEnd=st+em.length;});},true);
setInterval(function(){if(!chat||currentRoom==="ai")return;chat.querySelectorAll("[data-msg-key]").forEach(function(el){if(el.querySelector(".sero-dc-toolbar"))return;var k=el.getAttribute("data-msg-key");if(!k)return;var bar=document.createElement("div");bar.className="sero-dc-toolbar";["\u{1F44D}","\u{1F525}","\u2620"].forEach(function(em){var b=document.createElement("button");b.type="button";b.className="sero-dc-btn";b.textContent=em;b.onclick=function(e){e.stopPropagation();toggleReaction(k,em);};bar.appendChild(b);});var ep=document.createElement("button");ep.type="button";ep.className="sero-dc-btn";ep.textContent="\u{1F600}";ep.onclick=function(e){e.stopPropagation();window.openSeroEmojiPicker(ep,function(em){toggleReaction(k,em);});};bar.appendChild(ep);var mb=document.createElement("button");mb.type="button";mb.className="sero-dc-btn";mb.textContent="\u22EF";mb.onclick=function(e){e.stopPropagation();document.querySelectorAll(".sero-dc-more").forEach(function(x){x.remove();});bar.classList.add("open");var m=document.createElement("div");m.className="sero-dc-more";var acts=[{l:"\u21A9 Ответить",f:function(){setReplyMessage(k);}},{l:"\u21AA Переслать",f:function(){window.openForwardModal(k);}},{l:"\u{1F4CC} Закрепить",f:function(){pinMessageItem(k);}},{l:"\u270F Изменить",f:function(){startEditMessage(k);}},{l:"\u{1F5D1} Удалить",d:1,f:function(){deleteMessageItem(k);}}];acts.forEach(function(a){var it=document.createElement("button");it.type="button";if(a.d)it.className="danger";it.textContent=a.l;it.onclick=function(ev){ev.stopPropagation();m.remove();bar.classList.remove("open");a.f();};m.appendChild(it);});bar.appendChild(m);setTimeout(function(){var cl=function(ev){if(!m.contains(ev.target)){m.remove();bar.classList.remove("open");document.removeEventListener("click",cl);}};document.addEventListener("click",cl);},20);};bar.appendChild(mb);el.appendChild(bar);});},400);
})();

setInterval(function(){document.querySelectorAll(".msg.in,.msg.out").forEach(function(m){if(m.dataset.bigEm)return;var raw=(m.childNodes[0]&&m.childNodes[0].nodeType===3?m.childNodes[0].textContent:"").trim();if(!raw){var sp=m.querySelector("span,div");if(sp&&!sp.className&&!sp.querySelector("*"))raw=sp.textContent.trim();}if(raw&&raw.length<=8&&/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D)+$/u.test(raw)){m.dataset.bigEm="1";m.style.background="transparent";m.style.boxShadow="none";m.style.padding="2px 4px";m.style.fontSize="44px";m.style.lineHeight="1.1";}});},350);

setInterval(function(){document.querySelectorAll(".msg.in,.msg.out").forEach(function(m){if(m.dataset.bigEm)return;var raw=(m.childNodes[0]&&m.childNodes[0].nodeType===3?m.childNodes[0].textContent:"").trim();if(!raw){var sp=m.querySelector("span,div");if(sp&&!sp.className&&!sp.querySelector("*"))raw=sp.textContent.trim();}if(raw&&raw.length<=8&&/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D)+$/u.test(raw)){m.dataset.bigEm="1";m.style.background="transparent";m.style.boxShadow="none";m.style.padding="2px 4px";m.style.fontSize="44px";m.style.lineHeight="1.1";}});},350);

if(typeof startEditMessage==='function') window.startEditMessage=startEditMessage;
