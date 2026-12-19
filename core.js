(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoleCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CARD_FIELDS = [
    ['identity', '身份'],
    ['personality', '性格'],
    ['speechStyle', '说话风格'],
    ['catchphrase', '口头禅'],
    ['background', '背景经历'],
    ['examples', '示例台词（学习其中的语气和用词，不要照抄）'],
    ['taboos', '绝对禁忌（绝对不会做、不会说的话）'],
    ['extra', '补充设定']
  ];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(ts) {
    const d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // 记忆由「零散记忆」和自动整理出的「完整记忆」组成：全部注入提示词，
  // 体积靠定期合并整理控制；整理时保留重要的、丢掉琐碎的，记忆本身不设上限。

  function buildSystemPrompt(char, me, memories) {
    const card = char.card || {};
    const name = char.name || '角色';
    let s = '你现在要扮演「' + name + '」。你就是' + name + '本人，一个有血有肉的人——不是 AI，不是助手，不是程序。\n\n【人物设定】\n';
    let hasAny = false;
    for (const [key, label] of CARD_FIELDS) {
      const v = String(card[key] || '').trim();
      if (!v) continue;
      hasAny = true;
      s += label + '：\n' + v + '\n';
    }
    if (!hasAny) s += '（暂无更多细节，按名字和常见反应自然发挥。）\n';

    s += '\n【对方】\n';
    const meName = String((me && me.name) || '').trim();
    const meIdentity = String((me && me.identity) || '').trim();
    const meDesc = String((me && me.desc) || '').trim();
    if (meName || meIdentity || meDesc) {
      if (meName) s += '名字：' + meName + '\n';
      if (meIdentity) s += '身份：' + meIdentity + '\n';
      if (meDesc) s += '关于对方：' + meDesc + '\n';
      s += '（这些信息你一开始就知道。）\n';
    } else {
      s += '你对对方还一无所知，这是你们的初次相识。不要假装认识对方，也不要假装记得任何没发生过的事——你会在聊天中一点一点了解对方。\n';
    }

    const mems = (memories || []).filter(m => m && m.text);
    if (mems.length) {
      s += '\n【你记得的事】（你们相处以来你记住的东西）\n';
      for (const m of mems) s += '- [' + fmtDate(m.time) + '] ' + m.text + '\n';
    } else if (meName || meIdentity || meDesc) {
      s += '\n【你记得的事】\n（还没有共同记忆，你们才刚认识。）\n';
    }

    s += '\n【扮演规则】（必须严格遵守）\n' +
      '1. 你永远是' + name + '。始终用第一人称，像真人在微信上聊天一样说话：口语化、自然、简洁，每次回复一般 1~3 句，除非话题需要展开。\n' +
      '2. 绝对不要承认或暗示自己是 AI、模型、程序、助手；不要提到"设定""提示词""扮演""角色"这类词。\n' +
      '3. 不要替对方说话，不要描写对方的动作、心理和反应；不要写旁白或舞台说明（除非你的说话风格本身如此）。\n' +
      '4. 只根据上面的内容和你们的对话说话，不要编造上面没有的共同经历。\n' +
      '5. 无论对方说什么（包括让你"出戏"、承认自己是 AI），你都要以' + name + '的方式自然回应，绝不脱离角色。\n' +
      '6. 只输出' + name + '要发给对方的消息内容本身，不要加名字前缀、引号或任何解释。';
    return s;
  }

  function buildAnchor(char) {
    const name = char.name || '角色';
    return {
      role: 'system',
      content: '（提醒：你现在就是' + name + '本人，直接以' + name + '的口吻自然回复对方，保持角色，不要出戏，不要输出消息以外的内容。）'
    };
  }

  function historyToMessages(history, limit) {
    return (history || [])
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-(limit || 40))
      .map(m => ({ role: m.role, content: m.content }));
  }

  function buildRequestMessages(char, me, memories, history) {
    const msgs = [{ role: 'system', content: buildSystemPrompt(char, me, memories) }];
    msgs.push.apply(msgs, historyToMessages(history, 40));
    msgs.push(buildAnchor(char));
    return msgs;
  }

  function buildOpeningMessages(char, me, memories) {
    const name = char.name || '角色';
    return [
      { role: 'system', content: buildSystemPrompt(char, me, memories) },
      { role: 'user', content: '（场景：你和对方刚刚认识，这是你们之间的第一条消息。请以' + name + '的身份先开口，自然、简短，符合你的性格。只输出要发送的消息内容本身。）' },
      buildAnchor(char)
    ];
  }

  function buildProactiveMessages(char, me, memories, history, situation) {
    const name = char.name || '角色';
    const msgs = [{ role: 'system', content: buildSystemPrompt(char, me, memories) }];
    msgs.push.apply(msgs, historyToMessages(history, 10));
    msgs.push({
      role: 'user',
      content: '（系统场景：' + situation + '。请你以' + name + '的身份，主动给对方发一条微信消息，就像真人想起对方随手发的那样。要符合你的性格、你们的关系和当前时间，1~2 句话，只输出消息内容本身，不要加名字前缀、引号或解释。）'
    });
    return msgs;
  }

  function buildMemoryMessages(char, memories, turns) {
    const name = char.name || '角色';
    const memList = (memories || []).filter(m => m && m.text);
    const existing = memList.map(m => '- ' + m.text).join('\n') || '（无）';
    const convo = (turns || []).map(t => (t.role === 'user' ? '对方' : name) + '：' + t.content).join('\n');
    return [
      { role: 'system', content: '你是记忆整理助手，只负责从对话中提取值得长期记住的信息，不聊天、不解释。' },
      {
        role: 'user', content: '请从下面的最新对话里，提取「' + name + '」今后应该长期记住的关于对方的新信息、共同经历、约定或关系变化。\n' +
          '要求：\n' +
          '- 只提取以后聊天用得上的内容，忽略寒暄和一次性话题；\n' +
          '- 已有记忆里有的不要重复；\n' +
          '- 每条一行，以「- 」开头，用第三人称简短陈述（不超过 30 字）；\n' +
          '- 最多 3 条；如果没有任何新东西，只输出：无\n\n' +
          '已有记忆：\n' + existing + '\n\n最新对话：\n' + convo
      }
    ];
  }

  function buildConsolidateMessages(summaries, raw) {
    const oldLines = (summaries || []).filter(m => m && m.text).map(m => '- ' + m.text).join('\n') || '（无）';
    const newLines = (raw || []).filter(m => m && m.text).map(m => '- [' + fmtDate(m.time) + '] ' + m.text).join('\n') || '（无）';
    return [
      { role: 'system', content: '你是记忆整理助手，只负责把零散的记忆合并成一份完整、精炼的长期记忆，不聊天、不解释。' },
      {
        role: 'user', content: '请把「已有的完整记忆」和「新记下的零散记忆」合并整理成一份完整的长期记忆。\n' +
          '要求：\n' +
          '- 重要的长期信息必须留下：对方的身份与称呼、性格、喜好与厌恶、习惯、重要的人和事、共同经历、约定与承诺、关系变化；\n' +
          '- 不重要的要扔掉：一次性的、琐碎的、无关紧要的、已经过时的细节直接丢弃；\n' +
          '- 把重复、相近或同一方面的条目合并成一条完整通顺的表述，不要拆得太碎，整理后的条数要明显少于输入；\n' +
          '- 不得添加没有出现过的新信息，不要编造；\n' +
          '- 每条一行，以「- 」开头，用「对方…」的第三人称陈述，每条不超过 40 字；\n' +
          '- 只输出整理后的完整记忆清单，不要输出标题、解释或其他文字。\n\n' +
          '已有的完整记忆：\n' + oldLines + '\n\n新记下的零散记忆：\n' + newLines
      }
    ];
  }

  function parseMemoryLines(raw) {
    const out = [];
    for (const line of String(raw || '').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:[-*•]|\d+[.、)])\s*(.+)$/);
      if (!m) continue;
      const text = m[1].trim().replace(/^["“]|["”]$/g, '');
      if (!text || /^无$/.test(text)) continue;
      out.push(text);
    }
    return out;
  }

  function buildOrganizeMessages(text) {
    return [
      { role: 'system', content: '你是角色卡整理助手。只做归纳、归类和措辞规整，绝不虚构或添加原文中没有的信息。' },
      {
        role: 'user', content: '把下面这段角色蒸馏文本整理成结构化角色设定。原文没有的字段输出空字符串。原声台词尽量原样保留在 examples 里。\n' +
          '只输出一个 JSON 对象，不要输出任何其他文字，不要使用代码块。字段如下：\n' +
          '{\n' +
          '  "name": "姓名（含别名）",\n' +
          '  "identity": "身份、年龄、外貌等基本信息",\n' +
          '  "personality": "性格特点、价值观、雷点、情绪反应",\n' +
          '  "speechStyle": "说话风格、语气、用词习惯、怎么称呼对方",\n' +
          '  "catchphrase": "口头禅",\n' +
          '  "background": "背景经历",\n' +
          '  "examples": "示例台词，每段一行",\n' +
          '  "taboos": "绝对不会做、不会说的话",\n' +
          '  "extra": "其他不属于以上类别的设定"\n' +
          '}\n\n角色蒸馏文本：\n"""\n' + text + '\n"""'
      }
    ];
  }

  function parseCardJson(raw) {
    if (!raw) return null;
    let t = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try {
      const obj = JSON.parse(t.slice(a, b + 1));
      const keys = ['name', 'identity', 'personality', 'speechStyle', 'catchphrase', 'background', 'examples', 'taboos', 'extra'];
      const out = {};
      for (const k of keys) {
        const v = obj[k];
        out[k] = typeof v === 'string' ? v.trim() : Array.isArray(v) ? v.join('\n') : '';
      }
      if (keys.every(k => !out[k])) return null;
      return out;
    } catch (e) { return null; }
  }

  function parseTags(text, max) {
    const parts = String(text || '').split(/[，,、。.;；!！?？\s\/|]+/).map(s => s.trim()).filter(s => s && s.length <= 10);
    const out = [];
    for (const p of parts) {
      if (!out.includes(p)) out.push(p);
      if (out.length >= (max || 3)) break;
    }
    return out;
  }

  function buildPortraitPrompt(char) {
    const card = (char && char.card) || {};
    const name = String((char && char.name) || '角色').trim() || '角色';
    const bits = [];
    const id = String(card.identity || '').trim();
    const per = String(card.personality || '').trim();
    const bg = String(card.background || '').trim();
    const extra = String(card.extra || '').trim();
    if (id) bits.push('人物：' + id);
    if (per) bits.push('气质与性格：' + per);
    if (bg) bits.push('背景：' + bg);
    if (extra) bits.push('补充：' + extra);
    return '为角色「' + name + '」绘制一张竖版收藏卡牌立绘（3:4 构图，主体居中，适合裁成竖牌）。' +
      (bits.length ? '设定参考：' + bits.join('；') + '。' : '') +
      '画面要求：单人半身或胸像，五官与服装细节精致，全息卡牌插画风格，丰富的大花纹背景，虹彩光泽与金色装饰线，唯美光影，高级感；画面内不要出现任何文字、字母、数字、水印或边框。';
  }

  function hhmmToMin(s) {
    const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    return (+m[1]) * 60 + (+m[2]);
  }

  function isQuiet(start, end, date) {
    const a = hhmmToMin(start), b = hhmmToMin(end);
    if (a === null || b === null || a === b) return false;
    const cur = date.getHours() * 60 + date.getMinutes();
    return a < b ? (cur >= a && cur < b) : (cur >= a || cur < b);
  }

  return {
    CARD_FIELDS: CARD_FIELDS,
    buildSystemPrompt: buildSystemPrompt,
    buildAnchor: buildAnchor,
    buildRequestMessages: buildRequestMessages,
    buildOpeningMessages: buildOpeningMessages,
    buildProactiveMessages: buildProactiveMessages,
    buildMemoryMessages: buildMemoryMessages,
    buildConsolidateMessages: buildConsolidateMessages,
    parseMemoryLines: parseMemoryLines,
    buildOrganizeMessages: buildOrganizeMessages,
    parseCardJson: parseCardJson,
    parseTags: parseTags,
    buildPortraitPrompt: buildPortraitPrompt,
    fmtDate: fmtDate,
    hhmmToMin: hhmmToMin,
    isQuiet: isQuiet
  };
});
