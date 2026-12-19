// 无头 Edge + CDP 端到端测试（既见 · 全新 UI）
// 前置：dev/serve.mjs (8788) 与 dev/mock-api.mjs (8787) 已启动
// 运行：node dev/ui-test/browser-check.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9224;
const APP = 'http://127.0.0.1:8788/';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const PROFILE = path.join(process.env.TEMP || '.', 'duimian-edge-cdp');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-component-extensions-with-background-pages',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank'
], { stdio: 'ignore' });

let ws;
let seq = 0;
const pending = new Map();
const logs = [];

async function waitPort() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find(t => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch (e) { /* retry */ }
    await sleep(200);
  }
  throw new Error('无法连接 Edge 调试端口');
}
function step(s) {
  const line = new Date().toISOString().slice(11, 19) + ' ' + s;
  console.log(line);
  try { fs.appendFileSync(path.join(OUT, 'progress.log'), line + '\n'); } catch (e) {}
}
function send(method, params = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, timeoutMs);
    pending.set(id, {
      resolve: v => { clearTimeout(timer); resolve(v); },
      reject: e => { clearTimeout(timer); reject(e); }
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
  return r.result.value;
}
async function waitFor(expression, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await evaluate(expression)) return true; } catch (e) { /* page navigating */ }
    await sleep(150);
  }
  return false;
}
async function shot(name) {
  step('shot ' + name);
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 10000);
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
}
const stateExpr = `JSON.parse(localStorage.getItem('duimian.state.v1'))`;

async function dragCard(dx) {
  const pt = await evaluate("(() => { const r = document.getElementById('pick-card').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', buttons: 1, clickCount: 1 });
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x + dx * i / steps, y: pt.y, button: 'left', buttons: 1 });
    await sleep(14);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x + dx, y: pt.y, button: 'left', buttons: 0, clickCount: 1 });
}

