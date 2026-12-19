import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const C = require('../core.js');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; }
  else { fail++; console.error('FAIL: ' + msg); }
}

const char = {
  name: '林晚',
  card: {
    identity: '24 岁，旧书店店员',
    personality: '安静、慢热、嘴硬心软',
    speechStyle: '说话简短，句尾常带“嗯”',
    catchphrase: '……嗯。',
    background: '大学毕业后留在小城看店',
    examples: '「这本书你拿去吧，我读过三遍了。」',
    taboos: '不会撒谎',
    extra: '养了一只叫团子的橘猫'
  }
};
const me = { name: '阿澈', identity: '大学生', desc: '喜欢喝无糖乌龙茶' };
const memories = [{ text: '对方叫阿澈', time: new Date('2026-12-18T10:00:00').getTime() }];

// 1. system prompt 包含人物设定与规则
{
  const s = C.buildSystemPrompt(char, {}, []);
  ok(s.includes('林晚'), 'prompt 含名字');
  ok(s.includes('安静、慢热、嘴硬心软'), 'prompt 含性格');
  ok(s.includes('这本书你拿去吧'), 'prompt 含示例台词');
  ok(s.includes('扮演规则'), 'prompt 含规则');
  ok(s.includes('一无所知'), 'me 为空时提示从零认识');
  ok(!s.includes('阿澈'), 'me 为空时不含对方信息');
}
// 2. me 有值时注入对方信息，memories 注入记忆
{
  const s = C.buildSystemPrompt(char, me, memories);
  ok(s.includes('阿澈') && s.includes('大学生') && s.includes('无糖乌龙茶'), 'prompt 含对方信息');
  ok(s.includes('2026-12-18') && s.includes('对方叫阿澈'), 'prompt 含记忆内容与日期');
}
// 3. 请求消息：system 在最前，锚定在最后，sys 消息被过滤
{
  const history = [
    { role: 'user', content: '你好', time: 1 },
    { role: 'sys', content: '出错了', time: 2 },
    { role: 'assistant', content: '……嗯。', time: 3 }
  ];
  const msgs = C.buildRequestMessages(char, me, memories, history);
  ok(msgs[0].role === 'system' && msgs[0].content.includes('林晚'), '首条是角色 system');
  ok(msgs[msgs.length - 1].role === 'system' && msgs[msgs.length - 1].content.includes('林晚'), '末条是锚定');
  ok(msgs.length === 4 && msgs[1].content === '你好' && msgs[2].content === '……嗯。', '历史只保留 user/assistant');
  const longHistory = Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i }));
  const trimmed = C.buildRequestMessages(char, {}, [], longHistory);
  ok(trimmed.length === 42 && trimmed[1].content === 'm20', '历史裁剪到最后 40 条');
}
// 4. 开场白与主动消息
{
  const open = C.buildOpeningMessages(char, {}, []);
  ok(open[0].role === 'system' && open[1].role === 'user' && open[2].role === 'system', '开场消息结构');
  const pro = C.buildProactiveMessages(char, me, memories, [{ role: 'user', content: '晚安', time: 1 }], '现在是 2026-12-18 22:00');
  ok(pro[pro.length - 1].content.includes('2026-12-18 22:00') && pro[pro.length - 1].content.includes('主动'), '主动消息带场景');
}
// 5. 记忆解析
{
  const items = C.parseMemoryLines('- 对方叫阿澈\n- 对方喜欢喝无糖乌龙茶\n1. 约好周末去书店\n无');
  ok(items.length === 3 && items[0] === '对方叫阿澈' && items[2] === '约好周末去书店', '记忆行解析');
  ok(C.parseMemoryLines('无').length === 0, '无新记忆');
  ok(C.parseMemoryLines('好的，以下是提取结果：\n- 只有这一条').length === 1, '忽略非列表行');
}
// 6. 角色卡 JSON 解析
{
  const raw = '好的：\n```json\n{"name":"林晚","identity":"书店店员","personality":"安静","examples":["第一句","第二句"],"unknown":1}\n```\n以上';
  const card = C.parseCardJson(raw);
  ok(card && card.name === '林晚' && card.examples === '第一句\n第二句', '解析带代码块的 JSON');
  ok(card && card.speechStyle === '' && card.extra === '', '缺失字段为空串');
  ok(C.parseCardJson('完全不是 JSON') === null, '非法输出返回 null');
  ok(C.parseCardJson('{"name":"  "}') === null, '全空对象返回 null');
}
// 7. 免打扰时段
{
  const at = h => { const d = new Date(2026, 11, 18, h, 30); return d; };
  ok(C.isQuiet('23:00', '08:00', at(23)) === true, '跨午夜 23:30 免打扰');
  ok(C.isQuiet('23:00', '08:00', at(3)) === true, '跨午夜 03:30 免打扰');
  ok(C.isQuiet('23:00', '08:00', at(12)) === false, '跨午夜 12:30 不免打扰');
  ok(C.isQuiet('12:00', '13:00', at(12)) === true, '同日时段内');
  ok(C.isQuiet('12:00', '13:00', at(14)) === false, '同日时段外');
  ok(C.isQuiet('08:00', '08:00', at(8)) === false, '起止相同=关闭');
  ok(C.isQuiet('', '', at(8)) === false, '空值=关闭');
}
// 8. 整理提示词
{
  const msgs = C.buildOrganizeMessages('某角色资料……');
  ok(msgs.length === 2 && msgs[1].content.includes('某角色资料') && msgs[1].content.includes('不得') === false && msgs[1].content.includes('JSON'), '整理提示词');
  ok(msgs[0].content.includes('绝不虚构'), '整理约束不脑补');
}

