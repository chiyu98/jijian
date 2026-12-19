(function () {
  'use strict';

  const C = window.RoleCore;
  const LS_KEY = 'duimian.state.v1';
  const COLORS = ['#8b9bff', '#ee93bd', '#6fd8c6', '#b79cff', '#f0bd7a', '#78b9ff', '#dd95d6', '#8fd8a8'];
  const CARD_BACK = 'assets/card-back.jpg';
  const DEFAULT_CARDS = ['assets/card-front-1.jpg', 'assets/card-front-2.jpg', 'assets/card-front-3.jpg', 'assets/card-front-4.jpg'];
  // 版本号唯一来源：改这里后运行 node dev/build-web.mjs 会自动同步 build.gradle 与 package.json
  const APP_VERSION = '0.1.1';
  const UPDATE_REPO = 'chiyu98/jijian';

  /* ---------------- state ---------------- */

  function defaultApi() {
    return { baseUrl: '', key: '', model: '', temperature: 0.8, imageModel: '', imageBaseUrl: '', imageKey: '' };
  }
  function defaultProactive() {
    return { enabled: false, intervalHours: 4, quietStart: '23:00', quietEnd: '08:00', notify: true };
  }
  function defaultState() {
    return { api: defaultApi(), me: { name: '', identity: '', desc: '' }, characters: [], messages: {}, memories: {} };
  }
  function normalizeState(raw) {
    const s = Object.assign(defaultState(), raw || {});
    s.api = Object.assign(defaultApi(), s.api || {});
    s.me = Object.assign({ name: '', identity: '', desc: '' }, s.me || {});
    s.characters = Array.isArray(s.characters) ? s.characters : [];
    s.messages = s.messages && typeof s.messages === 'object' ? s.messages : {};
    s.memories = s.memories && typeof s.memories === 'object' ? s.memories : {};
    s.characters.forEach((c, i) => {
      if (!c.card) c.card = {};
      if (typeof c.portrait !== 'string') c.portrait = '';
      if (typeof c.style !== 'number') c.style = i % DEFAULT_CARDS.length;
      if (typeof c.enabled !== 'boolean') c.enabled = true;
      if (!c.color) c.color = COLORS[i % COLORS.length];
      c.proactive = Object.assign(defaultProactive(), c.proactive || {});
      if (typeof c.unread !== 'number') c.unread = 0;
      if (!c.createdAt) c.createdAt = Date.now() - (s.characters.length - i) * 1000;
      if (!c.lastActiveAt) c.lastActiveAt = 0;
      if (typeof c.memDone !== 'number') {
        c.memDone = (s.messages[c.id] || []).filter(m => m && (m.role === 'user' || m.role === 'assistant') && m.content).length;
      }
    });
    return s;
  }
  function loadState() {
    try { return normalizeState(JSON.parse(localStorage.getItem(LS_KEY) || 'null')); }
    catch (e) { return defaultState(); }
  }

  let state = loadState();
  let route = { name: 'table' };
  let editingId = null;
  let edPortrait = '';
  let edStyle = 0;
  let organizing = false;
  let generatingArt = false;
  let pickedId = null;
  let pickAngle = 0;
  let pickDrag = null;
  let settingsOpen = false;
  let settingsNotice = '';
  let memberOpen = false;
  let busyCharId = null;
  let streamingCharId = null;
  let streamingText = '';
  let proactiveBusy = false;
  let toastTimer = null;
  let splashTimer = null;
  let splashDone = false;

  /* ---------------- utils ---------------- */

  function uid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ts) { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fmtListTime(ts) {
    if (!ts) return '';
    const d = new Date(ts), now = new Date();
    if (d.toDateString() === now.toDateString()) return fmtTime(ts);
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天';
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate();
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }
  function fmtFull(ts) {
    const d = new Date(ts), now = new Date();
    const hm = fmtTime(ts);
    if (d.toDateString() === now.toDateString()) return hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function daysKnown(c) {
    const t = c.createdAt || Date.now();
    return Math.max(1, Math.floor((Date.now() - t) / 86400000) + 1);
  }
  function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function getChar(id) { return state.characters.find(c => c.id === id) || null; }
  function lastTs(cid) { const l = state.messages[cid] || []; return l.length ? (l[l.length - 1].time || 0) : 0; }
  function parseHours(v) { const n = parseFloat(v); return isFinite(n) && n > 0 ? Math.min(n, 24 * 30) : 4; }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
    catch (e) { toast('本地存储空间不足，立绘可能无法保存'); }
  }
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  /* ---------------- icons ---------------- */

  const ICON = {
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.4-4.1-1L3 20l1.1-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="11" height="16" rx="2"/><path d="M5 6.5v12A2.5 2.5 0 0 0 7.5 21H16"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>'
  };

  /* ---------------- API ---------------- */

  function apiReady() {
    const a = state.api;
    return !!(String(a.baseUrl || '').trim() && String(a.key || '').trim() && String(a.model || '').trim());
  }
  function ensureApi(notice) {
    if (apiReady()) return true;
    settingsNotice = notice || '还没有配置 AI，先配置好对话接口吧。';
    toast('还没有配置 AI');
    settingsOpen = true;
    renderOverlays();
    return false;
  }
  function ensureImageAPI() {
    if (!ensureApi('还没有配置 AI，先配置好对话接口吧。')) return false;
    if (!String(state.api.imageModel || '').trim()) {
      settingsNotice = '还没有填写「生图模型」。在设置里填好生图模型后，就能 AI 生成立绘了。';
      toast('请先填写生图模型');
      settingsOpen = true;
      renderOverlays();
      return false;
    }
    return true;
  }
  function withTimeout(promise, ms, msg) {
    let timer;
    const t = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(msg || '请求超时，请重试')), ms); });
    return Promise.race([promise, t]).finally(() => clearTimeout(timer));
  }
  function endpoint(base) {
    let u = String(base || '').trim().replace(/\/+$/, '');
    if (!u.endsWith('/chat/completions')) u += '/chat/completions';
    return u;
  }
  function modelsEndpoint(base) {
    let u = String(base || '').trim().replace(/\/+$/, '');
    if (u.endsWith('/chat/completions')) u = u.slice(0, -'/chat/completions'.length);
    if (!u) return '';
    if (u.endsWith('/models')) return u;
    return u + '/models';
  }
  function parseModelIds(data) {
    let raw = [];
    if (Array.isArray(data)) raw = data;
    else if (data && Array.isArray(data.data)) raw = data.data;
    else if (data && Array.isArray(data.models)) raw = data.models;
    const out = [];
    const seen = new Set();
    for (const it of raw) {
      let id = '';
      if (typeof it === 'string') id = it;
      else if (it && typeof it === 'object') id = it.id || it.name || it.model || '';
      id = String(id || '').trim().replace(/^models\//, '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    out.sort((a, b) => a.localeCompare(b));
    return out;
  }
  async function fetchModelIds(base, key) {
    const url = modelsEndpoint(base);
    if (!url) throw new Error('请先填写接口地址');
    const res = await withTimeout(fetch(url, {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + key }
    }), 20000, '获取模型超时，请检查网络或接口地址');
    if (!res.ok) {
      const m = await readErr(res);
      throw new Error('接口返回 ' + res.status + (m ? '：' + m : ''));
    }
    const data = await withTimeout(res.json(), 20000, '读取模型列表超时');
    return parseModelIds(data);
  }
  async function readErr(res) {
    let t = '';
    try { t = await res.text(); } catch (e) {}
    let m = '';
    try { const j = JSON.parse(t); m = (j.error && (j.error.message || j.error)) || j.message || ''; } catch (e) { m = t; }
    return String(m || res.statusText || '').slice(0, 200);
  }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function parseRetryAfter(res) {
    const h = res.headers && res.headers.get ? res.headers.get('Retry-After') : null;
    if (!h) return 0;
    const sec = parseFloat(h);
    if (isFinite(sec)) return Math.max(0, sec * 1000);
    const t = Date.parse(h);
    return isNaN(t) ? 0 : Math.max(0, t - Date.now());
  }
  function apiError(status, raw) {
    const detail = String(raw || '').slice(0, 120);
    let msg;
    if (status === 429) msg = '请求太频繁，接口限流（429）';
    else if (status === 401) msg = 'API Key 无效或未授权（401）';
    else if (status === 403) msg = '没有访问权限（403）';
    else if (status === 404) msg = '接口地址不存在（404），请检查 Base URL';
    else if (status >= 500) msg = '接口服务暂时不可用（' + status + '）';
    else msg = '接口返回 ' + status;
    if (detail && status !== 429) msg += '：' + detail;
    const err = new Error(msg);
    err.status = status;
    return err;
  }
  const RETRY_MAX_WAIT = 12000;
  async function fetchApi(payload, opts) {
    opts = opts || {};
    const a = state.api;
    const maxRetry = typeof opts.retry === 'number' ? opts.retry : 3;
    let attempt = 0;
    while (true) {
      const res = await withTimeout(fetch(endpoint(a.baseUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + a.key },
        body: JSON.stringify(Object.assign({ model: a.model, temperature: Number(a.temperature) || 0.8 }, payload))
      }), 60000, '请求超时，请检查网络或接口地址');
      if (res.ok) return res;
      const raw = await readErr(res);
      const status = res.status;
      if ((status === 429 || (status >= 500 && status < 600)) && attempt < maxRetry) {
        attempt++;
        const ra = parseRetryAfter(res);
        const waitMs = ra > 0 ? Math.min(ra, RETRY_MAX_WAIT) : Math.min(1000 * Math.pow(2, attempt - 1) + Math.random() * 400, 8000);
        if (opts.onRetry) { try { opts.onRetry({ attempt: attempt, status: status, waitMs: Math.round(waitMs) }); } catch (e) {} }
        await sleep(waitMs);
        continue;
      }
      throw apiError(status, raw);
    }
  }
  async function completeChat(messages, opts) {
    const res = await fetchApi({ messages, stream: false }, opts);
    const data = await withTimeout(res.json(), 60000, '读取响应超时');
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return String(text || '').trim();
  }
  async function testApiConfig(base, key, model) {
    const res = await withTimeout(fetch(endpoint(base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: '你好' }], stream: false })
    }), 25000, '连接超时');
    if (!res.ok) {
      const m = await readErr(res);
      throw new Error('接口返回 ' + res.status + (m ? '：' + m : ''));
    }
    const data = await withTimeout(res.json(), 25000, '读取响应超时');
    if (!data || !data.choices) throw new Error('返回格式不兼容');
    return true;
  }
  async function streamChat(messages, onDelta, opts) {
    const res = await fetchApi({ messages, stream: true }, opts);
    if (!res.body || !res.body.getReader) {
      const data = await res.json();
      const text = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
      if (text) onDelta(text);
      return String(text).trim();
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder('utf-8');
    let buf = '', full = '';
    while (true) {
      const { done, value } = await withTimeout(reader.read(), 60000, '响应超时');
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let json;
        try { json = JSON.parse(payload); } catch (e) { continue; }
        const ch = json && json.choices && json.choices[0];
        const piece = (ch && ch.delta && ch.delta.content) || '';
        if (piece) { full += piece; onDelta(piece); }
      }
    }
    return full.trim();
  }
  function imageEndpoint() {
    const a = state.api;
    let base = String(a.imageBaseUrl || a.baseUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new Error('请先在设置里填写生图接口地址');
    if (!base.endsWith('/images/generations')) {
      if (base.endsWith('/chat/completions')) base = base.slice(0, -'/chat/completions'.length);
      base += '/images/generations';
    }
    return { url: base, key: String(a.imageKey || a.key || '').trim(), model: String(a.imageModel || '').trim() };
  }
  async function generateImage(prompt) {
    const ep = imageEndpoint();
    if (!ep.model) throw new Error('请先在设置里填写生图模型');
    const res = await withTimeout(fetch(ep.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ep.key },
      body: JSON.stringify({ model: ep.model, prompt, n: 1, size: '1024x1024' })
    }), 120000, '生图超时，请重试');
    if (!res.ok) {
      const m = await readErr(res);
      throw new Error('生图接口返回 ' + res.status + (m ? '：' + m : ''));
    }
    const json = await withTimeout(res.json(), 60000, '读取生图结果超时');
    const item = json && json.data && json.data[0];
    if (!item) throw new Error('生图接口没有返回图片');
    if (item.b64_json) return 'data:image/png;base64,' + item.b64_json;
    if (item.url) {
      try {
        const r2 = await withTimeout(fetch(item.url), 60000, '下载生成图片超时');
        const blob = await r2.blob();
        return await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result);
          fr.onerror = () => reject(new Error('读取图片失败'));
          fr.readAsDataURL(blob);
        });
      } catch (e) { return item.url; }
    }
    throw new Error('生图接口返回格式不支持');
  }

  /* ---------------- card helpers ---------------- */

  function charNo(c) {
    const i = state.characters.findIndex(x => x.id === c.id);
    return i >= 0 ? pad2(i + 1) : '--';
  }
  function charTags(c) { return C.parseTags(c && c.card && c.card.personality, 3); }
  function charIdentity(c) {
    const id = String((c && c.card && c.card.identity) || '').replace(/\s+/g, ' ').trim();
    return id || '尚未落笔的设定';
  }
  function charCatch(c) {
    const card = (c && c.card) || {};
    const cp = String(card.catchphrase || '').trim();
    if (cp) return cp;
    const first = String(card.examples || '').trim().split(/\r?\n/)[0] || '';
    return first.replace(/^[「『"“]+|[」』"”]+$/g, '').trim();
  }
  function charCardData(c, no) {
    return {
      name: c.name || '未命名', identity: charIdentity(c), tags: charTags(c), catch: charCatch(c),
      portrait: c.portrait || '', style: typeof c.style === 'number' ? c.style : 0, no: no || charNo(c)
    };
  }
  function cardFrontHtml(d, opts) {
    opts = opts || {};
    const style = typeof d.style === 'number' ? d.style : 0;
    const art = d.portrait ? d.portrait : DEFAULT_CARDS[((style % DEFAULT_CARDS.length) + DEFAULT_CARDS.length) % DEFAULT_CARDS.length];
    const first = String(d.name || '未').trim()[0] || '未';
    const tags = (d.tags || []).slice(0, opts.big ? 4 : 2);
    const catchText = d.catch || '';
    let h = '<div class="cf' + (opts.big ? ' cf-big' : '') + '">';
    h += '<img class="cf-art" src="' + esc(art) + '" alt="" draggable="false">';
    h += '<div class="cf-shade"></div><div class="cf-holo"></div>';
    h += '<div class="cf-corner"><b>' + esc(first) + '</b><i>NO.' + esc(d.no || '--') + '</i></div>';
    h += '<div class="cf-info">';
    if (tags.length) h += '<div class="cf-tags">' + tags.map(t => '<span>' + esc(t) + '</span>').join('') + '</div>';
    h += '<div class="cf-name">' + esc(d.name || '未命名') + '</div>';
    h += '<div class="cf-id">' + esc(d.identity || '') + '</div>';
    if (opts.big && catchText) h += '<div class="cf-catch">' + esc(catchText) + '</div>';
    h += '</div><div class="cf-frame"></div></div>';
    return h;
  }
  function avatarHtml(c, size) {
    const initial = esc(String(c.name || '未').trim()[0] || '未');
    if (c.portrait) return '<span class="avatar" style="width:' + size + 'px;height:' + size + 'px"><img src="' + esc(c.portrait) + '" alt=""></span>';
    return '<span class="avatar" style="width:' + size + 'px;height:' + size + 'px;background:' + esc(c.color || COLORS[0]) + '">' + initial + '</span>';
  }
  function drawCardImage(img, w, h) {
    const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
    const target = w / h;
    let sw = iw, sh = ih, sx = 0, sy = 0;
    if (iw / ih > target) { sw = ih * target; sx = (iw - sw) / 2; }
    else { sh = iw / target; sy = (ih - sh) / 2; }
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b0e1c';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.86);
  }
  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error('读取文件失败'));
      fr.readAsDataURL(file);
    });
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!String(src).startsWith('data:') && !String(src).startsWith('blob:')) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = src;
    });
  }

  /* ---------------- tabbar ---------------- */

  function renderTabbar() {
    const el = document.getElementById('tabbar');
    if (!el) return;
    const show = ['chats', 'table', 'me'].includes(route.name);
    const tabs = [
      { key: 'chats', label: '聊天', icon: ICON.chat },
      { key: 'table', label: '角色', icon: ICON.cards },
      { key: 'me', label: '我的', icon: ICON.me }
    ];
    if (!el.dataset.ready) {
      el.innerHTML = '<nav class="tabbar"><span class="tab-ind"></span>' +
        tabs.map(t =>
          '<button class="tab" data-tab="' + t.key + '" onclick="App.go(\'' + t.key + '\')">' +
            '<span class="tab-ico">' + t.icon + '</span>' +
            '<span class="tab-txt">' + t.label + '</span>' +
          '</button>'
        ).join('') + '</nav>';
      el.dataset.ready = '1';
    }
    el.classList.toggle('hidden', !show);
    const active = show ? route.name : 'table';
    const idx = Math.max(0, tabs.findIndex(t => t.key === active));
    const nav = el.firstElementChild;
    const ind = nav.querySelector('.tab-ind');
    if (ind) ind.style.transform = 'translateX(' + (idx * 100) + '%)';
    const badge = state.characters.reduce((n, c) => n + (c.enabled ? (c.unread || 0) : 0), 0);
    nav.querySelectorAll('.tab').forEach(btn => {
      const key = btn.dataset.tab;
      btn.classList.toggle('active', key === active);
      const ico = btn.querySelector('.tab-ico');
      let dot = ico.querySelector('.tab-badge');
      if (key === 'chats' && badge) {
        if (!dot) { dot = document.createElement('i'); dot.className = 'tab-badge'; ico.appendChild(dot); }
        dot.textContent = badge > 99 ? '99+' : String(badge);
      } else if (dot) { dot.remove(); }
    });
  }

  /* ---------------- page: table (角色牌桌) ---------------- */

  function tableCardHtml(c) {
    return '<div class="tcard' + (c.enabled ? '' : ' off') + '" data-id="' + c.id + '" onclick="App.pickCard(\'' + c.id + '\')">' +
      '<div class="tcard-inner">' +
        '<div class="tcard-face tcard-front">' + cardFrontHtml(charCardData(c)) + '</div>' +
        '<div class="tcard-face tcard-back"><img src="' + CARD_BACK + '" alt=""></div>' +
      '</div>' +
      (c.unread ? '<span class="card-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '') +
      '</div>';
  }
  function realSlotHtml() {
    return '<div class="tcard real-slot" id="real-slot" role="button" onclick="App.openMember()">' +
      '<div class="rs-inner">' +
        '<div class="rs-seal serif">真</div>' +
        '<div class="rs-title serif">真人蒸馏</div>' +
        '<div class="rs-sub">把想念的人<br>蒸馏成一张牌</div>' +
        '<div class="rs-tag">高级版 · 待开发</div>' +
      '</div>' +
      '</div>';
  }
  function pageTable() {
    const list = state.characters;
    let body;
    if (!list.length) {
      body = '<div class="table-empty">' +
        '<div class="table-ghost"><img src="' + CARD_BACK + '" alt=""></div>' +
        '<div class="te-title">叶子册还空着</div>' +
        '<div class="te-sub">与君初相识，犹如故人归。<br>点右上角 + 创建第一张牌，翻开便是遇见。</div>' +
        '<button class="btn primary" onclick="App.openEditor(null)">创建第一张牌</button>' +
        '<button class="te-member" id="btn-real-slot" onclick="App.openMember()"><span class="te-m-tag">高级版</span>真人蒸馏 · 待开发</button>' +
        '</div>';
    } else {
      body = '<div class="table-scroll"><div class="card-grid">' + list.map(tableCardHtml).join('') + realSlotHtml() + '</div></div>';
    }
    return '<div class="page table-page">' +
      '<header class="nav">' +
        '<div class="nav-title left"><div class="nav-name serif">叶子册</div><div class="nav-sub">' + (list.length ? '共 ' + list.length + ' 张牌 · 点一张拿起' : '你的角色牌桌') + '</div></div>' +
        '<button class="nav-btn round gold" id="btn-new-char" onclick="App.openEditor(null)" aria-label="新建角色">' + ICON.plus + '</button>' +
      '</header>' +
      body +
      '</div>';
  }

  /* ---------------- overlays: pick (拿起卡牌) ---------------- */

  function pickHintTexts(enabled) {
    return {
      state: enabled ? '正面朝上 · 已开启' : '背面朝上 · 已收起',
      hint: '按住卡牌左右滑动翻面',
      note: enabled ? '翻到背面即收起角色，不在聊天列表显示' : '翻回正面即重新开启角色'
    };
  }
  function pickHtml() {
    const c = getChar(pickedId);
    if (!c) return '';
    const data = charCardData(c);
    const txt = pickHintTexts(c.enabled);
    return '<div class="pick-mask" onclick="App.closePick()">' +
      '<div class="pick-stage" onclick="event.stopPropagation()">' +
        '<div class="pick-card' + (c.enabled ? '' : ' off') + '" id="pick-card" onpointerdown="App.pickDown(event)" onpointermove="App.pickMove(event)" onpointerup="App.pickEnd(event)" onpointercancel="App.pickCancel(event)">' +
          '<div class="pick-inner" style="transform:rotateY(' + pickAngle + 'deg)">' +
            '<div class="pick-face pick-front">' + cardFrontHtml(data, { big: true }) + '</div>' +
            '<div class="pick-face pick-back"><img src="' + CARD_BACK + '" alt="" draggable="false"></div>' +
          '</div>' +
        '</div>' +
        '<div class="pick-state" id="pick-state">' + txt.state + '</div>' +
        '<div class="pick-hint" id="pick-hint">' + txt.hint + '</div>' +
        '<div class="pick-note" id="pick-note">' + txt.note + '</div>' +
        '<div class="pick-actions">' +
          '<button class="btn primary" id="btn-enter-editor" onclick="App.openEditor(\'' + c.id + '\')">进入设定</button>' +
        '</div>' +
        '<button class="pick-close" onclick="App.closePick()" aria-label="收起">' + ICON.close + '</button>' +
      '</div></div>';
  }

  /* ---------------- overlays: settings modal ---------------- */

  function settingsHtml() {
    const a = state.api;
    return '<div class="modal-mask" onclick="App.closeSettings()">' +
      '<div class="modal settings-modal" onclick="event.stopPropagation()">' +
        '<div class="modal-head"><div class="modal-title serif">设置</div><button class="modal-x" id="settings-x" onclick="App.closeSettings()" aria-label="关闭">' + ICON.close + '</button></div>' +
        '<div class="modal-body">' +
          (settingsNotice ? '<div class="notice" id="settings-notice">' + esc(settingsNotice) + '</div>' : '') +
          '<div class="panel-title">AI 对话接口</div>' +
          '<p class="hint">支持 OpenAI 兼容接口（/chat/completions）。接口地址、Key 和模型只保存在本机。</p>' +
          '<div class="field"><label for="api-base">接口地址 Base URL</label><input id="api-base" placeholder="https://api.openai.com/v1" value="' + esc(a.baseUrl) + '"></div>' +
          '<div class="field"><label for="api-key">API Key</label><input id="api-key" type="password" placeholder="sk-…" value="' + esc(a.key) + '"></div>' +
          '<div class="field"><label for="api-model">对话模型</label><div class="model-row"><input id="api-model" placeholder="gpt-4o-mini" value="' + esc(a.model) + '"><button type="button" class="model-refresh" id="btn-fetch-models" onclick="App.fetchModels()">获取模型</button></div></div>' +
          '<div class="api-test" id="model-hint"></div>' +
          '<div class="model-list" id="model-list"></div>' +
          '<div class="field"><label for="api-temp">温度</label><input id="api-temp" type="number" min="0" max="2" step="0.1" value="' + esc(String(a.temperature)) + '"></div>' +
          '<div class="temp-tip" id="temp-tip">' +
            '<div class="tt-head">温度控制回复的随机发挥程度，范围 0–2，数字越小越稳、越大越跳脱：</div>' +
            '<div class="tt-row"><span class="tt-k">0 ~ 0.3</span><span class="tt-v">最稳，回答更固定、少变化，适合整理设定</span></div>' +
            '<div class="tt-row"><span class="tt-k">0.7 ~ 0.9</span><span class="tt-v">自然有起伏，适合日常聊天（默认 0.8）</span></div>' +
            '<div class="tt-row"><span class="tt-k">1.2 以上</span><span class="tt-v">更有脑洞、更跳脱，也更容易跑题或胡言乱语</span></div>' +
          '</div>' +
          '<div class="row-btns"><button class="btn" id="btn-save-api" onclick="App.saveApi()">保存</button><button class="btn" id="btn-test-api" onclick="App.testApi()">测试连接</button></div>' +
          '<div class="api-test" id="api-test"></div>' +
          '<div class="divider"></div>' +
          '<div class="panel-title">AI 生图（可选）</div>' +
          '<p class="hint">用于角色立绘的「AI 生成」，走 OpenAI 兼容的 /images/generations。默认复用上面的接口地址和 Key。</p>' +
          '<div class="field"><label for="api-image-model">生图模型</label><input id="api-image-model" placeholder="如 gpt-image-1 / dall-e-3（留空则不用 AI 生图）" value="' + esc(a.imageModel) + '"></div>' +
          '<div class="field"><label for="api-image-base">生图接口地址（可选）</label><input id="api-image-base" placeholder="留空则复用上面的 Base URL" value="' + esc(a.imageBaseUrl) + '"></div>' +
          '<div class="field"><label for="api-image-key">生图 API Key（可选）</label><input id="api-image-key" type="password" placeholder="留空则复用上面的 API Key" value="' + esc(a.imageKey) + '"></div>' +
        '</div>' +
        '<div class="modal-foot"><button class="btn primary full" id="settings-done" onclick="App.saveApi(true)">保存并完成</button></div>' +
      '</div></div>';
  }
  /* ---------------- overlays: 高级版 · 会员中心（占位界面） ---------------- */

  function memberHtml() {
    return '<div class="modal-mask" onclick="App.closeMember()">' +
      '<div class="modal member-modal" onclick="event.stopPropagation()">' +
        '<div class="modal-head"><div class="modal-title serif">高级版</div><button class="modal-x" id="member-x" onclick="App.closeMember()" aria-label="关闭">' + ICON.close + '</button></div>' +
        '<div class="modal-body">' +
          '<div class="member-hero">' +
            '<div class="mh-seal serif">高</div>' +
            '<div class="mh-main"><div class="mh-title serif">为爱发电 · 解锁高级版</div><div class="mh-sub">现有的角色、聊天、记忆、主动消息全部永久免费；高级版只为一件新事。</div></div>' +
          '</div>' +
          '<div class="mh-perk">' +
            '<div class="mh-p-head"><span class="mh-p-name">真人蒸馏</span><span class="mh-p-tag">待开发</span></div>' +
            '<p class="mh-p-desc">把对一个人的所有印象、聊天记录、朋友圈统统喂给 AI，蒸馏成一张像 TA 的角色牌，让 TA 用真人的口吻陪你说话。</p>' +
          '</div>' +
          '<div class="divider"></div>' +
          '<div class="panel-title">① 扫码为爱发电</div>' +
          '<div class="pay-box">' +
            '<div class="pay-qr-wrap"><img class="pay-qr" id="pay-qr" src="assets/support-qr.svg" alt="收款码占位"><span class="pay-qr-cap">收款码占位</span></div>' +
            '<div class="pay-info">' +
              '<div class="pay-price serif">¥ --</div>' +
              '<div class="pay-note">价格与收款码待补充；付款后凭激活码开通。</div>' +
              '<button class="btn" id="btn-copy-buy" onclick="App.memberCopyBuy()">复制购买链接</button>' +
            '</div>' +
          '</div>' +
          '<div class="divider"></div>' +
          '<div class="panel-title">② 输入激活码</div>' +
          '<p class="hint">付款后把拿到的激活码粘贴在这里，即可升级为高级版。</p>' +
          '<div class="field"><textarea id="member-lic-input" rows="2" placeholder="粘贴激活码…"></textarea></div>' +
          '<div class="org-row"><button class="btn primary" id="btn-member-activate" onclick="App.memberActivate()">激活</button><span class="org-status" id="member-lic-status"></span></div>' +
          '<p class="hint member-foot-note">会员体系开发中：购买与激活暂未开放，敬请期待。激活码只保存在本机。</p>' +
        '</div>' +
      '</div></div>';
  }
  function openMember() {
    pickedId = null;
    memberOpen = true;
    renderOverlays();
  }
  function closeMember() {
    memberOpen = false;
    renderOverlays();
  }
  function memberActivate() {
    const st = document.getElementById('member-lic-status');
    const msg = '激活功能开发中，敬请期待';
    if (st) st.textContent = msg;
    toast(msg);
  }
  function memberCopyBuy() {
    toast('购买链接待补充，上线后替换为爱发电链接');
  }
  function renderOverlays() {
    const el = document.getElementById('overlays');
    if (!el) return;
    el.innerHTML = (pickedId && getChar(pickedId) ? pickHtml() : '') + (memberOpen ? memberHtml() : '') + (settingsOpen ? settingsHtml() : '') + (updateOpen && updateInfo ? updateHtml(updateInfo) : '');
  }

  /* ---------------- page: editor (角色设定) ---------------- */

  function pageEditor() {
    const isNew = !editingId;
    const c = isNew ? null : getChar(editingId);
    if (!isNew && !c) { route = { name: 'table' }; return pageTable(); }
    const card = (c && c.card) || {};
    const p = Object.assign(defaultProactive(), (c && c.proactive) || {});
    const preview = {
      name: isNew ? '未命名' : (c.name || '未命名'),
      identity: isNew ? '写下一句身份，牌面就活过来了' : charIdentity(c),
      tags: isNew ? ['新牌'] : charTags(c),
      catch: isNew ? '' : charCatch(c),
      portrait: edPortrait, style: edStyle, no: isNew ? '--' : charNo(c)
    };
    const fld = (id, label, value, opts) => {
      opts = opts || {};
      const attrs = 'id="' + id + '" placeholder="' + esc(opts.ph || '') + '" oninput="App.previewCard()"';
      return '<div class="field"><label for="' + id + '">' + label + '</label>' +
        (opts.area
          ? '<textarea ' + attrs + ' rows="' + (opts.rows || 2) + '">' + esc(value || '') + '</textarea>'
          : '<input ' + attrs + ' value="' + esc(value || '') + '">') + '</div>';
    };
    const orgPanel = isNew
      ? '<section class="panel org-panel">' +
          '<div class="panel-title">AI 整理蒸馏文本</div>' +
          '<p class="hint">把任意格式的角色蒸馏文本粘贴进来，「既见」会整理成结构化角色卡（只整理，不脑补）。</p>' +
          '<textarea id="org-text" rows="4" placeholder="粘贴角色蒸馏文本…"></textarea>' +
          '<div class="org-row"><button class="btn primary" id="org-btn" onclick="App.organize()">AI 整理成角色卡</button><span class="org-status" id="org-status">' + (organizing ? '整理中…' : '') + '</span></div>' +
        '</section>'
      : '';
    return '<div class="page editor-page">' +
      '<header class="nav">' +
        '<button class="nav-btn round" onclick="App.go(\'table\')" aria-label="返回">' + ICON.back + '</button>' +
        '<div class="nav-title"><div class="nav-name serif">' + (isNew ? '新建角色' : '角色设定') + '</div><div class="nav-sub">' + (isNew ? '翻开一张新牌' : '第 ' + charNo(c) + ' 号叶子') + '</div></div>' +
        '<button class="nav-btn pill primary" id="btn-save" onclick="App.saveEditor()">保存</button>' +
      '</header>' +
      '<div class="scroll pad">' +
        orgPanel +
        '<section class="panel art-panel">' +
          '<div class="panel-title">卡面立绘</div>' +
          '<div class="art-row">' +
            '<div class="editor-card" id="card-preview">' + cardFrontHtml(preview, { big: true }) + '</div>' +
            '<div class="art-ctrl">' +
              '<button class="btn" id="btn-upload" onclick="App.pickPortrait()">上传立绘</button>' +
              '<input type="file" id="f-portrait-file" accept="image/*" hidden onchange="App.onPortraitFile(this)">' +
              '<button class="btn" id="btn-ai-art" onclick="App.aiPortrait()">AI 生成</button>' +
              '<button class="btn" id="btn-default-art" onclick="App.cycleDefaultArt()">换默认牌</button>' +
              '<div class="art-status" id="art-status">' + (edPortrait ? '已使用自定义立绘' : '当前使用默认牌') + '</div>' +
            '</div>' +
          '</div>' +
          '<p class="hint" style="margin:12px 0 0">正面的视觉主体可以用自己上传的立绘、AI 生成（需在设置里填写生图模型），或使用一套默认牌。</p>' +
        '</section>' +
        '<section class="panel">' +
          '<div class="panel-title">人物设定</div>' +
          fld('f-name', '名字 <i>*</i>', isNew ? '' : (c.name || ''), { ph: '比如：林晚' }) +
          fld('f-identity', '身份', card.identity, { ph: '年龄、身份、外貌等基本信息', area: true, rows: 2 }) +
          fld('f-personality', '性格', card.personality, { ph: '性格特点、价值观、雷点…', area: true, rows: 2 }) +
          fld('f-speech', '说话风格', card.speechStyle, { ph: '语气、用词习惯、怎么称呼对方', area: true, rows: 2 }) +
          fld('f-catch', '口头禅', card.catchphrase, { ph: '比如：……嗯。' }) +
          fld('f-bg', '背景经历', card.background, { area: true, rows: 2 }) +
          fld('f-examples', '示例台词（学习其中的语气和用词，不要照抄）', card.examples, { ph: '每段一行，比如：「这本书你拿去吧。」', area: true, rows: 3 }) +
          fld('f-taboos', '绝对禁忌（绝对不会做、不会说的话）', card.taboos, { area: true, rows: 2 }) +
          fld('f-extra', '补充设定', card.extra, { area: true, rows: 2 }) +
        '</section>' +
        '<section class="panel">' +
          '<div class="panel-title">主动联络</div>' +
          '<div class="check-row"><div><div class="cr-t">让 TA 主动找你</div><div class="cr-s">软件在后台或打开时，TA 会时不时主动发来消息</div></div>' +
            '<label class="switch"><input type="checkbox" id="f-proactive"' + (p.enabled ? ' checked' : '') + '><span class="slider"></span></label></div>' +
          '<div class="inline">' +
            '<div class="field"><label for="f-interval">间隔（小时）</label><input id="f-interval" type="number" min="0.1" step="0.1" value="' + esc(String(p.intervalHours)) + '"></div>' +
            '<div class="field"><label for="f-qs">免打扰开始</label><input id="f-qs" type="time" value="' + esc(p.quietStart || '') + '"></div>' +
            '<div class="field"><label for="f-qe">免打扰结束</label><input id="f-qe" type="time" value="' + esc(p.quietEnd || '') + '"></div>' +
          '</div>' +
          '<div class="check-row small"><div><div class="cr-t">本地通知</div><div class="cr-s">收到主动消息时弹出系统通知（需允许通知权限）</div></div>' +
            '<label class="switch"><input type="checkbox" id="f-notify"' + (p.notify ? ' checked' : '') + '><span class="slider"></span></label></div>' +
          '<div class="org-row"><button class="btn" id="pro-test-btn" onclick="App.testProactive()">立即测试</button><span class="org-status" id="pro-status"></span></div>' +
          (!isNew ? '<div class="pro-tip">当前状态：' + (c.enabled ? '正面朝上 · 已开启' : '背面朝上 · 已收起') + '。回牌桌翻牌即可开关。</div>' : '') +
        '</section>' +
        (isNew ? '' :
          '<button class="btn danger full" onclick="App.deleteChar()">删除这个角色</button>' +
          '<p class="hint" style="text-align:center;margin-top:10px">删除后，TA 的聊天记录与记忆也会一起清除，无法恢复。</p>') +
      '</div></div>';
  }

  /* ---------------- page: chats ---------------- */

  function pageChats() {
    const enabledList = state.characters
      .filter(c => c.enabled)
      .sort((a, b) => lastTs(b.id) - lastTs(a.id) || (b.lastActiveAt || 0) - (a.lastActiveAt || 0));
    let body;
    if (!state.characters.length) {
      body = '<div class="empty"><div class="empty-ico">' + ICON.cards + '</div><div class="empty-t">还没有角色</div><div class="empty-s">先去「角色」牌桌创建一张牌，再来找 TA 聊天。</div><button class="btn primary" onclick="App.go(\'table\')">去叶子册</button></div>';
    } else if (!enabledList.length) {
      body = '<div class="empty"><div class="empty-ico">' + ICON.cards + '</div><div class="empty-t">所有角色都已收起</div><div class="empty-s">在「角色」牌桌把牌翻回正面，就能继续聊天。</div><button class="btn primary" onclick="App.go(\'table\')">去翻牌</button></div>';
    } else {
      body = '<div class="chat-list">' + enabledList.map(c => {
        const msgs = state.messages[c.id] || [];
        const last = msgs[msgs.length - 1];
        let preview = '还没有聊过，点进去打个招呼吧';
        if (last) preview = (last.role === 'user' ? '我：' : '') + String(last.content || '').replace(/\s+/g, ' ').slice(0, 42);
        return '<div class="chat-item" data-id="' + c.id + '" onclick="App.openChat(\'' + c.id + '\')">' +
          avatarHtml(c, 48) +
          '<div class="ci-main">' +
            '<div class="ci-top"><span class="ci-name">' + esc(c.name || '未命名') + '</span><span class="ci-time">' + fmtListTime(lastTs(c.id) || c.lastActiveAt) + '</span></div>' +
            '<div class="ci-bottom"><span class="ci-preview">' + esc(preview) + '</span>' + (c.unread ? '<span class="ci-unread">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : '') + '</div>' +
          '</div></div>';
      }).join('') + '</div>';
    }
    return '<div class="page chats-page">' +
      '<header class="nav"><div class="nav-title left"><div class="nav-name serif">聊天</div><div class="nav-sub">' + (enabledList.length ? enabledList.length + ' 位故人' : '你的对话') + '</div></div></header>' +
      '<div class="scroll">' + body + '</div>' +
      '</div>';
  }

  /* ---------------- page: chat ---------------- */

  function statusText(c) {
    const bits = ['认识第 ' + daysKnown(c) + ' 天'];
    if (streamingCharId === c.id) bits.push('对方正在输入…');
    return bits.join(' · ');
  }
  function msgsHtml(c, msgs) {
    if (!msgs.length) {
      return '<div class="chat-empty">' +
        '<div class="ce-card"><img src="' + CARD_BACK + '" alt=""></div>' +
        '<div class="ce-t">和' + esc(c.name || 'TA') + '还没有说过话</div>' +
        '<div class="ce-s">从一句开场白开始，让 TA 先开口。</div>' +
        '<button class="btn primary" onclick="App.opening()">让 TA 先开口</button>' +
        '</div>';
    }
    let html = '', lastTime = 0;
    for (const m of msgs) {
      if (m.time && m.time - lastTime > 5 * 60000) {
        html += '<div class="time-divider">' + fmtFull(m.time) + '</div>';
        lastTime = m.time;
      }
      if (m.role === 'sys') {
        html += '<div class="sys-msg">' + esc(m.content) +
          (m.retry ? '<button class="sys-retry" onclick="App.retryReply(\'' + c.id + '\')">' + (m.retry === 'opening' ? '重新开口' : '重试回复') + '</button>' : '') + '</div>';
        continue;
      }
      const isMe = m.role === 'user';
      html += '<div class="row ' + (isMe ? 'me' : 'char') + '">' +
        (isMe ? avatarHtml({ name: state.me.name || '我', color: 'linear-gradient(135deg,#a9b6ff,#86d7ff)', portrait: '' }, 38) : avatarHtml(c, 38)) +
        '<div class="bubble">' + esc(m.content) + '</div></div>';
    }
    return html;
  }
  function pageChat(cid) {
    const c = getChar(cid);
    if (!c) { route = { name: 'chats' }; return pageChats(); }
    const msgs = state.messages[cid] || [];
    return '<div class="page chat-page" data-cid="' + c.id + '">' +
      '<header class="nav chat-nav">' +
        '<button class="nav-btn round" onclick="App.go(\'chats\')" aria-label="返回">' + ICON.back + '</button>' +
        '<div class="nav-title"><div class="nav-name serif">' + esc(c.name || '未命名') + '</div><div class="nav-sub" id="chat-status">' + esc(statusText(c)) + '</div></div>' +
        '<button class="nav-btn pill" onclick="App.openMemories(\'' + c.id + '\')">记忆</button>' +
      '</header>' +
      '<div class="msgs" id="msgs">' + msgsHtml(c, msgs) + '</div>' +
      '<div class="chat-inputbar">' +
        '<textarea id="chat-input" rows="1" placeholder="说点什么…" oninput="App.autoGrow(this)" onkeydown="App.chatKey(event)"></textarea>' +
        '<button class="send-btn" onclick="App.send()" aria-label="发送">' + ICON.send + '</button>' +
      '</div></div>';
  }
  function scrollBottom() {
    const el = document.getElementById('msgs');
    if (el) el.scrollTop = el.scrollHeight;
  }
  function refreshChat() {
    if (route.name !== 'chat') return;
    const el = document.getElementById('msgs');
    const c = getChar(route.cid);
    if (!el || !c) return;
    el.innerHTML = msgsHtml(c, state.messages[route.cid] || []);
    scrollBottom();
  }
  function updateChatStatus() {
    if (route.name !== 'chat') return;
    const c = getChar(route.cid);
    const el = document.getElementById('chat-status');
    if (c && el) el.textContent = statusText(c);
  }
  function appendStreamBubble(c) {
    const el = document.getElementById('msgs');
    if (!el) return null;
    const row = document.createElement('div');
    row.className = 'row char';
    row.innerHTML = avatarHtml(c, 38) + '<div class="bubble typing" id="stream-bubble"></div>';
    el.appendChild(row);
    scrollBottom();
    return row.querySelector('#stream-bubble');
  }

  async function streamReply(cid, messages, extra) {
    const c = getChar(cid);
    if (!c) return false;
    busyCharId = cid; streamingCharId = cid; streamingText = '';
    updateChatStatus();
    const bubble = appendStreamBubble(c);
    try {
      const full = await streamChat(messages, piece => {
        streamingText += piece;
        if (bubble) { bubble.classList.remove('typing'); bubble.textContent = streamingText; }
        scrollBottom();
      }, {
        onRetry: info => {
          streamingText = '';
          if (!bubble) return;
          bubble.classList.add('typing');
          bubble.textContent = (info.status === 429 ? '接口限流（429）' : '接口繁忙（' + info.status + '）') +
            '，' + Math.max(1, Math.ceil(info.waitMs / 1000)) + ' 秒后自动重试…';
        }
      });
      const text = full || streamingText || '……';
      (state.messages[cid] = state.messages[cid] || []).push(Object.assign({ role: 'assistant', content: text, time: Date.now() }, extra || {}));
      save();
      return true;
    } catch (e) {
      const partial = streamingText.trim();
      if (partial) {
        (state.messages[cid] = state.messages[cid] || []).push(Object.assign({ role: 'assistant', content: partial, time: Date.now() }, extra || {}));
        save();
        toast('回复中断，已保留已生成的内容');
        return true;
      }
      if (bubble && bubble.parentElement) bubble.parentElement.remove();
      (state.messages[cid] = state.messages[cid] || []).push({ role: 'sys', content: '回复失败：' + (e.message || e), time: Date.now(), retry: 'reply' });
      save();
      toast(e.status === 429 ? '接口限流，稍后可点「重试回复」' : '回复失败，可点「重试回复」');
      return false;
    } finally {
      busyCharId = null; streamingCharId = null; streamingText = '';
      if (route.name === 'chat' && route.cid === cid) {
        refreshChat();
        updateChatStatus();
      }
    }
  }

  async function retryReply(cid) {
    if (busyCharId) { toast('正在回复中，请稍候'); return; }
    const c = getChar(cid);
    if (!c) return;
    const msgs = state.messages[cid] = state.messages[cid] || [];
    while (msgs.length && msgs[msgs.length - 1].role === 'sys' && msgs[msgs.length - 1].retry) msgs.pop();
    save();
    if (route.name === 'chat' && route.cid === cid) refreshChat();
    if (!ensureApi('还没有配置 AI，配置好对话接口后才能继续聊天。')) return;
    if (!msgs.length) { await opening(); return; }
    if (msgs[msgs.length - 1].role !== 'user') return;
    const ok = await streamReply(cid, C.buildRequestMessages(c, state.me, state.memories[cid] || [], msgs));
    if (ok) afterReplyMemory(cid);
  }

  async function send() {
    if (route.name !== 'chat') return;
    const cid = route.cid;
    const c = getChar(cid);
    if (!c || busyCharId) return;
    const input = document.getElementById('chat-input');
    const text = input ? input.value.trim() : '';
    if (!text) return;
    if (!ensureApi('还没有配置 AI，配置好对话接口后才能发送消息。')) return;
    const msgs = state.messages[cid] = state.messages[cid] || [];
    msgs.push({ role: 'user', content: text, time: Date.now() });
    c.lastActiveAt = Date.now();
    c.unread = 0;
    save();
    if (input) { input.value = ''; autoGrow(input); }
    refreshChat();
    const ok = await streamReply(cid, C.buildRequestMessages(c, state.me, state.memories[cid] || [], msgs));
    if (ok) afterReplyMemory(cid);
  }

  async function opening() {
    if (route.name !== 'chat') return;
    const cid = route.cid;
    const c = getChar(cid);
    if (!c || busyCharId) return;
    if (!ensureApi('还没有配置 AI，配置好对话接口后才能和角色聊天。')) return;
    const msgs = state.messages[cid] = state.messages[cid] || [];
    if (msgs.length) { refreshChat(); return; }
    busyCharId = cid; streamingCharId = cid; streamingText = '';
    const el = document.getElementById('msgs');
    if (el) {
      el.innerHTML = '<div class="row char">' + avatarHtml(c, 38) + '<div class="bubble typing" id="stream-bubble"></div></div>';
      scrollBottom();
    }
    updateChatStatus();
    try {
      const full = await streamChat(C.buildOpeningMessages(c, state.me, state.memories[cid] || []), piece => {
        streamingText += piece;
        const b = document.getElementById('stream-bubble');
        if (b) { b.classList.remove('typing'); b.textContent = streamingText; }
        scrollBottom();
      }, {
        onRetry: info => {
          streamingText = '';
          const b = document.getElementById('stream-bubble');
          if (!b) return;
          b.classList.add('typing');
          b.textContent = (info.status === 429 ? '接口限流（429）' : '接口繁忙（' + info.status + '）') +
            '，' + Math.max(1, Math.ceil(info.waitMs / 1000)) + ' 秒后自动重试…';
        }
      });
      const text = full || streamingText || '……';
      msgs.push({ role: 'assistant', content: text, time: Date.now() });
      c.lastActiveAt = Date.now();
      save();
    } catch (e) {
      msgs.push({ role: 'sys', content: '开场失败：' + (e.message || e), time: Date.now(), retry: 'opening' });
      save();
      toast(e.status === 429 ? '接口限流，稍后可点「重新开口」' : '开场失败，可点「重新开口」');
    } finally {
      busyCharId = null; streamingCharId = null; streamingText = '';
      if (route.name === 'chat' && route.cid === cid) {
        refreshChat();
        updateChatStatus();
      }
    }
  }

  /* ---------------- memory extraction & consolidation ---------------- */
  // 零散记忆攒够 MEM_BATCH 条新消息才批量提取一次（离开聊天 / 打开记忆页 / 静置后补提取）；
  // 零散记忆攒够 MEM_CONSOLIDATE_AT 条后自动整理成「完整记忆」：留下重要的、合并相近的、扔掉琐碎的。
  // 记忆不设上限，靠整理合并控制体积，聊得再久也不会丢。

  const MEM_BATCH = 4;
  const MEM_MAX_TURNS = 12;
  const MEM_CONSOLIDATE_AT = 20;
  const MEM_IDLE_MS = 30000;
  const MEM_RETRY_MS = 60000;
  let memRunning = false;

  function memEligible(msgs) {
    return (msgs || []).filter(m => m && (m.role === 'user' || m.role === 'assistant') && m.content);
  }
  function pendingMemTurns(cid) {
    const c = getChar(cid);
    if (!c) return [];
    const list = memEligible(state.messages[cid]);
    const done = Math.min(typeof c.memDone === 'number' ? c.memDone : 0, list.length);
    return list.slice(done);
  }
  function normMemText(s) {
    return String(s || '').replace(/[\s，。,.、；;：:!！?？"'“”‘’（）()]/g, '').toLowerCase();
  }
  function canExtractMemories(cid) {
    const pending = pendingMemTurns(cid);
    return pending.length >= 2 && pending[pending.length - 1].role === 'assistant';
  }
  function needsConsolidate(cid) {
    return (state.memories[cid] || []).filter(m => m && m.auto && !m.summary).length >= MEM_CONSOLIDATE_AT;
  }
  function hasMemoryWork(cid) {
    return canExtractMemories(cid) || needsConsolidate(cid);
  }
  async function consolidateMemories(cid) {
    const mems = state.memories[cid] || [];
    const summaries = mems.filter(m => m && m.summary);
    const raw = mems.filter(m => m && m.auto && !m.summary);
    const manual = mems.filter(m => m && !m.auto);
    const out = await completeChat(C.buildConsolidateMessages(summaries, raw), { retry: 0 });
    const merged = [];
    for (const text of C.parseMemoryLines(out)) {
      const norm = normMemText(text);
      if (!norm || merged.some(m => normMemText(m.text) === norm)) continue;
      merged.push({ text, time: Date.now(), auto: true, summary: true });
    }
    if (!merged.length) throw new Error('记忆整理结果为空');
    state.memories[cid] = manual.concat(merged);
    const c = getChar(cid);
    if (c) c.memConsolidateNextAt = 0;
    save();
    if (route.name === 'memories' && route.cid === cid) {
      render();
      toast('已把零散的记忆整理成 ' + merged.length + ' 条完整记忆');
    }
  }
  async function runMemoryJob(cid) {
    if (memRunning) return;
    const c = getChar(cid);
    if (!c || !apiReady() || streamingCharId === cid) return;
    const now = Date.now();
    const doExtract = now >= (c.memNextAt || 0) && canExtractMemories(cid);
    const doConsolidate = now >= (c.memConsolidateNextAt || 0) && needsConsolidate(cid);
    if (!doExtract && !doConsolidate) return;
    memRunning = true;
    try {
      if (doExtract) {
        try {
          const all = memEligible(state.messages[cid]);
          const done = Math.min(typeof c.memDone === 'number' ? c.memDone : 0, all.length);
          const turns = all.slice(done).slice(-MEM_MAX_TURNS);
          const mems = state.memories[cid] = state.memories[cid] || [];
          const raw = await completeChat(C.buildMemoryMessages(c, mems, turns), { retry: 0 });
          const items = C.parseMemoryLines(raw);
          let added = 0;
          for (const text of items) {
            const norm = normMemText(text);
            if (mems.some(m => m.text === text || normMemText(m.text) === norm)) continue;
            mems.push({ text, time: Date.now(), auto: true });
            added++;
            if (added >= 3) break;
          }
          c.memDone = all.length;
          c.memNextAt = 0;
          save();
          if (added && route.name === 'memories' && route.cid === cid) render();
        } catch (e) {
          c.memNextAt = Date.now() + MEM_RETRY_MS;
        }
      }
      if (needsConsolidate(cid) && Date.now() >= (c.memConsolidateNextAt || 0)) {
        try {
          await consolidateMemories(cid);
        } catch (e) {
          c.memConsolidateNextAt = Date.now() + MEM_RETRY_MS;
        }
        save();
      }
    } finally {
      memRunning = false;
    }
  }
  function flushMemory(cid) {
    if (hasMemoryWork(cid)) runMemoryJob(cid);
  }
  function afterReplyMemory(cid) {
    if (pendingMemTurns(cid).length >= MEM_BATCH) runMemoryJob(cid);
  }
  function flushIdleMemories() {
    const now = Date.now();
    for (const c of state.characters) {
      if (!hasMemoryWork(c.id)) continue;
      if (now - lastTs(c.id) < MEM_IDLE_MS) continue;
      runMemoryJob(c.id);
      break;
    }
  }
  function flushAllMemories() {
    for (const c of state.characters) flushMemory(c.id);
  }

  /* ---------------- page: memories ---------------- */

  function pageMemories(cid) {
    const c = getChar(cid);
    if (!c) { route = { name: 'chats' }; return pageChats(); }
    const mems = state.memories[cid] || [];
    return '<div class="page mem-page">' +
      '<header class="nav">' +
        '<button class="nav-btn round" onclick="App.backToChat(\'' + cid + '\')" aria-label="返回">' + ICON.back + '</button>' +
        '<div class="nav-title"><div class="nav-name serif">' + esc(c.name || 'TA') + ' 的记忆</div><div class="nav-sub">共 ' + mems.length + ' 条</div></div>' +
        '<span class="nav-spacer"></span>' +
      '</header>' +
      '<div class="scroll pad">' +
        '<div class="mem-add"><input id="mem-input" placeholder="手动添加一条记忆，比如：对方怕黑" onkeydown="if(event.key===\'Enter\')App.addMemory()"><button class="btn primary" onclick="App.addMemory()">添加</button></div>' +
        (mems.length
          ? '<div class="mem-list">' + mems.map((m, i) =>
              '<div class="mem-item"><div class="mem-text">' + esc(m.text) + '</div>' +
              '<div class="mem-meta"><span>' + C.fmtDate(m.time) + (m.summary ? '<i class="mem-tag">完整记忆</i>' : '') + '</span><button onclick="App.delMemory(' + i + ')">删除</button></div></div>'
            ).join('') + '</div>'
          : '<div class="empty small"><div class="empty-t">还没有记忆</div><div class="empty-s">聊天时 TA 会自动记住关于你的事，你也可以手动添加。</div></div>') +
      '</div></div>';
  }

  /* ---------------- page: me ---------------- */

  function memberCardHtml() {
    return '<section class="member-card" id="member-card" role="button" onclick="App.openMember()">' +
      '<div class="mc-seal serif">高</div>' +
      '<div class="mc-main">' +
        '<div class="mc-title serif">高级版 · 为爱发电</div>' +
        '<div class="mc-sub">解锁「真人蒸馏」<span class="mc-soon">开发中</span></div>' +
      '</div>' +
      '<span class="mc-btn">查看</span>' +
      '</section>';
  }
  function pageMe() {
    const me = state.me || {};
    const initial = esc(String(me.name || '我').trim()[0] || '我');
    return '<div class="page me-page">' +
      '<header class="nav">' +
        '<div class="nav-title left"><div class="nav-name serif">我的</div><div class="nav-sub">让 TA 认识你</div></div>' +
        '<button class="nav-btn round" id="btn-open-settings" onclick="App.openSettings()" aria-label="设置">' + ICON.gear + '</button>' +
      '</header>' +
      '<div class="scroll pad">' +
        memberCardHtml() +
        '<section class="panel me-card">' +
          '<div class="me-head"><div class="me-avatar">' + initial + '</div><div><div class="me-title">我的设定</div><div class="me-sub">填好之后，所有角色一开始就知道你是谁；不填，就让 TA 一点一点认识你。</div></div></div>' +
          '<div class="field"><label for="me-name">你的名字 / 称呼</label><input id="me-name" placeholder="比如：阿澈" value="' + esc(me.name || '') + '"></div>' +
          '<div class="field"><label for="me-identity">身份</label><input id="me-identity" placeholder="比如：大学生 / 设计师" value="' + esc(me.identity || '') + '"></div>' +
          '<div class="field"><label for="me-desc">关于你（性格、喜好、近况…）</label><textarea id="me-desc" rows="3" placeholder="比如：喜欢喝无糖乌龙茶，有点社恐">' + esc(me.desc || '') + '</textarea></div>' +
          '<button class="btn primary full" onclick="App.saveMe()">保存我的设定</button>' +
        '</section>' +
        '<section class="brand-card">' +
          '<div class="bc-mark serif">既见</div>' +
          '<div class="bc-slogan">与君初相识，犹如故人归</div>' +
          '<div class="bc-poem">既见君子，云胡不喜。——《诗经·郑风·风雨》</div>' +
          '<div class="bc-note">角色牌桌称「叶子册」，取自唐宋纸牌古称「叶子戏」。<br>角色、聊天与记忆只保存在本机；API 由你自己配置。</div>' +
          '<div class="bc-foot" id="update-box">' + updateBoxInner() + '</div>' +
        '</section>' +
      '</div></div>';
  }

  /* ---------------- native shell (Capacitor) ---------------- */

  function isNative() {
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  }
  function nativePlugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || null;
  }
  function pluginCall(name, method, opts) {
    const P = nativePlugins();
    if (!P || !P[name] || typeof P[name][method] !== 'function') return;
    try {
      const r = P[name][method](opts);
      if (r && typeof r.catch === 'function') r.catch(function () {});
    } catch (e) {}
  }
  function handleNativeBack() {
    if (updateOpen) { closeUpdate(); return true; }
    if (memberOpen) { closeMember(); return true; }
    if (settingsOpen) { closeSettings(); return true; }
    if (pickedId) { closePick(); return true; }
    if (route.name === 'chat') { go('chats'); return true; }
    if (route.name === 'memories') { backToChat(route.cid); return true; }
    if (route.name === 'editor') { go('table'); return true; }
    return false;
  }
  function bindNativeShell() {
    if (!isNative()) return;
    document.documentElement.classList.add('is-native');
    const P = nativePlugins();
    if (!P) return;
    pluginCall('StatusBar', 'setOverlaysWebView', { overlay: false });
    pluginCall('StatusBar', 'setBackgroundColor', { color: '#070a17' });
    pluginCall('StatusBar', 'setStyle', { style: 'DARK' });
    pluginCall('SystemBars', 'setNavigationBar', { color: '#070a17', light: false });
    if (P.App && typeof P.App.addListener === 'function') {
      try {
        P.App.addListener('backButton', function () {
          if (handleNativeBack()) return;
          pluginCall('App', 'minimizeApp');
        });
      } catch (e) {}
    }
    if (P.LocalNotifications && typeof P.LocalNotifications.addListener === 'function') {
      try {
        P.LocalNotifications.addListener('localNotificationActionPerformed', function (ev) {
          const cid = ev && ev.notification && ev.notification.extra && ev.notification.extra.cid;
          if (!cid || !getChar(cid)) return;
          finishSplash();
          openChat(cid, true);
        });
      } catch (e) {}
    }
  }

  /* ---------------- proactive ---------------- */

  let nativeNotifyId = 1000;
  function requestNotify() {
    if (isNative()) { pluginCall('LocalNotifications', 'requestPermissions'); return; }
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const p = Notification.requestPermission();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) {}
  }
  function notify(c, text) {
    try {
      if (!c.proactive || c.proactive.notify === false) return;
      if (isNative()) {
        const P = nativePlugins();
        if (!P || !P.LocalNotifications || typeof P.LocalNotifications.schedule !== 'function') return;
        nativeNotifyId = nativeNotifyId >= 2000000000 ? 1000 : nativeNotifyId + 1;
        const r = P.LocalNotifications.schedule({
          notifications: [{
            id: nativeNotifyId,
            title: c.name || '既见',
            body: text,
            extra: { cid: c.id }
          }]
        });
        if (r && typeof r.catch === 'function') r.catch(function () {});
        return;
      }
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const n = new Notification(c.name || '既见', { body: text, icon: 'assets/icons/icon-192.png', tag: 'jijian-' + c.id });
      n.onclick = () => { try { window.focus(); openChat(c.id, true); n.close(); } catch (e) {} };
    } catch (e) {}
  }
  async function runProactive(c, opts) {
    opts = opts || {};
    if (!apiReady()) throw new Error('还没有配置 AI');
    const cid = c.id;
    const msgs = state.messages[cid] = state.messages[cid] || [];
    const now = new Date();
    const situation = '现在是 ' + C.fmtDate(now.getTime()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + '，距离你们上次聊天已经过去了一段时间';
    const reply = await completeChat(C.buildProactiveMessages(c, state.me, state.memories[cid] || [], msgs, situation), { retry: 0 });
    const text = String(reply || '').trim();
    if (!text) throw new Error('没有生成内容');
    msgs.push({ role: 'assistant', content: text, time: Date.now(), proactive: true });
    c.lastActiveAt = Date.now();
    c.lastProactiveAt = Date.now();
    if (opts.unread !== false) c.unread = (c.unread || 0) + 1;
    save();
    if (opts.notify !== false) notify(c, text);
    return true;
  }
  async function checkProactive() {
    if (proactiveBusy || !apiReady()) return;
    const now = new Date();
    for (const c of state.characters) {
      if (!c.enabled || !c.proactive || !c.proactive.enabled) continue;
      if (C.isQuiet(c.proactive.quietStart, c.proactive.quietEnd, now)) continue;
      if ((c.unread || 0) >= 3) continue;
      const intervalMs = parseHours(c.proactive.intervalHours) * 3600000;
      const base = c.lastProactiveAt || lastTs(c.id) || c.createdAt || 0;
      if (Date.now() - base < intervalMs) continue;
      proactiveBusy = true;
      let sent = false;
      try { sent = await runProactive(c); } catch (e) { /* 静默失败，下次再试 */ }
      finally { proactiveBusy = false; }
      if (!sent) continue;
      if (route.name === 'chat' && route.cid === c.id) { refreshChat(); updateChatStatus(); }
      else if (route.name === 'chats' || route.name === 'table') render();
    }
  }

  /* ---------------- actions: navigation ---------------- */

  function render() {
    const app = document.getElementById('app');
    if (!app) return;
    let html = '';
    switch (route.name) {
      case 'chat': html = pageChat(route.cid); break;
      case 'chats': html = pageChats(); break;
      case 'editor': html = pageEditor(); break;
      case 'memories': html = pageMemories(route.cid); break;
      case 'me': html = pageMe(); break;
      case 'table':
      default: html = pageTable(); break;
    }
    app.innerHTML = html;
    renderTabbar();
    renderOverlays();
    if (route.name === 'chat') scrollBottom();
  }

  function go(name) {
    if (route.name === 'chat' && route.cid) flushMemory(route.cid);
    pickedId = null;
    editingId = null;
    route = { name: ['chats', 'table', 'me'].includes(name) ? name : 'table' };
    render();
  }
  function openChat(cid, force) {
    const c = getChar(cid);
    if (!c) return;
    if (!c.enabled && !force) { toast('这张牌还收着，先在牌桌把它翻回正面'); return; }
    if (route.name === 'chat' && route.cid && route.cid !== cid) flushMemory(route.cid);
    c.unread = 0;
    save();
    route = { name: 'chat', cid };
    pickedId = null;
    render();
  }
  function openMemories(cid) {
    if (!getChar(cid)) return;
    route = { name: 'memories', cid };
    render();
    flushMemory(cid);
  }
  function backToChat(cid) {
    route = { name: 'chat', cid };
    render();
  }

  /* ---------------- actions: cards ---------------- */

  function pickCard(id) {
    const c = getChar(id);
    if (!c) return;
    pickedId = id;
    pickAngle = c.enabled ? 0 : 180;
    pickDrag = null;
    renderOverlays();
  }
  function closePick() {
    pickedId = null;
    pickDrag = null;
    renderOverlays();
  }
  const PICK_ANG_PER_PX = 0.9;
  const PICK_COMMIT_DEG = 72;
  function pickNearestTarget(enabled, angle) {
    const canon = enabled ? 0 : 180;
    return canon + Math.round((angle - canon) / 360) * 360;
  }
  function applyPickTexts(enabled) {
    const txt = pickHintTexts(enabled);
    const st = document.getElementById('pick-state');
    if (st) st.textContent = txt.state;
    const hint = document.getElementById('pick-hint');
    if (hint) hint.textContent = txt.hint;
    const note = document.getElementById('pick-note');
    if (note) note.textContent = txt.note;
  }
  function pickDown(e) {
    const c = getChar(pickedId);
    const card = document.getElementById('pick-card');
    const inner = card && card.querySelector('.pick-inner');
    if (!c || !card || !inner) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pickDrag = { pid: e.pointerId, card, inner, c, startX: e.clientX, startY: e.clientY, startAngle: pickAngle, angle: pickAngle, moved: false };
    try { card.setPointerCapture(e.pointerId); } catch (_) {}
    card.classList.add('dragging');
  }
  function pickMove(e) {
    const d = pickDrag;
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6 && Math.abs(e.clientY - d.startY) < 6) return;
      d.moved = true;
    }
    if (e.cancelable) e.preventDefault();
    d.angle = d.startAngle + dx * PICK_ANG_PER_PX;
    d.inner.style.transform = 'rotateY(' + d.angle + 'deg)';
  }
  function pickEnd(e) {
    const d = pickDrag;
    if (!d || e.pointerId !== d.pid) return;
    pickDrag = null;
    const card = d.card, inner = d.inner, c = d.c;
    card.classList.remove('dragging');
    try { card.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!d.moved) { pickNudge(inner, pickAngle); return; }
    if (Math.abs(d.angle - d.startAngle) >= PICK_COMMIT_DEG) {
      c.enabled = !c.enabled;
      if (c.enabled) {
        c.lastActiveAt = c.lastActiveAt || Date.now();
        requestNotify();
      }
      save();
      card.classList.toggle('off', !c.enabled);
      const tableEl = document.querySelector('.tcard[data-id="' + c.id + '"]');
      if (tableEl) tableEl.classList.toggle('off', !c.enabled);
      applyPickTexts(c.enabled);
    }
    pickAngle = pickNearestTarget(c.enabled, d.angle);
    inner.style.transform = 'rotateY(' + pickAngle + 'deg)';
  }
  function pickCancel(e) {
    const d = pickDrag;
    if (!d || e.pointerId !== d.pid) return;
    pickDrag = null;
    d.card.classList.remove('dragging');
    try { d.card.releasePointerCapture(e.pointerId); } catch (_) {}
    pickAngle = pickNearestTarget(d.c.enabled, d.angle);
    d.inner.style.transform = 'rotateY(' + pickAngle + 'deg)';
  }
  function pickNudge(inner, base) {
    if (!inner.animate) return;
    inner.animate([
      { transform: 'rotateY(' + base + 'deg)' },
      { transform: 'rotateY(' + (base - 16) + 'deg)', offset: 0.35 },
      { transform: 'rotateY(' + (base + 7) + 'deg)', offset: 0.72 },
      { transform: 'rotateY(' + base + 'deg)' }
    ], { duration: 440, easing: 'ease-out' });
  }

  /* ---------------- actions: editor ---------------- */

  function openEditor(id) {
    pickedId = null;
    editingId = id || null;
    if (id) {
      const c = getChar(id);
      if (!c) return;
      edPortrait = c.portrait || '';
      edStyle = typeof c.style === 'number' ? c.style : 0;
    } else {
      edPortrait = '';
      edStyle = state.characters.length % DEFAULT_CARDS.length;
    }
    organizing = false; generatingArt = false;
    route = { name: 'editor' };
    render();
  }
  function readForm() {
    const name = val('f-name');
    const card = {
      identity: val('f-identity'), personality: val('f-personality'), speechStyle: val('f-speech'),
      catchphrase: val('f-catch'), background: val('f-bg'), examples: val('f-examples'),
      taboos: val('f-taboos'), extra: val('f-extra')
    };
    const proactive = {
      enabled: !!(document.getElementById('f-proactive') || {}).checked,
      intervalHours: parseHours(val('f-interval')),
      quietStart: val('f-qs'), quietEnd: val('f-qe'),
      notify: !!(document.getElementById('f-notify') || {}).checked
    };
    return { name, card, proactive };
  }
  function previewCard() {
    if (route.name !== 'editor') return;
    const box = document.getElementById('card-preview');
    if (!box) return;
    const name = val('f-name') || '未命名';
    const identity = val('f-identity') || '写下一句身份，牌面就活过来了';
    const tags = C.parseTags(val('f-personality'), 3);
    const cp = val('f-catch');
    const ex = val('f-examples').split(/\r?\n/)[0] || '';
    const catchText = cp || ex.replace(/^[「『"“]+|[」』"”]+$/g, '').trim();
    const c = editingId ? getChar(editingId) : null;
    box.innerHTML = cardFrontHtml({ name, identity, tags, catch: catchText, portrait: edPortrait, style: edStyle, no: c ? charNo(c) : '--' }, { big: true });
  }
  function setArtStatus(text) {
    const el = document.getElementById('art-status');
    if (el) el.textContent = text;
  }
  function updateArtUI() {
    previewCard();
  }
  function pickPortrait() {
    const input = document.getElementById('f-portrait-file');
    if (input) input.click();
  }
  async function onPortraitFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    setArtStatus('正在处理立绘…');
    try {
      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImage(dataUrl);
      edPortrait = drawCardImage(img, 420, 588);
      updateArtUI();
      setArtStatus('已使用上传的立绘');
      toast('立绘已更新');
    } catch (e) {
      setArtStatus('图片读取失败：' + (e.message || e));
    }
    input.value = '';
  }
  function cycleDefaultArt() {
    edPortrait = '';
    edStyle = (edStyle + 1) % DEFAULT_CARDS.length;
    updateArtUI();
    setArtStatus('已切换到默认牌 ' + (edStyle + 1) + ' / ' + DEFAULT_CARDS.length);
  }
  async function aiPortrait() {
    if (generatingArt) return;
    if (!ensureImageAPI()) return;
    const name = val('f-name') || '角色';
    const card = { identity: val('f-identity'), personality: val('f-personality'), background: val('f-bg'), extra: val('f-extra') };
    generatingArt = true;
    const btn = document.getElementById('btn-ai-art');
    if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
    setArtStatus('AI 正在绘制立绘，请稍候…');
    try {
      const src = await generateImage(C.buildPortraitPrompt({ name, card }));
      if (String(src).startsWith('data:')) {
        const img = await loadImage(src);
        edPortrait = drawCardImage(img, 420, 588);
      } else {
        edPortrait = src;
      }
      updateArtUI();
      setArtStatus('已使用 AI 生成的立绘');
      toast('立绘生成完成');
    } catch (e) {
      setArtStatus('生成失败：' + (e.message || e));
    } finally {
      generatingArt = false;
      const b = document.getElementById('btn-ai-art');
      if (b) { b.disabled = false; b.textContent = 'AI 生成'; }
    }
  }
  function saveEditor() {
    const f = readForm();
    if (!f.name) {
      toast('先给角色起个名字');
      const n = document.getElementById('f-name');
      if (n) n.focus();
      return;
    }
    if (!editingId) {
      const idx = state.characters.length;
      state.characters.push({
        id: uid(), name: f.name, card: f.card, portrait: edPortrait || '', style: edStyle,
        color: COLORS[idx % COLORS.length], enabled: true, proactive: f.proactive,
        createdAt: Date.now(), lastActiveAt: 0, unread: 0, memDone: 0
      });
      toast('已存入叶子册');
    } else {
      const c = getChar(editingId);
      if (!c) return;
      c.name = f.name; c.card = f.card; c.proactive = f.proactive;
      c.portrait = edPortrait || ''; c.style = edStyle;
      toast('已保存');
    }
    save();
    editingId = null;
    route = { name: 'table' };
    render();
  }
  function deleteChar() {
    const id = editingId;
    if (!id) return;
    const c = getChar(id);
    if (!c) return;
    if (!window.confirm('确定删除「' + (c.name || '这个角色') + '」吗？相关的聊天记录和记忆也会一起清除，无法恢复。')) return;
    state.characters = state.characters.filter(x => x.id !== id);
    delete state.messages[id];
    delete state.memories[id];
    save();
    editingId = null;
    route = { name: 'table' };
    toast('已删除');
    render();
  }
  async function organize() {
    if (organizing) return;
    const ta = document.getElementById('org-text');
    const text = ta ? ta.value.trim() : '';
    if (!text) { toast('先把角色蒸馏文本粘贴进来'); return; }
    if (!ensureApi('还没有配置 AI，配置好对话接口后才能把蒸馏文本整理成角色卡。')) return;
    organizing = true;
    const btn = document.getElementById('org-btn');
    const st = document.getElementById('org-status');
    if (btn) btn.disabled = true;
    if (st) st.textContent = '正在整理…';
    try {
      const raw = await completeChat(C.buildOrganizeMessages(text));
      const card = C.parseCardJson(raw);
      if (!card) {
        const extra = document.getElementById('f-extra');
        if (extra && !extra.value.trim()) extra.value = text;
        if (st) st.textContent = '没有整理出结构化设定，已把原文放进「补充设定」';
        previewCard();
        return;
      }
      const setV = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
      setV('f-name', card.name); setV('f-identity', card.identity); setV('f-personality', card.personality);
      setV('f-speech', card.speechStyle); setV('f-catch', card.catchphrase); setV('f-bg', card.background);
      setV('f-examples', card.examples); setV('f-taboos', card.taboos); setV('f-extra', card.extra);
      previewCard();
      if (st) st.textContent = '已整理完成，可以继续修改后保存';
      toast('整理完成');
    } catch (e) {
      if (st) st.textContent = '整理失败：' + (e.message || e);
    } finally {
      organizing = false;
      const b = document.getElementById('org-btn');
      if (b) b.disabled = false;
    }
  }
  async function testProactive() {
    if (proactiveBusy) return;
    const cid = editingId;
    const c = getChar(cid);
    if (!c) return;
    c.proactive = readForm().proactive;
    save();
    if (!ensureApi('还没有配置 AI，配置好对话接口后才能测试主动消息。')) return;
    const st = document.getElementById('pro-status');
    if (st) st.textContent = '正在生成…';
    proactiveBusy = true;
    try {
      await runProactive(c, { unread: true, notify: false });
      proactiveBusy = false;
      if (route.name === 'editor' && editingId === cid) {
        editingId = null;
        toast('收到一条主动消息');
        openChat(cid, true);
      }
    } catch (e) {
      proactiveBusy = false;
      if (st) st.textContent = '测试失败：' + (e.message || e);
    }
  }

  /* ---------------- actions: chat / memories ---------------- */

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 116) + 'px';
  }
  function chatKey(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  }
  function addMemory() {
    if (route.name !== 'memories') return;
    const cid = route.cid;
    const input = document.getElementById('mem-input');
    const text = input ? input.value.trim() : '';
    if (!text) return;
    const mems = state.memories[cid] = state.memories[cid] || [];
    mems.push({ text, time: Date.now() });
    save();
    render();
    const el = document.getElementById('mem-input');
    if (el) el.focus();
  }
  function delMemory(i) {
    if (route.name !== 'memories') return;
    const cid = route.cid;
    const mems = state.memories[cid] || [];
    if (i < 0 || i >= mems.length) return;
    mems.splice(i, 1);
    save();
    render();
  }
  function saveMe() {
    state.me = { name: val('me-name'), identity: val('me-identity'), desc: val('me-desc') };
    save();
    toast(state.me.name || state.me.identity || state.me.desc ? '已保存，角色们会记住你' : '已清空我的设定');
    render();
  }

  /* ---------------- actions: settings ---------------- */

  function openSettings(notice) {
    settingsOpen = true;
    settingsNotice = typeof notice === 'string' ? notice : '';
    renderOverlays();
  }
  function closeSettings() {
    settingsOpen = false;
    settingsNotice = '';
    renderOverlays();
  }
  function saveApi(closeAfter) {
    const temp = parseFloat(val('api-temp'));
    state.api = {
      baseUrl: val('api-base'),
      key: val('api-key'),
      model: val('api-model'),
      temperature: isFinite(temp) ? Math.min(2, Math.max(0, temp)) : 0.8,
      imageModel: val('api-image-model'),
      imageBaseUrl: val('api-image-base'),
      imageKey: val('api-image-key')
    };
    save();
    toast('已保存');
    if (closeAfter) { settingsOpen = false; settingsNotice = ''; renderOverlays(); }
  }
  async function testApi() {
    const base = val('api-base'), key = val('api-key'), model = val('api-model');
    const out = document.getElementById('api-test');
    const btn = document.getElementById('btn-test-api');
    if (!base || !key || !model) {
      if (out) { out.textContent = '请先填写接口地址、API Key 和对话模型'; out.className = 'api-test err'; }
      return;
    }
    if (out) { out.textContent = '正在测试连接…'; out.className = 'api-test'; }
    if (btn) btn.disabled = true;
    try {
      await testApiConfig(base, key, model);
      if (out) { out.textContent = '连接成功，模型回复正常'; out.className = 'api-test ok'; }
    } catch (e) {
      if (out) { out.textContent = '连接失败：' + (e.message || e); out.className = 'api-test err'; }
    } finally {
      const b = document.getElementById('btn-test-api');
      if (b) b.disabled = false;
    }
  }

  async function fetchModels() {
    const base = val('api-base'), key = val('api-key');
    const hint = document.getElementById('model-hint');
    const listEl = document.getElementById('model-list');
    const btn = document.getElementById('btn-fetch-models');
    const setHint = (text, cls) => { if (hint) { hint.textContent = text; hint.className = 'api-test' + (cls ? ' ' + cls : ''); } };
    if (!base || !key) { setHint('请先填写接口地址和 API Key', 'err'); return; }
    if (listEl) listEl.innerHTML = '';
    setHint('正在获取模型列表…');
    if (btn) btn.disabled = true;
    try {
      const ids = await fetchModelIds(base, key);
      if (!ids.length) { setHint('接口没有返回可用模型，可以手动填写模型名', 'err'); return; }
      const cur = val('api-model');
      setHint('共 ' + ids.length + ' 个模型，点一个填入', 'ok');
      if (listEl) {
        listEl.innerHTML = ids.map(id => '<button type="button" class="model-item' + (id === cur ? ' active' : '') + '" data-id="' + esc(id) + '" onclick="App.pickModel(this.dataset.id)">' + esc(id) + '</button>').join('');
      }
    } catch (e) {
      setHint('获取失败：' + (e.message || e), 'err');
    } finally {
      const b = document.getElementById('btn-fetch-models');
      if (b) b.disabled = false;
    }
  }
  function pickModel(id) {
    const inp = document.getElementById('api-model');
    if (inp) inp.value = id;
    const listEl = document.getElementById('model-list');
    if (listEl) {
      listEl.querySelectorAll('.model-item').forEach(b => b.classList.toggle('active', b.dataset.id === id));
    }
    const hint = document.getElementById('model-hint');
    if (hint) { hint.textContent = '已选择：' + id; hint.className = 'api-test ok'; }
  }

  /* ---------------- update (GitHub Releases) ---------------- */

  let updateInfo = null;
  let updateOpen = false;
  let updateChecking = false;
  let updateMsg = '';

  function parseVersion(v) {
    const m = String(v || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  }
  function compareVersions(a, b) {
    const pa = parseVersion(a), pb = parseVersion(b);
    if (!pa || !pb) return 0;
    for (let i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] - pb[i]; }
    return 0;
  }
  function latestReleaseUrl() {
    if (window.__JIJIAN_UPDATE_API__) return String(window.__JIJIAN_UPDATE_API__);
    return 'https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest';
  }
  async function fetchLatestRelease() {
    const res = await withTimeout(fetch(latestReleaseUrl(), {
      headers: { 'Accept': 'application/vnd.github+json' },
      cache: 'no-store'
    }), 15000, '检查更新超时，请检查网络');
    if (res.status === 404) throw new Error('还没有发布过可更新的版本');
    if (!res.ok) {
      const m = await readErr(res);
      throw new Error('更新接口返回 ' + res.status + (m ? '：' + m : ''));
    }
    const data = await withTimeout(res.json(), 15000, '读取更新信息超时');
    const tag = String(data.tag_name || data.name || '').trim();
    const version = tag.replace(/^v/i, '');
    if (!parseVersion(version)) throw new Error('更新信息里的版本号格式不对');
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apk = assets.find(a => a && /\.apk$/i.test(String(a.name || ''))) || null;
    return {
      version: version,
      notes: String(data.body || '').trim(),
      apkUrl: apk ? String(apk.browser_download_url || '') : '',
      apkName: apk ? String(apk.name || '') : '',
      apkSize: apk ? Number(apk.size) || 0 : 0,
      pageUrl: String(data.html_url || '') || ('https://github.com/' + UPDATE_REPO + '/releases'),
      publishedAt: String(data.published_at || '')
    };
  }
  function updateBoxInner() {
    const msg = updateInfo ? '' : updateMsg;
    const btn = updateInfo
      ? '<button type="button" class="bc-upd new" id="btn-check-update" data-ver="' + esc(updateInfo.version) + '" onclick="App.openUpdate()"><span class="bc-upd-dot"></span>发现新版本 v' + esc(updateInfo.version) + '</button>'
      : '<button type="button" class="bc-upd" id="btn-check-update" onclick="App.checkUpdate({ manual: true })"' + (updateChecking ? ' disabled' : '') + '>' + (updateChecking ? '检查中…' : '检查更新') + '</button>';
    return '<span class="bc-ver">v' + esc(APP_VERSION) + '</span>' +
      (msg ? '<span class="bc-upd-msg" id="update-msg">' + esc(msg) + '</span>' : '') + btn;
  }
  function syncUpdateBox() {
    const box = document.getElementById('update-box');
    if (box) box.innerHTML = updateBoxInner();
  }
  async function checkUpdate(opts) {
    const manual = !!(opts && opts.manual);
    if (updateChecking) return;
    updateChecking = true;
    updateMsg = '';
    syncUpdateBox();
    let found = false;
    try {
      const rel = await fetchLatestRelease();
      if (compareVersions(rel.version, APP_VERSION) > 0) { updateInfo = rel; found = true; }
      else { updateInfo = null; if (manual) updateMsg = '已是最新版本'; }
    } catch (e) {
      updateMsg = manual ? '检查失败：' + (e.message || e) : '';
    } finally {
      updateChecking = false;
      syncUpdateBox();
    }
    if (found) {
      if (manual && route.name === 'me') openUpdate();
      else if (!manual) toast('发现新版本 v' + updateInfo.version + '，可在「我的」页更新');
    }
  }
  function openUpdate() {
    if (!updateInfo) return;
    updateOpen = true;
    renderOverlays();
  }
  function closeUpdate() {
    updateOpen = false;
    renderOverlays();
  }
  function openExternal(url) {
    if (!url) return false;
    if (isNative()) {
      try { window.open(url, '_system'); return true; } catch (e) {}
    }
    let w = null;
    try { w = window.open(url, '_blank'); } catch (e) {}
    if (w) return true;
    try { window.location.href = url; return true; } catch (e) { return false; }
  }
  function downloadUpdate() {
    if (!updateInfo) return;
    const url = updateInfo.apkUrl || updateInfo.pageUrl;
    if (!url) { toast('没有找到安装包下载地址'); return; }
    const ok = openExternal(url);
    toast(ok ? '已跳转下载，完成后点安装包覆盖安装即可' : '无法打开下载链接，请手动访问发布页');
  }
  function updateMetaText(info) {
    const parts = [];
    if (info.apkSize > 0) parts.push((info.apkSize / 1048576).toFixed(1) + ' MB');
    const d = info.publishedAt ? new Date(info.publishedAt) : null;
    if (d && !isNaN(d.getTime())) parts.push(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
    return parts.join(' · ');
  }
  function updateHtml(info) {
    const hasApk = !!info.apkUrl;
    const meta = updateMetaText(info);
    return '<div class="modal-mask" onclick="App.closeUpdate()">' +
      '<div class="modal update-modal" onclick="event.stopPropagation()">' +
        '<div class="modal-head"><div class="modal-title serif">发现新版本</div><button class="modal-x" id="update-x" onclick="App.closeUpdate()" aria-label="关闭">' + ICON.close + '</button></div>' +
        '<div class="modal-body">' +
          '<div class="upd-vers"><span class="upd-now">当前 v' + esc(APP_VERSION) + '</span><span class="upd-arrow">→</span><span class="upd-new serif">v' + esc(info.version) + '</span></div>' +
          (meta ? '<div class="upd-meta">' + esc(meta) + '</div>' : '') +
          (info.notes ? '<div class="upd-label">更新内容</div><div class="upd-notes" id="upd-notes">' + esc(info.notes) + '</div>' : '') +
          '<p class="upd-tip">' + (hasApk ? '下载完成后点开安装包覆盖安装即可，角色、聊天、记忆和设置都会保留。如果浏览器提示，请先允许「安装未知应用」。' : '这个版本还没有附带 APK 安装包，将打开发布页手动下载。') + '</p>' +
        '</div>' +
        '<div class="modal-foot"><button class="btn primary full" id="btn-download-update" onclick="App.downloadUpdate()">' + (hasApk ? '下载并安装 v' + esc(info.version) : '打开发布页下载') + '</button></div>' +
      '</div></div>';
  }

  /* ---------------- splash ---------------- */

  function finishSplash() {
    if (splashDone) return;
    splashDone = true;
    clearTimeout(splashTimer);
    const sp = document.getElementById('splash');
    if (!sp) return;
    sp.classList.add('out');
    setTimeout(() => { if (sp && sp.parentElement) sp.parentElement.removeChild(sp); }, 380);
  }
  function initSplash() {
    const sp = document.getElementById('splash');
    if (!sp) { splashDone = true; return; }
    sp.addEventListener('click', finishSplash);
    splashTimer = setTimeout(finishSplash, 4600);
  }

  /* ---------------- boot ---------------- */

  function init() {
    save();
    bindNativeShell();
    initSplash();
    render();
    setInterval(checkProactive, 60000);
    setInterval(flushIdleMemories, 15000);
    setTimeout(() => { checkProactive(); }, 3000);
    setTimeout(() => { checkUpdate(); }, 5200);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushAllMemories();
      else checkProactive();
    });
  }

  window.App = {
    go: go,
    openChat: openChat,
    openMemories: openMemories,
    backToChat: backToChat,
    pickCard: pickCard,
    closePick: closePick,
    pickDown: pickDown,
    pickMove: pickMove,
    pickEnd: pickEnd,
    pickCancel: pickCancel,
    openEditor: openEditor,
    previewCard: previewCard,
    pickPortrait: pickPortrait,
    onPortraitFile: onPortraitFile,
    cycleDefaultArt: cycleDefaultArt,
    aiPortrait: aiPortrait,
    saveEditor: saveEditor,
    deleteChar: deleteChar,
    organize: organize,
    testProactive: testProactive,
    autoGrow: autoGrow,
    chatKey: chatKey,
    send: send,
    opening: opening,
    retryReply: retryReply,
    addMemory: addMemory,
    delMemory: delMemory,
    saveMe: saveMe,
    openMember: openMember,
    closeMember: closeMember,
    memberActivate: memberActivate,
    memberCopyBuy: memberCopyBuy,
    openSettings: openSettings,
    closeSettings: closeSettings,
    saveApi: saveApi,
    testApi: testApi,
    fetchModels: fetchModels,
    pickModel: pickModel,
    checkUpdate: checkUpdate,
    openUpdate: openUpdate,
    closeUpdate: closeUpdate,
    downloadUpdate: downloadUpdate,
    skipSplash: finishSplash
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