async function main() {
  const wsUrl = await waitPort();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result || {});
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      logs.push(msg.params.type + ': ' + msg.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || msg.params.exceptionDetails.text));
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__JIJIAN_UPDATE_API__ = 'http://127.0.0.1:8787/releases/same';" });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  await send('Page.navigate', { url: APP });
  await waitFor("document.readyState === 'complete'");
  await sleep(300);
  await evaluate('localStorage.clear(); true');
  await send('Page.reload');
  await waitFor("document.readyState === 'complete'");
  await sleep(850);

  // 0. 开场动画：角落飞入 → 翻面 → 铺满全屏 → 标语停留 → 进入软件
  step('step0 splash');
  check('开场动画出现（仅飞入牌背，无翻牌文字）', await evaluate("!!document.getElementById('splash') && !!document.querySelector('.splash-card .splash-back') && !document.querySelector('.splash-inner, .splash-front') && !!document.querySelector('.splash-burst')"));
  await shot('00-splash');
  await sleep(1900);
  const slogOk = await evaluate("(() => { const full = document.querySelector('.splash-full'), flash = document.querySelector('.splash-flash'); if (!full || !flash) return false; const fo = parseFloat(getComputedStyle(full).opacity), lo = parseFloat(getComputedStyle(flash).opacity); const orn = document.querySelectorAll('.splash-orn').length === 5; const medal = getComputedStyle(document.querySelector('.splash-medal')).opacity; return fo > 0.9 && lo > 0.9 && orn && parseFloat(medal) > 0.9 && !!document.querySelector('.splash-divider') && flash.innerText.includes('与君初相识') && flash.innerText.includes('犹如故人归'); })()");
  check('牌铺满全屏（雕花边角+莲花底纹）并停留展示标语', slogOk);
  await shot('00b-splash-slogan');
  await evaluate("(() => { const s = document.getElementById('splash'); if (s) s.click(); return true; })()");
  const splashGone = await waitFor("!document.getElementById('splash')", 3000);
  await sleep(300);
  check('轻触可跳过开场并落在角色牌桌', splashGone && await evaluate("document.body.innerText.includes('叶子册还空着') && document.querySelector('.tab.active').dataset.tab === 'table'"));
  // 不点击时开场动画也应自动播完进入软件
  await send('Page.reload');
  const tAuto = Date.now();
  await waitFor("document.readyState === 'complete'");
  const autoEnd = await waitFor("!document.getElementById('splash')", 7000);
  const autoMs = Date.now() - tAuto;
  check('开场动画自动播完进入软件（约 ' + (autoMs / 1000).toFixed(1) + 's）', autoEnd && autoMs >= 4200 && autoMs <= 7000);
  await sleep(300);
  check('底部导航只有三个入口', await evaluate("document.querySelectorAll('#tabbar .tab').length === 3 && document.querySelector('.tabbar') !== null"));
  await shot('01-table-empty');

  // 1. 新建原创角色（无需 API）
  step('step1 new char without api');
  await evaluate("document.getElementById('btn-new-char').click(); true");
  await sleep(300);
  check('点 + 进入新建角色（无需 API）', await evaluate("document.body.innerText.includes('新建角色') && !!document.getElementById('f-name') && !document.querySelector('.settings-modal')"));
  await evaluate(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('f-name', '沈知夏');
    set('f-identity', '26 岁，独立插画师');
    set('f-personality', '温柔、敏锐、有点倔');
    set('f-catch', '先画下来再说。');
    return true;
  })()`);
  await sleep(200);
  check('卡面实时预览', await evaluate("document.getElementById('card-preview').innerText.includes('沈知夏') && document.getElementById('card-preview').innerText.includes('温柔')"));
  await shot('02-editor-new');
  await evaluate("document.getElementById('btn-save').click(); true");
  await sleep(400);
  check('保存后牌桌出现第一张牌', await evaluate("document.querySelectorAll('.tcard:not(.real-slot)').length === 1 && document.body.innerText.includes('沈知夏')"));
  const cid1 = await evaluate(`${stateExpr}.characters[0].id`);
  await shot('03-table-one');

  // 2. 聊天：未配置 AI → 弹设置窗 → 配置后开场白 & 对话
  step('step2 chat + settings modal');
  await evaluate(`document.querySelector('.tab[data-tab="chats"]').click(); true`);
  await sleep(280);
  check('聊天列表显示已开启角色', await evaluate("document.body.innerText.includes('沈知夏')"));
  await shot('04-chats');
  await evaluate("document.querySelector('.chat-item').click(); true");
  await sleep(280);
  check('进入聊天页（微信式空态）', await evaluate("document.body.innerText.includes('让 TA 先开口')"));
  await shot('05-chat-empty');
  await evaluate("document.querySelector('.chat-empty .btn').click(); true");
  const modalUp = await waitFor("!!document.querySelector('.settings-modal')", 4000);
  const notice = await evaluate("(() => { const n = document.getElementById('settings-notice'); return n ? n.textContent : ''; })()");
  check('未配置 AI：提示并弹出设置弹窗', modalUp && notice.includes('还没有配置 AI'));
  await sleep(350);
  await shot('06-settings-popup');
  await evaluate(`(() => {
    document.getElementById('api-base').value = 'http://127.0.0.1:8787/v1';
    document.getElementById('api-key').value = 'test-key';
    document.getElementById('api-image-model').value = 'mock-image';
    document.getElementById('btn-fetch-models').click();
    return true;
  })()`);
  const modelsShown = await waitFor("document.querySelectorAll('#model-list .model-item').length === 4", 6000);
  const modelIds = await evaluate("[...document.querySelectorAll('#model-list .model-item')].map(b => b.dataset.id)");
  check('一键获取模型列表', modelsShown && modelIds.includes('mock-model') && modelIds.includes('gpt-4o-mini'));
  await shot('06b-models');
  await evaluate("document.querySelector('#model-list .model-item[data-id=\"gpt-4o-mini\"]').click(); true");
  await sleep(120);
  const picked1 = await evaluate("({ v: document.getElementById('api-model').value, hint: document.getElementById('model-hint').innerText, active: document.querySelector('#model-list .model-item.active').dataset.id })");
  check('点选模型填入对话模型', picked1.v === 'gpt-4o-mini' && picked1.active === 'gpt-4o-mini' && picked1.hint.includes('已选择'));
  await evaluate("document.querySelector('#model-list .model-item[data-id=\"mock-model\"]').click(); true");
  await sleep(120);
  check('可切换选择其他模型', await evaluate("document.getElementById('api-model').value === 'mock-model'"));
  await evaluate("document.getElementById('btn-test-api').click(); true");
  const connOk = await waitFor("document.getElementById('api-test').textContent.includes('连接成功')", 8000);
  check('设置弹窗：测试连接成功', connOk);
  await shot('07-settings-filled');
  await evaluate("document.getElementById('settings-done').click(); true");
  await sleep(320);
  const apiState = await evaluate(`(() => { const a = ${stateExpr}.api; return { base: a.baseUrl, model: a.model, img: a.imageModel }; })()`);
  check('API 与生图模型写入本地', apiState.base.includes('8787') && apiState.model === 'mock-model' && apiState.img === 'mock-image');
  check('关闭弹窗后聊天页仍在（未丢失输入）', await evaluate("!document.querySelector('.settings-modal') && document.body.innerText.includes('让 TA 先开口')"));

  await evaluate("document.querySelector('.chat-empty .btn').click(); true");
  const openDone = await waitFor(`(() => {
    const st = ${stateExpr}; const l = st.messages['${cid1}'] || [];
    return l.length === 1 && l[0].role === 'assistant' && l[0].content.includes('欢迎光临') && !document.getElementById('stream-bubble') && !document.querySelector('.bubble.typing');
  })()`, 10000);
  check('让 TA 先开口：开场白生成', openDone);
  await sleep(250);
  await shot('08-chat-opened');

  await evaluate(`(() => { document.getElementById('chat-input').value = '你好，我叫阿澈，我喜欢喝无糖乌龙茶'; document.querySelector('.send-btn').click(); return true; })()`);
  const sentDone = await waitFor(`(() => {
    const st = ${stateExpr}; const l = st.messages['${cid1}'] || [];
    return l.length === 3 && l[1].role === 'user' && l[2].role === 'assistant' && l[2].content.includes('我在听') && !document.getElementById('stream-bubble') && !document.querySelector('.bubble.typing');
  })()`, 12000);
  check('发送消息并收到流式回复', sentDone);
  await sleep(350);
  check('聊天页渲染气泡与状态', await evaluate("document.body.innerText.includes('你好，我叫阿澈') && document.body.innerText.includes('我在听') && document.body.innerText.includes('认识第 1 天')"));
  await sleep(500);
  const memBuffered = await evaluate(`(() => { const st = ${stateExpr}; return { mems: (st.memories['${cid1}'] || []).length, memDone: st.characters[0].memDone }; })()`);
  check('记忆批量整理：单轮聊天不立即调用记忆接口', memBuffered.mems === 0 && memBuffered.memDone === 0);
  await shot('09-chat-after-reply');

  // 3. 记忆页（打开记忆页时补整理尚未整理的对话）
  step('step3 memories');
  await evaluate("document.querySelector('.chat-nav .nav-btn.pill').click(); true");
  const memDone = await waitFor(`(${stateExpr}.memories['${cid1}'] || []).length === 2 && document.body.innerText.includes('对方叫阿澈') && document.body.innerText.includes('无糖乌龙茶')`, 8000);
  check('打开记忆页补整理：自动沉淀 2 条记忆并展示', memDone);
  await sleep(200);
  await shot('10-memories');
  await evaluate("(() => { document.getElementById('mem-input').value = '对方答应周末来书店'; document.querySelector('.mem-add .btn').click(); return true; })()");
  await sleep(250);
  check('手动添加记忆', await evaluate(`${stateExpr}.memories['${cid1}'].length === 3`));
  await evaluate("document.querySelector('.mem-meta button').click(); true");
  await sleep(250);
  check('删除记忆并更新计数', await evaluate(`${stateExpr}.memories['${cid1}'].length === 2 && document.body.innerText.includes('共 2 条')`));
  await evaluate("document.querySelector('.mem-page .nav-btn.round').click(); true");
  await sleep(280);

  // 3b. 429 限流：自动重试 + 重试用尽后手动重试
  step('step3b 429 retry');
  await fetch('http://127.0.0.1:8787/__reset');
  await evaluate(`(() => { document.getElementById('chat-input').value = '429:transient 限流测试'; document.querySelector('.send-btn').click(); return true; })()`);
  await sleep(160);
  const retryHint = await evaluate("(() => { const b = document.getElementById('stream-bubble'); return b ? b.textContent : ''; })()");
  check('429 限流时气泡提示自动重试', retryHint.includes('限流') && retryHint.includes('重试'));
  const retryDone = await waitFor(`(() => { const l = ${stateExpr}.messages['${cid1}'] || []; const last = l[l.length - 1]; return l.length === 5 && last.role === 'assistant' && last.content.includes('我在听') && !document.getElementById('stream-bubble') && !document.querySelector('.bubble.typing'); })()`, 10000);
  const retryState = await evaluate(`(() => { const l = ${stateExpr}.messages['${cid1}'] || []; return { sys: l.filter(m => m.role === 'sys').length, last: l[l.length - 1] }; })()`);
  check('429 自动重试后成功回复（无失败提示）', retryDone && retryState.sys === 0 && retryState.last.role === 'assistant');
  await shot('09b-429-auto-retry');
  await sleep(200);

  await evaluate(`(() => { document.getElementById('chat-input').value = '429:manual 失败后重试'; document.querySelector('.send-btn').click(); return true; })()`);
  const failShown = await waitFor(`(() => { const l = ${stateExpr}.messages['${cid1}'] || []; const last = l[l.length - 1]; return last && last.role === 'sys' && last.retry === 'reply' && !!document.querySelector('.sys-retry') && !document.querySelector('.bubble.typing'); })()`, 12000);
  const failTxt = await evaluate("(() => { const b = document.querySelector('.sys-retry'); return b ? b.parentElement.innerText : ''; })()");
  check('429 自动重试用尽：提示限流并给出「重试回复」', failShown && failTxt.includes('429') && failTxt.includes('重试回复'));
  await shot('09c-429-manual-retry');
  await evaluate("document.querySelector('.sys-retry').click(); true");
  const manualDone = await waitFor(`(() => { const l = ${stateExpr}.messages['${cid1}'] || []; const last = l[l.length - 1]; return last && last.role === 'assistant' && last.content.includes('我在听') && !document.querySelector('.sys-msg') && !document.querySelector('.bubble.typing'); })()`, 10000);
  check('点「重试回复」无需重发消息即可收到回复', manualDone);
  await sleep(200);

  await evaluate("document.querySelector('.chat-nav .nav-btn.round').click(); true");
  await sleep(280);

  // 3c. 零散记忆攒够 20 条 → 自动整理成「完整记忆」（留下重要的，扔掉琐碎的）
  step('step3c consolidate');
  await evaluate(`(() => {
    const key = 'duimian.state.v1';
    const st = JSON.parse(localStorage.getItem(key));
    const cid = st.characters[0].id;
    const now = Date.now();
    st.memories[cid] = st.memories[cid] || [];
    for (let i = 0; i < 20; i++) st.memories[cid].push({ text: '零散记忆' + i, time: now - (20 - i) * 60000, auto: true });
    localStorage.setItem(key, JSON.stringify(st));
    return st.memories[cid].length;
  })()`);
  await send('Page.reload');
  await waitFor("document.readyState === 'complete'");
  await sleep(500);
  await evaluate("(() => { const s = document.getElementById('splash'); if (s) s.click(); return true; })()");
  await waitFor("!document.getElementById('splash')", 3000);
  await sleep(300);
  await evaluate(`document.querySelector('.tab[data-tab="chats"]').click(); true`);
  await sleep(280);
  await evaluate("document.querySelector('.chat-item').click(); true");
  await sleep(280);
  await evaluate("document.querySelector('.chat-nav .nav-btn.pill').click(); true");
  const consolidated = await waitFor(`(() => {
    const mems = ${stateExpr}.memories['${cid1}'] || [];
    const sums = mems.filter(m => m.summary);
    const rawLeft = mems.filter(m => m.auto && !m.summary);
    const manualLeft = mems.filter(m => !m.auto);
    return sums.length === 3 && rawLeft.length === 0 && manualLeft.length === 1 && mems.length === 4 &&
      document.body.innerText.includes('共 4 条') && document.querySelectorAll('.mem-tag').length === 3 &&
      document.body.innerText.includes('对方常去旧书店') && !document.body.innerText.includes('零散记忆0');
  })()`, 10000);
  check('零散记忆满 20 条自动整理成 3 条完整记忆（零散清空、手动保留）', consolidated);
  await shot('10b-memories-consolidated');
  await evaluate("document.querySelector('.mem-page .nav-btn.round').click(); true");
  await sleep(280);

  // 4. AI 整理 + AI 生图 → 第二张牌
  step('step4 organize + ai art');
  await evaluate(`document.querySelector('.tab[data-tab="table"]').click(); true`);
  await sleep(300);
  await evaluate("document.getElementById('btn-new-char').click(); true");
  await sleep(300);
  await evaluate(`(() => {
    document.getElementById('org-text').value = '林晚，24岁，在南方小城看一家旧书店。安静慢热，嘴硬心软，说话很短，常带“……嗯。”原话：「这本书你拿去吧，我读过三遍了。」「……随你。」绝不会撒谎。养了只橘猫叫团子。';
    document.getElementById('org-btn').click();
    return true;
  })()`);
  const orgDone = await waitFor("document.getElementById('f-name').value === '林晚'", 8000);
  const orgFields = await evaluate("({ identity: document.getElementById('f-identity').value, examples: document.getElementById('f-examples').value, status: document.getElementById('org-status').textContent })");
  check('AI 整理填充角色卡', orgDone && orgFields.identity.includes('旧书店') && orgFields.examples.includes('这本书你拿去吧'));
  check('编辑预览的标签数与卡面一致（3 个）', await evaluate("document.querySelectorAll('#card-preview .cf-tags span').length === 3"));
  await sleep(200);
  await shot('11-editor-organized');
  await evaluate("document.getElementById('btn-ai-art').click(); true");
  const artDone = await waitFor("document.getElementById('art-status').textContent.includes('已使用 AI 生成的立绘')", 10000);
  const artSrc = await evaluate("document.querySelector('#card-preview img.cf-art').getAttribute('src').slice(0, 22)");
  check('AI 生成立绘并写入卡面（' + artSrc + '）', artDone && artSrc.startsWith('data:image/jpeg'));
  await sleep(250);
  await shot('12-editor-ai-art');
  await evaluate("document.getElementById('btn-save').click(); true");
  await sleep(400);
  check('第二张牌存入叶子册', await evaluate("document.querySelectorAll('.tcard:not(.real-slot)').length === 2 && document.body.innerText.includes('林晚') && document.body.innerText.includes('沈知夏')"));
  const cid2 = await evaluate(`${stateExpr}.characters[1].id`);
  const char2 = await evaluate(`(() => { const c = ${stateExpr}.characters[1]; return { name: c.name, portrait: (c.portrait || '').slice(0, 22), style: c.style }; })()`);
  check('林晚立绘已持久化', char2.name === '林晚' && char2.portrait.startsWith('data:image/jpeg'));
  await shot('13-table-two');

  // 5. 拿起卡牌 → 滑动翻面（关/开）→ 进入设定
  step('step5 pick + slide flip');
  await evaluate("document.querySelectorAll('.tcard')[1].click(); true");
  await sleep(380);
  check('拿起卡牌：正面朝上显示设定', await evaluate("(() => { const p = document.querySelector('.pick-card'); return !!p && !p.classList.contains('off') && document.getElementById('pick-state').textContent.includes('正面朝上') && document.querySelector('.pick-stage').innerText.includes('林晚'); })()"));
  check('提示：滑动翻面，翻到背面即收起角色', await evaluate("(() => { const h = document.getElementById('pick-hint'), n = document.getElementById('pick-note'); return h.textContent.includes('滑动') && n.textContent.includes('翻到背面即收起角色'); })()"));
  check('不再有翻面按键（仅剩进入设定）', await evaluate("(() => { const btns = [...document.querySelectorAll('.pick-actions .btn')]; return btns.length === 1 && btns[0].id === 'btn-enter-editor' && !btns[0].textContent.includes('翻面'); })()"));
  await shot('14-pick-front');
  await dragCard(28);
  await sleep(750);
  check('轻滑不过半：松手弹回原面', await evaluate(`${stateExpr}.characters[1].enabled === true && document.getElementById('pick-state').textContent.includes('正面朝上')`));
  await dragCard(-110);
  const flippedOff = await waitFor(`(() => { const st = ${stateExpr}; return st.characters[1].enabled === false && document.getElementById('pick-state').textContent.includes('背面朝上') && document.getElementById('pick-card').classList.contains('off') && document.getElementById('pick-note').textContent.includes('重新开启'); })()`, 3000);
  check('向左滑动翻面：翻到背面 = 角色关闭', flippedOff);
  await sleep(800);
  await shot('15-pick-back');
  check('牌桌上对应的牌也翻到背面', await evaluate("document.querySelectorAll('.tcard')[1].classList.contains('off')"));
  await dragCard(110);
  const flippedOn = await waitFor(`(() => { const st = ${stateExpr}; return st.characters[1].enabled === true && document.getElementById('pick-state').textContent.includes('正面朝上') && !document.getElementById('pick-card').classList.contains('off'); })()`, 3000);
  await sleep(750);
  check('向右滑动翻回正面 = 角色开启', flippedOn && await evaluate("!document.querySelectorAll('.tcard')[1].classList.contains('off')"));
  await evaluate("document.getElementById('btn-enter-editor').click(); true");
  await sleep(350);
  check('进入设定页显示角色资料与删除按钮', await evaluate("document.body.innerText.includes('角色设定') && document.getElementById('f-name').value === '林晚' && document.getElementById('f-identity').value.includes('旧书店') && !!document.querySelector('.btn.danger.full')"));
  await shot('16-editor-existing');
  await evaluate("document.querySelector('.editor-page .nav-btn.round').click(); true");
  await sleep(300);

  // 6. 收起角色 → 聊天列表隐藏 → 重新翻开
  step('step6 toggle by flip');
  await evaluate("document.querySelectorAll('.tcard')[0].click(); true");
  await sleep(380);
  await dragCard(-110);
  await waitFor(`${stateExpr}.characters[0].enabled === false`, 3000);
  await sleep(500);
  await evaluate("document.querySelector('.pick-close').click(); true");
  await sleep(320);
  check('沈知夏已翻到背面', await evaluate("document.querySelectorAll('.tcard')[0].classList.contains('off')"));
  await evaluate(`document.querySelector('.tab[data-tab="chats"]').click(); true`);
  await sleep(320);
  check('关闭的角色从聊天列表隐藏', await evaluate("!document.body.innerText.includes('沈知夏') && document.body.innerText.includes('林晚')"));
  await shot('17-chats-filtered');
  await evaluate(`document.querySelector('.tab[data-tab="table"]').click(); true`);
  await sleep(320);
  await evaluate("document.querySelectorAll('.tcard')[0].click(); true");
  await sleep(420);
  await dragCard(110);
  await waitFor(`${stateExpr}.characters[0].enabled === true`, 3000);
  await sleep(500);
  await evaluate("document.querySelector('.pick-close').click(); true");
  await sleep(320);
  check('重新翻开角色', await evaluate(`${stateExpr}.characters[0].enabled === true && !document.querySelectorAll('.tcard')[0].classList.contains('off')`));

  // 7. 主动消息：立即测试
  step('step7 proactive');
  await evaluate("document.querySelectorAll('.tcard')[1].click(); true");
  await sleep(320);
  await evaluate("document.getElementById('btn-enter-editor').click(); true");
  await sleep(320);
  await evaluate(`(() => {
    document.getElementById('f-proactive').checked = true;
    document.getElementById('f-interval').value = '0.1';
    document.getElementById('pro-test-btn').click();
    return true;
  })()`);
  const proDone = await waitFor(`(() => {
    const st = ${stateExpr}; const l = st.messages['${cid2}'] || []; const last = l[l.length - 1];
    return last && last.proactive === true && document.body.innerText.includes('在干嘛呢');
  })()`, 10000);
  const proState = await evaluate(`(() => { const st = ${stateExpr}; return { pro: st.characters[1].proactive, last: st.messages['${cid2}'].slice(-1)[0] }; })()`);
  check('主动联络设置保存', proState.pro.enabled === true && proState.pro.intervalHours === 0.1);
  check('主动消息生成并显示在聊天页', proDone && proState.last.content.includes('在干嘛呢'));
  await sleep(250);
  await shot('18-proactive-chat');

  // 8. 我的设定 + 设置入口
  step('step8 me + settings');
  await evaluate("App.go('me'); true");
  await sleep(320);
  check('我的页：品牌信息与设置入口', await evaluate("document.getElementById('btn-open-settings') !== null && document.querySelector('.brand-card').innerText.includes('与君初相识') && document.querySelector('.brand-card').innerText.includes('叶子册')"));
  await shot('19-me');
  await evaluate(`(() => {
    document.getElementById('me-name').value = '阿澈';
    document.getElementById('me-identity').value = '大学生';
    document.getElementById('me-desc').value = '喜欢喝无糖乌龙茶';
    document.querySelector('.panel .btn.primary.full').click();
    return true;
  })()`);
  const me = await evaluate(`${stateExpr}.me`);
  check('我的设定保存', me.name === '阿澈' && me.identity === '大学生');
  await shot('20-me-saved');
  // 版本号 + 检查更新（GitHub Releases，本地用 mock 模拟）
  check('我的页显示版本号', await evaluate("(() => { const el = document.querySelector('#update-box .bc-ver'); return !!el && /^v\\d+\\.\\d+\\.\\d+$/.test(el.textContent.trim()); })()"));
  await evaluate("window.__JIJIAN_UPDATE_API__ = 'http://127.0.0.1:8787/releases/same'; document.getElementById('btn-check-update').click(); true");
  const upToDate = await waitFor("(() => { const m = document.getElementById('update-msg'); return !!m && m.textContent.includes('已是最新版本'); })()", 6000);
  check('检查更新：已是最新版本提示', upToDate);
  await evaluate("window.__JIJIAN_UPDATE_API__ = 'http://127.0.0.1:8787/releases/latest'; document.getElementById('btn-check-update').click(); true");
  const updShown = await waitFor("!!document.querySelector('.update-modal')", 6000);
  const upd = await evaluate("(() => { const m = document.querySelector('.update-modal'); const nv = document.querySelector('.update-modal .upd-new'); const btn = document.getElementById('btn-download-update'); return { text: m ? m.innerText : '', ver: nv ? nv.textContent.trim() : '', btn: btn ? btn.textContent.trim() : '' }; })()");
  check('检查更新：发现新版本并弹出更新说明', updShown && /^v\d+\.\d+\.\d+$/.test(upd.ver) && upd.text.includes('当前 v') && upd.text.includes('更新内容') && upd.text.includes('新增版本更新检查') && upd.btn.includes('下载并安装'));
  await shot('20b-update-modal');
  await evaluate("(() => { window.__opened = ''; window.open = function (u) { window.__opened = u; return { closed: false }; }; document.getElementById('btn-download-update').click(); return true; })()");
  await sleep(150);
  const updAfter = await evaluate("(() => { const toast = (document.getElementById('toast') || {}).textContent || ''; return { opened: window.__opened || '', toast: toast }; })()");
  check('点下载更新：跳转 APK 下载链接', updAfter.opened === 'http://127.0.0.1:8787/download/jijian-' + upd.ver.replace(/^v/, '') + '.apk' && updAfter.toast.includes('跳转下载'));
  await evaluate("document.getElementById('update-x').click(); true");
  await sleep(220);
  const updBox = await evaluate("(() => { const b = document.getElementById('btn-check-update'); return { modal: !!document.querySelector('.update-modal'), btn: b ? b.textContent : '', cls: b ? b.className : '', ver: b ? (b.dataset.ver || '') : '' }; })()");
  check('关闭更新弹窗后：保留「发现新版本」入口', !updBox.modal && updBox.btn.includes('发现新版本 v') && updBox.cls.includes('new') && upd.ver === 'v' + updBox.ver);
  await shot('20c-me-update-badge');
  await evaluate("document.getElementById('btn-open-settings').click(); true");
  const settingsOpen = await waitFor("!!document.querySelector('.settings-modal')", 3000);
  const apiEcho = await evaluate("({ base: document.getElementById('api-base').value, img: document.getElementById('api-image-model').value })");
  check('设置弹窗从「我的」打开并回显配置', settingsOpen && apiEcho.base.includes('8787') && apiEcho.img === 'mock-image');
  check('设置弹窗不再重复品牌介绍（仅保留在我的页）', await evaluate("!document.querySelector('.settings-modal .brand-about') && document.querySelector('.brand-card').innerText.includes('与君初相识')"));
  const tempTip = await evaluate("(() => { const t = document.getElementById('temp-tip'); return t ? t.innerText : ''; })()");
  check('温度提示说明（作用 + 数值区间）', tempTip.includes('随机') && tempTip.includes('0–2') && tempTip.includes('0 ~ 0.3') && tempTip.includes('0.7 ~ 0.9') && tempTip.includes('1.2') && tempTip.includes('默认 0.8'));
  await sleep(300);
  await shot('21-settings');
  await evaluate("document.getElementById('settings-x').click(); true");
  await sleep(280);
  check('设置弹窗可关闭', await evaluate("!document.querySelector('.settings-modal')"));

  // 9. 删除角色（清理聊天与记忆）
  step('step9 delete');
  await evaluate(`document.querySelector('.tab[data-tab="table"]').click(); true`);
  await sleep(320);
  await evaluate("document.querySelectorAll('.tcard')[1].click(); true");
  await sleep(320);
  await evaluate("document.getElementById('btn-enter-editor').click(); true");
  await sleep(320);
  const delState = await evaluate(`(() => {
    window.confirm = () => true;
    document.querySelector('.btn.danger.full').click();
    return ${stateExpr};
  })()`);
  check('删除角色同时清理聊天与记忆', delState.characters.length === 1 && !delState.messages[cid2] && !delState.memories[cid2] && delState.characters[0].name === '沈知夏');
  await sleep(320);
  check('删除后回到牌桌且只剩一张牌', await evaluate("document.querySelectorAll('.tcard:not(.real-slot)').length === 1 && document.body.innerText.includes('沈知夏') && !document.body.innerText.includes('林晚')"));
  await shot('22-table-after-delete');

  // 10. 会员界面（占位）
  step('step10 member ui');
  await evaluate(`document.querySelector('.tab[data-tab="me"]').click(); true`);
  await sleep(320);
  check('我的页：会员卡入口', await evaluate("!!document.getElementById('member-card') && document.body.innerText.includes('高级版 · 为爱发电') && document.getElementById('member-card').innerText.includes('真人蒸馏')"));
  await shot('23-me-member-card');
  await evaluate("document.getElementById('member-card').click(); true");
  const memberOpen = await waitFor("!!document.querySelector('.member-modal')", 3000);
  check('会员中心打开：权益 + 占位收款码 + 激活码输入', memberOpen && await evaluate("(() => { const m = document.querySelector('.member-modal'); const qr = document.getElementById('pay-qr'); return m.innerText.includes('真人蒸馏') && m.innerText.includes('待开发') && !!qr && qr.getAttribute('src') === 'assets/support-qr.svg' && !!document.getElementById('member-lic-input') && !!document.getElementById('btn-member-activate'); })()"));
  await sleep(320);
  const qrLoaded = await evaluate("(() => { const q = document.getElementById('pay-qr'); return q.complete && q.naturalWidth > 0; })()");
  check('占位收款码图片加载成功', qrLoaded);
  await shot('24-member-center');
  await evaluate("document.getElementById('member-lic-input').value = 'JJ1.TEST.TEST'; document.getElementById('btn-member-activate').click(); true");
  await sleep(200);
  check('激活按钮（占位）提示开发中', await evaluate("document.getElementById('member-lic-status').innerText.includes('开发中')"));
  await evaluate("document.getElementById('btn-copy-buy').click(); true");
  await sleep(150);
  check('复制购买链接（占位）有提示', await evaluate("document.getElementById('toast').innerText.includes('购买链接待补充')"));
  await evaluate("document.getElementById('member-x').click(); true");
  await sleep(280);
  check('会员中心可关闭', await evaluate("!document.querySelector('.member-modal')"));
  await evaluate(`document.querySelector('.tab[data-tab="table"]').click(); true`);
  await sleep(320);
  check('牌桌有「真人蒸馏」占位卡（高级版 · 待开发）', await evaluate("(() => { const s = document.getElementById('real-slot'); return !!s && s.innerText.includes('真人蒸馏') && s.innerText.includes('高级版 · 待开发'); })()"));
  await shot('25-table-real-slot');
  await evaluate("document.getElementById('real-slot').click(); true");
  check('点占位卡打开会员中心', await waitFor("!!document.querySelector('.member-modal')", 3000));
  await evaluate("document.getElementById('member-x').click(); true");
  await sleep(250);
  check('关闭会员中心后回到牌桌', await evaluate("!document.querySelector('.member-modal') && !!document.getElementById('real-slot')"));

  // 11. 控制台错误
  const realLogs = logs.filter(m => !/favicon|Notification|permission/i.test(m));
  check('无控制台错误' + (realLogs.length ? '：' + realLogs.join(' || ').slice(0, 300) : ''), realLogs.length === 0);

  console.log('RESULT: ' + pass + ' passed, ' + fail + ' failed');
  ws.close();
  edge.kill();
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => {
  console.error('CHECK FAILED:', e.message);
  console.log('LOGS:', logs.slice(0, 10));
  try { if (ws) ws.close(); } catch (err) {}
  edge.kill();
  process.exit(1);
});