// 9. 性格标签解析（卡面用）
{
  const tags = C.parseTags('安静、慢热、嘴硬心软，不喜欢麻烦别人', 3);
  ok(tags.length === 3 && tags[0] === '安静' && tags[2] === '嘴硬心软', '标签解析取前 3 个');
  ok(C.parseTags('', 3).length === 0, '空性格无标签');
  ok(C.parseTags('安静 安静 慢热', 3).join(',') === '安静,慢热', '标签去重');
  ok(C.parseTags('很'.repeat(30) + '，安静', 3).join(',') === '安静', '过长片段被过滤');
}
// 10. 立绘生图提示词
{
  const p = C.buildPortraitPrompt({ name: '林晚', card: { identity: '旧书店店员', personality: '安静', background: '', extra: '' } });
  ok(p.includes('林晚') && p.includes('旧书店店员') && p.includes('安静'), '立绘提示词含角色信息');
  ok(p.includes('不要出现任何文字'), '立绘提示词禁止文字');
  const p2 = C.buildPortraitPrompt({ name: '' });
  ok(p2.includes('角色') && p2.length > 30, '空角色也能生成提示词');
}

// 11. 记忆全量注入（不设上限）与「完整记忆」整理提示词
{
  const many = Array.from({ length: 120 }, (_, i) => ({ text: 'mem' + i, time: new Date('2026-12-18T10:00:00').getTime() }));
  const s = C.buildSystemPrompt(char, me, many);
  ok(s.includes('mem0') && s.includes('mem119') && !s.includes('只列出最近'), 'system prompt 全量注入记忆（无条数上限）');
  const mm = C.buildMemoryMessages(char, many, [{ role: 'user', content: '你好' }, { role: 'assistant', content: '你好呀' }]);
  ok(mm[1].content.includes('- mem0') && mm[1].content.includes('- mem119'), '提取提示词带上全部已有记忆');
  const t = new Date('2026-12-18T10:00:00').getTime();
  const summaries = [{ text: '对方叫阿澈', time: t, auto: true, summary: true }];
  const raw = [{ text: '对方喜欢喝无糖乌龙茶', time: t, auto: true }, { text: '对方是大学生', time: t, auto: true }];
  const cm = C.buildConsolidateMessages(summaries, raw);
  ok(cm.length === 2 && cm[1].content.includes('对方叫阿澈') && cm[1].content.includes('2026-12-18') && cm[1].content.includes('对方喜欢喝无糖乌龙茶'), '整理提示词：已有完整记忆 + 带日期的新记忆');
  ok(cm[1].content.includes('留下') && cm[1].content.includes('扔掉') && cm[1].content.includes('合并') && cm[1].content.includes('不要编造'), '整理提示词要求合并去重、留下重要、扔掉琐碎、不编造');
  ok(cm[1].content.includes('以「- 」开头') && cm[1].content.includes('对方…'), '整理提示词约定输出格式');
  const lines = C.parseMemoryLines('- 对方是一名大学生，喜欢喝无糖乌龙茶\n2. 对方常去旧书店');
  ok(lines.length === 2 && lines[0].includes('无糖乌龙茶'), '整理结果可被记忆行解析');
  ok(C.buildConsolidateMessages([], []).length === 2, '空输入也能生成整理提示词');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
