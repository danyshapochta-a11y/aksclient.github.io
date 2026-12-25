/* AksDLC — клиентская логика сайта (GitHub Pages, без бэкенда) */
(() => {
  'use strict';

  const DB_KEY = 'aksdlc_db_v1';
  const CURRENT_KEY = 'aksdlc_current_user';
  const ADMIN_NAME = 'Zefirrcoder';
  const LAUNCHER_URL = 'https://github.com/danyshapochta-a11y/launcher/releases/download/da/AksDLC.exe';
  const SUPPORT_URL = 'https://t.me/aksdlc';
  const SELLER = 'https://t.me/zefirrIJE';
  const PRICES = { '30': '100 ₽', '90': '250 ₽', forever: '400 ₽' };
  const PERIOD_LABEL = { '30': '30 дней', '90': '90 дней', forever: 'forever' };

  const defaultDb = () => ({
    users: [],
    keys: [],
    promos: {
      AKSFREE7: { days: 7, media: false, uses: 999 },
      ZEFIR: { days: 0, media: true, uses: 999 },
      LAUNCH30: { days: 30, media: false, uses: 999 }
    }
  });

  let db = loadDb();
  let currentUser = null;
  let selectedDays = '30';
  let selectedMethod = 'crypto';

  /* ---------- Хранилище ---------- */
  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return defaultDb();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.users)) return defaultDb();
      parsed.keys = Array.isArray(parsed.keys) ? parsed.keys : [];
      parsed.promos = parsed.promos && typeof parsed.promos === 'object' ? parsed.promos : {};
      return parsed;
    } catch (_) {
      return defaultDb();
    }
  }
  function saveDb() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (_) {
      toast('Не удалось сохранить данные: переполнено хранилище браузера');
    }
  }
  function nextUid() {
    const max = db.users.reduce((acc, u) => Math.max(acc, Number(u.uid) || 0), -1);
    return String(max + 1);
  }
  function genKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'AKS-';
    for (let i = 0; i < 20; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }
  function isAdmin(name) {
    return String(name || '').trim().toLowerCase() === ADMIN_NAME.toLowerCase();
  }
  function findUser(name) {
    return db.users.find(u => u.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;
  }
  function findByUid(id) {
    return db.users.find(u => u.uid === id) || null;
  }
  function subActive(user) {
    if (!user) return false;
    if (user.banned) return false;
    if (user.sub === 'forever') return true;
    if (!user.subUntil) return false;
    return new Date(user.subUntil).getTime() > Date.now();
  }
  function subLabel(user) {
    if (!user) return 'Нет';
    if (user.banned) return 'Забанен';
    if (user.sub === 'forever') return 'forever';
    if (subActive(user)) return `до ${new Date(user.subUntil).toLocaleDateString('ru-RU')}`;
    return 'Нет';
  }
  function addDays(user, days, media) {
    if (days === 'forever' || days === Infinity) {
      user.sub = 'forever';
      user.subUntil = null;
    } else {
      const n = Number(days) || 0;
      if (n > 0) {
        const base = subActive(user) && user.subUntil ? new Date(user.subUntil) : new Date();
        base.setDate(base.getDate() + n);
        user.sub = 'days';
        user.subUntil = base.toISOString();
      }
    }
    if (media) user.media = true;
    saveDb();
  }
  function clearSub(user) {
    user.sub = 'none';
    user.subUntil = null;
    saveDb();
  }

  async function hashPass(pass, salt) {
    const input = salt + '::' + pass;
    if (window.crypto && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv_' + (h >>> 0).toString(16);
  }
  function makeSalt() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  async function createUser(name, pass) {
    if (findUser(name)) return { error: 'Этот ник уже занят. Переключитесь на «Войти».' };
    let newUid = nextUid();
    while (findByUid(newUid)) newUid = nextUid();
    const salt = makeSalt();
    const user = {
      name,
      uid: newUid,
      salt,
      passHash: await hashPass(pass, salt),
      avatar: '',
      created: new Date().toLocaleDateString('ru-RU'),
      sub: 'none',
      subUntil: null,
      media: false,
      banned: false,
      promos: []
    };
    db.users.push(user);
    saveDb();
    return { user };
  }
  async function loginUser(name, pass) {
    const user = findUser(name);
    if (!user) return { error: 'Аккаунт не найден. Создайте его во вкладке «Регистрация».' };
    if (user.banned) return { error: 'Этот аккаунт заблокирован администратором' };
    if (!user.passHash || user.passHash !== await hashPass(pass, user.salt || '')) {
      return { error: 'Неверный пароль' };
    }
    return { user };
  }

  /* ---------- Утилиты ---------- */
  const $ = id => document.getElementById(id);
  let toastTimer;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast('Скопировано: ' + text);
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function showSection(id) {
    if (id === 'admin' && !(currentUser && isAdmin(currentUser.name))) {
      toast('Доступ только для Zefirrcoder');
      return;
    }
    document.querySelectorAll('.section').forEach(sec => {
      sec.classList.toggle('active', sec.id === id);
    });
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.toggle('active', link.getAttribute('href') === '#' + id);
    });
    if (id === 'cabinet') renderCabinet();
    if (id === 'admin') renderAdmin();
    if (id === 'shop') renderOrder();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Навигация ---------- */
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      showSection(el.getAttribute('href').slice(1));
    });
  });

  /* ---------- Авторизация ---------- */
  let authMode = 'login';
  function setAuthMode(mode) {
    authMode = mode;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
    $('auth-title').textContent = mode === 'login' ? 'С возвращением' : 'Создать аккаунт';
    $('auth-hint').textContent = mode === 'login'
      ? 'Введите никнейм и пароль вашего аккаунта.'
      : 'Придумайте никнейм и пароль — получите персональный UID.';
    $('auth-submit').textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    $('auth-pass').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('auth-error').textContent = '';
  }
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.tab));
  });
  $('pass-toggle').addEventListener('click', () => {
    const input = $('auth-pass');
    input.type = input.type === 'password' ? 'text' : 'password';
  });

  function openAuth(mode) {
    const target = mode || (db.users.length === 0 ? 'register' : 'login');
    setAuthMode(target);
    $('auth-name').value = currentUser && target === 'login' ? currentUser.name : '';
    $('auth-pass').value = '';
    $('auth-modal').hidden = false;
    setTimeout(() => $('auth-name').focus(), 50);
  }
  function closeAuth() { $('auth-modal').hidden = true; }
  $('btn-auth').addEventListener('click', () => openAuth('login'));
  $('btn-auth-2').addEventListener('click', () => openAuth('register'));
  document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeAuth));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAuth(); });

  $('auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('auth-name').value.trim().slice(0, 24);
    const pass = $('auth-pass').value;
    const err = $('auth-error');
    err.textContent = '';
    if (name.length < 2) { err.textContent = 'Никнейм слишком короткий (мин. 2 символа)'; return; }
    if (pass.length < 4) { err.textContent = 'Пароль слишком короткий (мин. 4 символа)'; return; }

    const result = authMode === 'login' ? await loginUser(name, pass) : await createUser(name, pass);
    if (result.error) { err.textContent = result.error; return; }

    currentUser = result.user;
    localStorage.setItem(CURRENT_KEY, currentUser.uid);
    closeAuth();
    applySession();
    toast(authMode === 'login' ? `С возвращением, ${currentUser.name}!` : `Аккаунт создан, ${currentUser.name}! UID: ${currentUser.uid}`);
  });

  $('btn-logout').addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem(CURRENT_KEY);
    applySession();
    showSection('home');
    toast('Вы вышли из аккаунта');
  });

  /* Простая проверка: скачать можно только при активной подписке */
  document.querySelectorAll('a[href*="AksDLC.exe"]').forEach(link => {
    link.addEventListener('click', e => {
      if (!currentUser || !subActive(currentUser)) {
        e.preventDefault();
        toast('Скачивание доступно только при активной подписке');
      }
    });
  });

  function applySession() {
    const logged = !!currentUser;
    $('btn-auth').textContent = logged ? currentUser.name : 'Войти';
    $('cabinet-guest').hidden = logged;
    $('cabinet-content').hidden = !logged;
    $('nav-admin').hidden = !logged || !isAdmin(currentUser.name);
    $('nav-cabinet').hidden = !logged;
    if (logged) {
      renderCabinet();
      renderOrder();
    } else {
      $('cabinet-guest').hidden = false;
      $('cabinet-content').hidden = true;
    }
  }

  /* ---------- Кабинет ---------- */
  function renderCabinet() {
    if (!currentUser) return;
    const u = findByUid(currentUser.uid) || currentUser;
    currentUser = u;
    $('profile-name').textContent = u.name;
    $('profile-uid').textContent = u.uid;
    $('profile-created').textContent = u.created;
    $('profile-sub').textContent = subLabel(u);
    $('profile-status').textContent = u.banned ? 'Забанен' : (subActive(u) ? 'Активен' : 'Без подписки');
    $('profile-media').hidden = !u.media;
    $('profile-banned').hidden = !u.banned;
    const avatar = $('profile-avatar');
    avatar.innerHTML = u.avatar ? `<img src="${u.avatar}" alt="аватар" />` : esc(u.name.charAt(0).toUpperCase());

    const userKeys = db.keys.filter(k => k.owner === u.uid);
    $('profile-keys-count').textContent = String(userKeys.length);
    $('my-keys').innerHTML = userKeys.length
      ? userKeys.map(k => `<div class="key-item"><code>${esc(k.key)}</code><span>${esc(PERIOD_LABEL[k.days] || k.days)}</span></div>`).join('')
      : '<div class="empty">Ключей пока нет. Их выдает администратор.</div>';
    $('my-promos').innerHTML = (u.promos || []).length
      ? u.promos.map(p => `<div class="promo-item"><span>${esc(p.code)}</span><span>${esc(p.effect)}</span></div>`).join('')
      : '<div class="empty">Промокоды не активировались</div>';
  }

  $('copy-uid').addEventListener('click', () => { if (currentUser) copy(currentUser.uid); });

  $('avatar-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file || !currentUser) return;
    if (file.size > 3 * 1024 * 1024) { toast('Файл слишком большой (макс. 3 МБ)'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        currentUser.avatar = canvas.toDataURL('image/jpeg', 0.82);
        saveDb();
        renderCabinet();
        toast('Аватар обновлён');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  $('promo-apply').addEventListener('click', () => {
    if (!currentUser) return;
    const code = $('promo-input').value.trim().toUpperCase();
    const msg = $('promo-msg');
    msg.className = 'promo-msg';
    if (!code) { msg.textContent = 'Введите промокод'; return; }

    // Сначала проверяем выданный админом ключ
    const key = db.keys.find(k => k.key.toUpperCase() === code && (!k.owner || k.owner === currentUser.uid) && !k.used);
    if (key) {
      key.used = true;
      key.owner = currentUser.uid;
      addDays(currentUser, key.days, false);
      currentUser.promos.push({ code, effect: PERIOD_LABEL[key.days] || key.days });
      saveDb();
      msg.className = 'promo-msg ok';
      msg.textContent = `Ключ активирован: ${PERIOD_LABEL[key.days] || key.days}`;
      renderCabinet();
      $('promo-input').value = '';
      return;
    }

    const promo = db.promos[code];
    if (!promo) {
      msg.className = 'promo-msg err';
      msg.textContent = 'Промокод не найден';
      return;
    }
    if (currentUser.promos.some(p => p.code === code)) {
      msg.className = 'promo-msg err';
      msg.textContent = 'Вы уже активировали этот промокод';
      return;
    }
    addDays(currentUser, promo.days, promo.media);
    currentUser.promos.push({ code, effect: [promo.days ? PERIOD_LABEL[promo.days] || `+${promo.days} дн.` : '', promo.media ? 'MEDIA' : ''].filter(Boolean).join(' · ') });
    saveDb();
    msg.className = 'promo-msg ok';
    msg.textContent = 'Промокод активирован!';
    renderCabinet();
    $('promo-input').value = '';
  });

  /* ---------- Покупка ---------- */
  document.querySelectorAll('.plan').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDays = btn.dataset.days;
      document.querySelectorAll('.plan').forEach(b => b.classList.toggle('selected', b === btn));
      renderOrder();
    });
  });
  document.querySelectorAll('.pay-method[data-method]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedMethod = btn.dataset.method;
      document.querySelectorAll('.pay-method[data-method]').forEach(b => b.classList.toggle('selected', b === btn));
      renderOrder();
    });
  });
  function renderOrder() {
    $('order-user').textContent = currentUser ? currentUser.name : 'не выбран';
    $('order-uid').textContent = currentUser ? currentUser.uid : '—';
    $('order-period').textContent = PERIOD_LABEL[selectedDays];
    $('order-method').textContent = 'Seller @zefirrIJE';
    $('order-price').textContent = PRICES[selectedDays];
    $('pay-note').textContent = 'Откроется чат с продавцом @zefirrIJE. Отправьте ваш UID и выбранный период — ключ выдаст администратор.';
  }
  document.querySelector('.plan[data-days="30"]').classList.add('selected');

  $('btn-buy').addEventListener('click', () => {
    if (!currentUser) { openAuth(); toast('Сначала войдите в аккаунт'); return; }
    if (currentUser.banned) { toast('Ваш аккаунт заблокирован'); return; }
    const text = `AksDLC | UID: ${currentUser.uid} | Период: ${PERIOD_LABEL[selectedDays]} | ${PRICES[selectedDays]}`;
    copy(text);
    window.open(SELLER, '_blank', 'noopener');
    toast('Данные заказа скопированы. Отправьте их продавцу @zefirrIJE');
  });

  /* ---------- Админ-панель ---------- */
  function renderAdmin() {
    const allowed = currentUser && isAdmin(currentUser.name);
    $('admin-denied').hidden = allowed;
    $('admin-content').hidden = !allowed;
    if (!allowed) return;

    const select = $('admin-key-target');
    const prev = select.value;
    select.innerHTML = '<option value="">Общий ключ (не привязан)</option>' +
      db.users.map(u => `<option value="${esc(u.uid)}">${esc(u.name)} · UID ${esc(u.uid)}</option>`).join('');
    select.value = prev;

    $('admin-count').textContent = String(db.users.length);
    $('admin-tbody').innerHTML = db.users.map(u => `
      <tr>
        <td><b>${esc(u.name)}</b>${isAdmin(u.name) ? ' 👑' : ''}</td>
        <td><code>UID ${esc(u.uid)}</code></td>
        <td><span class="status-tag ${subActive(u) ? 'status-active' : 'status-none'}">${esc(subLabel(u))}</span></td>
        <td>${u.media ? '<span class="status-tag status-active">MEDIA</span>' : '—'}</td>
        <td><div class="row-actions">
          <button class="btn btn-mini btn-primary" data-act="sub30" data-uid="${esc(u.uid)}">+30д</button>
          <button class="btn btn-mini btn-outline" data-act="subforever" data-uid="${esc(u.uid)}">forever</button>
          <button class="btn btn-mini btn-ghost" data-act="unsub" data-uid="${esc(u.uid)}">снять</button>
          <button class="btn btn-mini btn-outline" data-act="media" data-uid="${esc(u.uid)}">${u.media ? 'снять MEDIA' : 'MEDIA'}</button>
          <button class="btn ${u.banned ? 'btn-mini btn-outline' : 'btn-mini btn-danger-ghost'}" data-act="ban" data-uid="${esc(u.uid)}">${u.banned ? 'разбан' : 'бан'}</button>
          <button class="btn btn-mini btn-ghost" data-act="resetpass" data-uid="${esc(u.uid)}">пароль</button>
        </div></td>
      </tr>`).join('') || '<tr><td colspan="5" class="empty">Аккаунтов пока нет</td></tr>';

    $('admin-keys-tbody').innerHTML = db.keys.map(k => `
      <tr>
        <td><code>${esc(k.key)}</code></td>
        <td>${esc(PERIOD_LABEL[k.days] || k.days)}</td>
        <td>${esc(k.owner ? (findByUid(k.owner)?.name || k.owner) : 'общий')}</td>
        <td><span class="status-tag ${k.used ? 'status-none' : 'status-active'}">${k.used ? 'использован' : 'активен'}</span></td>
      </tr>`).join('') || '<tr><td colspan="4" class="empty">Ключей пока нет</td></tr>';
  }

  $('admin-gen-key').addEventListener('click', () => {
    if (!currentUser || !isAdmin(currentUser.name)) return;
    const days = $('admin-key-days').value;
    const owner = $('admin-key-target').value || null;
    const key = genKey();
    db.keys.push({ key, days, owner, used: false, created: new Date().toLocaleDateString('ru-RU') });
    if (owner) {
      const u = findByUid(owner);
      if (u) addDays(u, days, false);
    }
    saveDb();
    const box = $('generated-key');
    box.hidden = false;
    box.innerHTML = `<code>${esc(key)}</code><button class="btn btn-mini btn-outline" id="copy-gen">Копировать</button>`;
    $('copy-gen').addEventListener('click', () => copy(key));
    renderAdmin();
    if (currentUser.uid === owner) renderCabinet();
    toast('Ключ сгенерирован');
  });

  $('admin-tbody').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-act]');
    if (!btn || !currentUser || !isAdmin(currentUser.name)) return;
    const u = findByUid(btn.dataset.uid);
    if (!u) return;
    switch (btn.dataset.act) {
      case 'sub30': addDays(u, 30, false); toast(`${u.name}: +30 дней`); break;
      case 'subforever': addDays(u, 'forever', false); toast(`${u.name}: forever`); break;
      case 'unsub': clearSub(u); toast(`${u.name}: подписка снята`); break;
      case 'media': u.media = !u.media; saveDb(); toast(`${u.name}: MEDIA ${u.media ? 'выдана' : 'снята'}`); break;
      case 'ban': u.banned = !u.banned; saveDb(); toast(`${u.name}: ${u.banned ? 'забанен' : 'разбанен'}`); break;
      case 'resetpass': {
        const fresh = 'Aks12345';
        const salt = makeSalt();
        u.salt = salt;
        u.passHash = await hashPass(fresh, salt);
        saveDb();
        toast(`Новый пароль для ${u.name}: ${fresh}`);
        break;
      }
    }
    renderAdmin();
    if (currentUser.uid === u.uid) applySession();
  });

  /* ---------- Тема ---------- */
  const THEME_KEY = 'aksdlc_theme';
  if (localStorage.getItem(THEME_KEY) === 'light') document.body.classList.add('light');
  function syncThemeBtn() {
    $('theme-btn').textContent = document.body.classList.contains('light') ? '☾' : '☀';
  }
  $('theme-btn').addEventListener('click', () => {
    document.body.classList.toggle('light');
    localStorage.setItem(THEME_KEY, document.body.classList.contains('light') ? 'light' : 'dark');
    syncThemeBtn();
  });
  syncThemeBtn();

  /* ---------- Инициализация ---------- */
  const savedUid = localStorage.getItem(CURRENT_KEY);
  if (savedUid) {
    const u = findByUid(savedUid);
    if (u && !u.banned) currentUser = u;
    else localStorage.removeItem(CURRENT_KEY);
  }
  applySession();
  renderOrder();
})();
