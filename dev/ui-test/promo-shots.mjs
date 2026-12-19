// 截取干净的宣传截图（无 toast）到 docs/，并渲染宣传横幅 docs/banner.png
// 前置：dev/serve.mjs (8788) 与 dev/mock-api.mjs (8787) 已启动
// 运行：node dev/ui-test/promo-shots.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9225;
const APP = 'http://127.0.0.1:8788/';
const BANNER = 'http://127.0.0.1:8788/dev/ui-test/banner.html';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(ROOT, 'docs');
const PROFILE = path.join(process.env.TEMP || '.', 'duimian-edge-promo');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-component-extensions-with-background-pages',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank'
], { stdio: 'ignore' });

let ws;
let seq = 0;
const pending = new Map();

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
async function mustWait(expression, what, timeout = 12000) {
  const ok = await waitFor(expression, timeout);
  if (!ok) throw new Error('等待超时: ' + what);
}
async function shot(name) {
  console.log('shot docs/' + name + '.png');
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 15000);
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
}
const stateExpr = `JSON.parse(localStorage.getItem('duimian.state.v1'))`;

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
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  if (process.env.BANNER_ONLY) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 560, deviceScaleFactor: 2, mobile: false });
    await send('Page.navigate', { url: BANNER });
    await waitFor("document.readyState === 'complete'");
    await waitFor("[...document.images].every(i => i.complete && i.naturalWidth > 0)");
    await sleep(500);
    await shot('banner');
    console.log('DONE');
    ws.close();
    edge.kill();
    process.exit(0);
  }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__JIJIAN_UPDATE_API__ = 'http://127.0.0.1:8787/releases/same';" });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  await send('Page.navigate', { url: APP });
  await waitFor("document.readyState === 'complete'");
  await sleep(300);
  await evaluate('localStorage.clear(); true');
  await send('Page.reload');
  await waitFor("document.readyState === 'complete'");
  await sleep(850);

  // 0. 开场标语
  await sleep(1900);
  await shot('splash');
  await evaluate("(() => { const s = document.getElementById('splash'); if (s) s.click(); return true; })()");
  await mustWait("!document.getElementById('splash')", '跳过开场');
  await sleep(400);

  // 1. 新建 沈知夏（原创角色）
  await evaluate("document.getElementById('btn-new-char').click(); true");
  await sleep(350);
  await evaluate(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('f-name', '沈知夏');
    set('f-identity', '26 岁，独立插画师');
    set('f-personality', '温柔、敏锐、有点倔');
    set('f-catch', '先画下来再说。');
    return true;
  })()`);
  await sleep(200);
  await evaluate("document.getElementById('btn-save').click(); true");
  await sleep(500);
  await sleep(2900);

  // 2. 配置 AI（mock）并开启聊天
  await evaluate("document.querySelector('.tab[data-tab=\"chats\"]').click(); true");
  await sleep(350);
  await evaluate("document.querySelector('.chat-item').click(); true");
  await sleep(350);
  await evaluate("document.querySelector('.chat-empty .btn').click(); true");
  await mustWait("!!document.querySelector('.settings-modal')", '设置弹窗');
  await sleep(350);
  await evaluate(`(() => {
    document.getElementById('api-base').value = 'http://127.0.0.1:8787/v1';
    document.getElementById('api-key').value = 'test-key';
    document.getElementById('api-image-model').value = 'mock-image';
    document.getElementById('btn-fetch-models').click();
    return true;
  })()`);
  await mustWait("document.querySelectorAll('#model-list .model-item').length === 4", '模型列表');
  await evaluate("document.querySelector('#model-list .model-item[data-id=\"mock-model\"]').click(); true");
  await sleep(150);
  await evaluate("document.getElementById('btn-test-api').click(); true");
  await mustWait("document.getElementById('api-test').textContent.includes('连接成功')", '测试连接');
  await evaluate("document.getElementById('settings-done').click(); true");
  await sleep(400);
  await evaluate("document.querySelector('.chat-empty .btn').click(); true");
  await mustWait(`(() => { const st = ${stateExpr}; const id = st.characters[0].id; const l = st.messages[id] || []; return l.length >= 1 && !document.getElementById('stream-bubble'); })()`, '开场白', 12000);

  // 写入一段更完整的示例对话与记忆，再刷新呈现
  await evaluate(`(() => {
    const st = ${stateExpr};
    const cid = st.characters[0].id;
    const now = Date.now();
    st.messages[cid] = [
      { role: 'assistant', content: '……嗯，欢迎光临。随便看看。', time: now - 9 * 60000 },
      { role: 'user', content: '你好，我叫阿澈，我喜欢喝无糖乌龙茶', time: now - 8 * 60000 },
      { role: 'assistant', content: '无糖乌龙茶啊……我记住了。画室旁边有家茶铺，下次给你带一瓶。', time: now - 7 * 60000 },
      { role: 'user', content: '你画画的时候，会听什么歌？', time: now - 4 * 60000 },
      { role: 'assistant', content: '大多时候什么都不听。铅笔划过纸的声音，就已经很吵了。', time: now - 4 * 60000 + 40000 },
      { role: 'user', content: '那下次我安静地坐旁边，不吵你。', time: now - 1 * 60000 },
      { role: 'assistant', content: '……嗯。那你来的时候，记得带一瓶乌龙茶。', time: now - 20000 }
    ];
    st.memories[cid] = [
      { text: '对方叫阿澈，是一名大学生', time: now - 8 * 60000, auto: true, summary: true },
      { text: '对方喜欢喝无糖乌龙茶', time: now - 8 * 60000, auto: true, summary: true },
      { text: '对方愿意安静地陪着，不打扰画画', time: now - 1 * 60000, auto: true, summary: true }
    ];
    st.me = { name: '阿澈', identity: '大学生', desc: '喜欢喝无糖乌龙茶' };
    st.characters[0].createdAt = now - 3 * 86400000;
    st.characters[0].lastActiveAt = now - 20000;
    st.characters[0].memDone = 7;
    localStorage.setItem('duimian.state.v1', JSON.stringify(st));
    return true;
  })()`);
  await send('Page.reload');
  await waitFor("document.readyState === 'complete'");
  await sleep(900);
  await evaluate("(() => { const s = document.getElementById('splash'); if (s) s.click(); return true; })()");
  await mustWait("!document.getElementById('splash')", '跳过开场 2');
  await sleep(350);

  // chat 截图
  await evaluate("document.querySelector('.tab[data-tab=\"chats\"]').click(); true");
  await sleep(350);
  await evaluate("document.querySelector('.chat-item').click(); true");
  await sleep(450);
  await shot('chat');

  // memories 截图
  await evaluate("document.querySelector('.chat-nav .nav-btn.pill').click(); true");
  await sleep(400);
  await shot('memories');

  // 3. 新建 林晚：AI 整理 + AI 立绘
  await evaluate("document.querySelector('.mem-page .nav-btn.round').click(); true");
  await sleep(350);
  await evaluate("document.querySelector('.chat-nav .nav-btn.round').click(); true");
  await sleep(350);
  await evaluate("document.querySelector('.tab[data-tab=\"table\"]').click(); true");
  await sleep(350);
  await evaluate("document.getElementById('btn-new-char').click(); true");
  await sleep(350);
  await evaluate(`(() => {
    document.getElementById('org-text').value = '林晚，24岁，在南方小城看一家旧书店。安静慢热，嘴硬心软，说话很短，常带“……嗯。”原话：「这本书你拿去吧，我读过三遍了。」「……随你。」绝不会撒谎。养了只橘猫叫团子。';
    document.getElementById('org-btn').click();
    return true;
  })()`);
  await mustWait("document.getElementById('f-name').value === '林晚'", 'AI 整理');
  await evaluate("document.getElementById('btn-ai-art').click(); true");
  await mustWait("document.getElementById('art-status').textContent.includes('已使用 AI 生成的立绘')", 'AI 立绘', 12000);
  await sleep(3000);
  await shot('editor');

  await evaluate("document.getElementById('btn-save').click(); true");
  await sleep(600);
  await sleep(3000);
  await shot('table');

  // pick 截图
  await evaluate("[...document.querySelectorAll('.tcard')].find(el => el.innerText.includes('林晚')).click(); true");
  await sleep(700);
  await shot('pick');
  await evaluate("document.querySelector('.pick-close').click(); true");
  await sleep(400);

  // 4. 我的页：保存设定 → 品牌卡（版本号 + 检查更新）
  await evaluate("document.querySelector('.tab[data-tab=\"me\"]').click(); true");
  await sleep(350);
  await evaluate(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('me-name', '阿澈');
    set('me-identity', '大学生');
    set('me-desc', '喜欢喝无糖乌龙茶');
    document.querySelector('.panel .btn.primary.full').click();
    return true;
  })()`);
  await sleep(3000);
  await evaluate("document.querySelector('.brand-card').scrollIntoView({ block: 'center' }); true");
  await sleep(400);
  await shot('me');

  // update 弹窗截图（mock 返回更高版本）
  await evaluate("window.__JIJIAN_UPDATE_API__ = 'http://127.0.0.1:8787/releases/latest'; document.getElementById('btn-check-update').click(); true");
  await mustWait("!!document.querySelector('.update-modal')", '更新弹窗', 8000);
  await sleep(500);
  await shot('update');
  await evaluate("document.getElementById('update-x').click(); true");
  await sleep(350);

  // 5. 设置弹窗（含温度提示）
  await evaluate("document.getElementById('btn-open-settings').click(); true");
  await mustWait("!!document.querySelector('.settings-modal')", '设置弹窗 2');
  await sleep(500);
  await shot('settings');
  await evaluate("document.getElementById('settings-x').click(); true");
  await sleep(300);

  // 6. 宣传横幅
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 560, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: BANNER });
  await waitFor("document.readyState === 'complete'");
  await waitFor("[...document.images].every(i => i.complete && i.naturalWidth > 0)");
  await sleep(500);
  await shot('banner');

  console.log('DONE');
  ws.close();
  edge.kill();
  process.exit(0);
}

main().catch((e) => {
  console.error('PROMO FAILED:', e.message);
  try { if (ws) ws.close(); } catch (err) {}
  edge.kill();
  process.exit(1);
});
