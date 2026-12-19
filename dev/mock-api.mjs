// 模拟 OpenAI 兼容接口，仅用于本地联调：node dev/mock-api.mjs  →  http://127.0.0.1:8787/v1
import http from 'http';
import zlib from 'zlib';
import fs from 'fs';

const port = Number(process.env.MOCK_PORT) || 8787;

function currentAppVersion() {
  try {
    const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
    const m = src.match(/const APP_VERSION = '([^']+)'/);
    return m ? m[1] : '0.1.0';
  } catch (e) { return '0.1.0'; }
}
function nextMinorVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  return m ? m[1] + '.' + (Number(m[2]) + 1) + '.0' : '0.2.0';
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makeMockArt(w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let p = 0;
  for (let y = 0; y < h; y++) {
    raw[p++] = 0;
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = y / (h - 1);
      const cx = u - 0.5, cy = v - 0.42;
      const d = Math.sqrt(cx * cx + cy * cy);
      const glow = Math.max(0, 1 - d * 2.2);
      const frame = (x < 6 || y < 6 || x > w - 7 || y > h - 7) ? 1 : 0;
      let r = 16 + 60 * u + 120 * glow;
      let g = 18 + 40 * v + 90 * glow * 0.8;
      let b = 46 + 120 * (1 - v) + 140 * glow;
      if (frame) { r = 235; g = 205; b = 140; }
      raw[p++] = Math.min(255, r | 0);
      raw[p++] = Math.min(255, g | 0);
      raw[p++] = Math.min(255, b | 0);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}
const MOCK_ART = makeMockArt(300, 420);
const rateLimitHits = new Map();

function lastUser(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return messages[i].content || '';
  }
  return '';
}

function decide(messages) {
  const sys = (messages[0] && messages[0].content) || '';
  const last = lastUser(messages);
  if (last.includes('整理成结构化角色设定')) {
    return {
      text: JSON.stringify({
        name: '林晚',
        identity: '24 岁，小城旧书店的店员',
        personality: '安静、慢热、嘴硬心软，不喜欢麻烦别人',
        speechStyle: '说话简短，句尾常带“嗯”，偶尔停顿',
        catchphrase: '……嗯。',
        background: '大学毕业后留在小城，替生病的姑姑看旧书店',
        examples: '「这本书你拿去吧，我读过三遍了。」\n「……随你。」',
        taboos: '不会撒谎，不会主动赶人走',
        extra: '养了一只叫团子的橘猫'
      })
    };
  }
  if (last.includes('合并整理成一份完整的长期记忆')) {
    return { text: '- 对方叫阿澈，是一名大学生\n- 对方喜欢喝无糖乌龙茶\n- 对方常去旧书店看书' };
  }
  if (sys.includes('记忆整理助手')) {
    return { text: '- 对方叫阿澈\n- 对方喜欢喝无糖乌龙茶' };
  }
  if (last.includes('主动给对方发一条微信消息')) {
    return { text: '在干嘛呢？店里刚进了一批旧书，突然想起你了。' };
  }
  if (last.includes('这是你们之间的第一条消息')) {
    return { text: '……嗯，欢迎光临。随便看看。' };
  }
  return { text: '……嗯，我在听。你接着说。' };
}

http.createServer((req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (req.method === 'GET' && (req.url || '').includes('/__reset')) {
    rateLimitHits.clear();
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors));
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (req.method === 'GET' && (req.url || '').includes('/models')) {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors));
    res.end(JSON.stringify({
      object: 'list',
      data: [
        { id: 'mock-model', object: 'model' },
        { id: 'mock-image', object: 'model' },
        { id: 'gpt-4o-mini', object: 'model' },
        { id: 'deepseek-chat', object: 'model' }
      ]
    }));
    return;
  }
  // 模拟 GitHub Releases 最新版本接口（/releases/same 返回当前版本，/releases/latest 返回更高版本）
  if (req.method === 'GET' && (req.url || '').includes('/releases/')) {
    const cur = currentAppVersion();
    const same = (req.url || '').includes('/releases/same');
    const ver = same ? cur : nextMinorVersion(cur);
    const rel = {
      tag_name: 'v' + ver,
      name: 'v' + ver,
      html_url: 'https://github.com/chiyu98/jijian/releases/tag/v' + ver,
      published_at: '2026-12-20T12:00:00Z',
      body: same ? '' : '- 新增版本更新检查\n- 优化设置体验',
      assets: same ? [] : [{
        name: 'jijian-' + ver + '.apk',
        size: 10797612,
        browser_download_url: 'http://127.0.0.1:' + port + '/download/jijian-' + ver + '.apk'
      }]
    };
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors));
    res.end(JSON.stringify(rel));
    return;
  }
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    let payload = {};
    try { payload = JSON.parse(body || '{}'); } catch (e) {}
    if ((req.url || '').includes('/images/generations')) {
      setTimeout(() => {
        res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors));
        res.end(JSON.stringify({ created: Math.floor(Date.now() / 1000), data: [{ b64_json: MOCK_ART.toString('base64') }] }));
      }, 120);
      return;
    }
    const messages = payload.messages || [];
    // 模拟 429 限流：消息带 429:transient（前 2 次限流）/ 429:manual（前 4 次限流，需手动重试）/ 429:always
    const m429 = lastUser(messages).trim().match(/^429:(transient|manual|always)/);
    if (m429) {
      const kind = m429[1];
      const n = (rateLimitHits.get(kind) || 0) + 1;
      rateLimitHits.set(kind, n);
      const limit = kind === 'transient' ? 2 : kind === 'manual' ? 4 : Infinity;
      if (n <= limit) {
        res.writeHead(429, Object.assign({
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': '0.1'
        }, cors));
        res.end(JSON.stringify({ error: { message: 'Rate limit reached: too many requests', type: 'requests' } }));
        return;
      }
    }
    const { text } = decide(messages);
    if (payload.stream) {
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' }, cors));
      const pieces = text.match(/.{1,6}/gs) || [text];
      let i = 0;
      const timer = setInterval(() => {
        if (i >= pieces.length) {
          clearInterval(timer);
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        const chunk = { id: 'mock', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: pieces[i++] }, finish_reason: null }] };
        res.write('data: ' + JSON.stringify(chunk) + '\n\n');
      }, 40);
      res.on('close', () => clearInterval(timer));
    } else {
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors));
      res.end(JSON.stringify({ id: 'mock', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
    }
  });
}).listen(port, '127.0.0.1', () => console.log('mock api: http://127.0.0.1:' + port + '/v1'));
