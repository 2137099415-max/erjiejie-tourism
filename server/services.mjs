/**
 * 数据服务模块：UAPI 天气 / LLM 攻略生成 / 天地图 POI 搜索
 *
 * 三种能力都需要密钥，因此统一放在服务端，由 tdt-proxy.mjs 调用。
 * 密钥一律从环境变量读取，不在代码中硬编码。
 */

/* ============ 通用：带超时与重试的 JSON 请求 ============ */

/**
 * 发起请求并解析 JSON。
 * @param {string} url
 * @param {object} opts { method, headers, body, timeoutMs, retries }
 * @returns {Promise<{ok:boolean, status:number, data:any, error?:string}>}
 */
async function requestJson(url, opts = {}) {
  const { method = 'GET', headers = {}, body, timeoutMs = 15000, retries = 1 } = opts;
  let lastErr = '';

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { method, headers, body, signal: ctrl.signal });
      const text = await r.text();
      clearTimeout(timer);

      let data = null;
      const ct = r.headers.get('content-type') || '';
      if (ct.includes('json')) {
        try { data = JSON.parse(text); } catch { /* 保持 null，下面按非 JSON 处理 */ }
      }

      // 429 限流：等待后重试一次
      if (r.status === 429 && attempt < retries) {
        const retryAfter = Number(r.headers.get('retry-after')) || 1;
        await new Promise(res => setTimeout(res, retryAfter * 1000));
        lastErr = 'RATE_LIMITED';
        continue;
      }

      if (!r.ok) {
        return {
          ok: false,
          status: r.status,
          data,
          error: (data && (data.code || data.message)) || ('HTTP_' + r.status)
        };
      }
      if (data === null) {
        return { ok: false, status: r.status, data: null, error: 'NON_JSON_RESPONSE' };
      }
      return { ok: true, status: r.status, data };
    } catch (e) {
      clearTimeout(timer);
      lastErr = e && e.name === 'AbortError' ? 'TIMEOUT' : String((e && e.message) || e);
      if (attempt >= retries) {
        return { ok: false, status: 0, data: null, error: lastErr };
      }
    }
  }
  return { ok: false, status: 0, data: null, error: lastErr || 'UNKNOWN' };
}

/* ============ UAPI 天气 ============ */

const UAPI_BASE = 'https://uapis.cn/api/v1';
const UAPI_KEY = process.env.UAPI_KEY || '';

/** 4xx/5xx 错误码到用户可读文案的映射（严格按文档列出的错误码） */
const UAPI_ERRORS = {
  INVALID_PARAMETER: '请求参数无效（adcode 格式或 lang 取值不正确）',
  NOT_FOUND: '未找到该城市的天气数据',
  INTERNAL_SERVER_ERROR: '天气服务内部错误',
  SERVICE_UNAVAILABLE: '天气服务暂时不可用'
};

/**
 * 查询天气。
 * @param {object} p
 * @param {string} [p.city]    城市名，中英文均可
 * @param {string} [p.adcode]  行政区划代码，优先级高于 city
 * @param {boolean} [p.extended]
 * @param {boolean} [p.forecast]
 * @param {boolean} [p.hourly]
 * @param {boolean} [p.minutely]
 * @param {boolean} [p.indices]
 * @param {'zh'|'en'} [p.lang]
 */
async function getWeather(p = {}) {
  if (!UAPI_KEY) {
    return { ok: false, error: 'NO_KEY', message: '未配置 UAPI_KEY 环境变量' };
  }

  // 参数校验
  if (p.adcode != null && !/^\d{6}$/.test(String(p.adcode))) {
    return { ok: false, error: 'INVALID_PARAMETER', message: 'adcode 需为 6 位数字' };
  }
  if (p.lang != null && p.lang !== 'zh' && p.lang !== 'en') {
    return { ok: false, error: 'INVALID_PARAMETER', message: 'lang 仅支持 zh 或 en' };
  }
  if ((p.city == null || p.city === '') && (p.adcode == null || p.adcode === '')) {
    // 允许都不传，走 IP 自动定位；但若传了空字符串则视为无效
  }

  const qs = new URLSearchParams();
  if (p.adcode) qs.set('adcode', String(p.adcode));
  else if (p.city) qs.set('city', String(p.city));
  if (p.extended) qs.set('extended', 'true');
  if (p.forecast) qs.set('forecast', 'true');
  if (p.hourly) qs.set('hourly', 'true');
  if (p.minutely) qs.set('minutely', 'true');
  if (p.indices) qs.set('indices', 'true');
  if (p.lang) qs.set('lang', p.lang);

  const url = UAPI_BASE + '/misc/weather' + (qs.toString() ? '?' + qs.toString() : '');

  const r = await requestJson(url, {
    headers: { Authorization: 'Bearer ' + UAPI_KEY, Accept: 'application/json' },
    timeoutMs: 15000,
    retries: 1
  });

  if (!r.ok) {
    const code = (r.data && r.data.code) || r.error;
    return {
      ok: false,
      error: code,
      message: UAPI_ERRORS[code] || (r.data && r.data.message) || ('天气请求失败：' + r.error)
    };
  }
  return { ok: true, data: r.data };
}

/* ============ LLM 攻略生成 ============ */

const LLM_BASE = process.env.LLM_BASE_URL || 'http://127.0.0.1:3425/v1';
const LLM_KEY = process.env.LLM_API_KEY || '';
const LLM_MODEL = process.env.LLM_MODEL || 'workbuddy/deepseek-v4.1-flash';

const PREF_NAMES = ['美食探店', '自然风光', '人文历史', '轻松慢游', '小众打卡', '亲子友好'];

/** 把偏好翻译成具体的安排策略，避免"选了美食就全是餐厅" */
function prefStrategy(prefs) {
  const map = {
    '美食探店': '每 1-2 餐安排本地特色馆子（早/午/晚任选，不要每餐都排餐厅）；优先老字号、苍蝇馆子、本地人常去的店',
    '自然风光': '每天至少安排 1 处公园、山水、湖景或郊野；优先日出日落观景点',
    '人文历史': '每天至少安排 1 处博物馆、古迹、寺庙或历史街区；注意周一闭馆',
    '轻松慢游': '每天景点不超过 2 处，留出休息与咖啡时间，避免跨区奔波',
    '小众打卡': '穿插 1 处非大众景点或社区街区，避开最拥挤的时段',
    '亲子友好': '优先动物园、科技馆、乐园、浅水沙滩；控制单段步行距离，安排午休'
  };
  return prefs.map(p => '- ' + p + '：' + (map[p] || '按常规安排')).join('\n');
}

/** 构造行程生成提示词，要求输出严格 JSON */
function buildItineraryPrompt({ origin, dest, days, prefs, weatherHint }) {
  const isMultiDay = days >= 3;
  return `你是资深旅行规划师，为下面的行程输出一份可以直接照着走的攻略。

出发地：${origin}
目的地：${dest}
天数：${days} 天
用户偏好：${prefs.join('、')}
${weatherHint ? '当地天气：' + weatherHint + '（请据此调整室内外安排，雨天优先室内）' : ''}

【最重要的规则】每天的行程必须是"游玩 + 吃饭"的组合，绝不能整天只排餐厅：
1. 上午、下午两个时段安排**景点、博物馆、公园、街区或体验类活动**（这是行程主体）。
2. 只有"晚餐"时段安排餐厅；如当天有特色早餐或小吃，可并入上午的游玩点说明，不要单独占满整个时段。
3. ${days} 天里，至少要有 ${Math.max(2, days)} 个不同的景点/游玩地点，且不重复。
4. 允许每个时段用一句话补充"顺路吃什么"，但主体仍必须是游玩内容。

【偏好落地方式】
${prefStrategy(prefs)}

【其余要求】
5. 每个地点必须是 ${dest} 真实存在的地方，给出所在区县与街道地址。
6. tip 控制在 60 字以内，写清开放时间、门票、交通方式或避坑要点中最关键的一条。
7. 严禁"历史街区漫步""地道小吃街""根据地图规划"这类空泛表述。
8. 第 1 天上午安排抵达与入住（说明从 ${origin} 怎么来）；最后一天晚上安排返程。
9. ${isMultiDay ? '注意节奏：景点按地理位置就近组合，不要同一天东奔西跑。' : '天数少，优先安排最具代表性的一两处景点。'}
10. 不要编造不存在的店名或景点。

只输出 JSON，不要任何解释文字或代码块标记。格式：
{
  "days": [
    {
      "theme": "当天主题（12字以内）",
      "slots": [
        { "time": "上午", "name": "景点或活动名", "area": "区县", "addr": "具体地址", "tip": "实用提示" },
        { "time": "下午", "name": "景点或活动名", "area": "区县", "addr": "具体地址", "tip": "实用提示" },
        { "time": "晚上", "name": "餐厅名", "area": "区县", "addr": "具体地址", "tip": "招牌菜与排队提示" }
      ]
    }
  ]
}
days 数组长度必须正好是 ${days}。`;
}

/** 从模型回复中稳健地提取 JSON */
function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const a = s.indexOf('{');
  if (a < 0) return null;

  let body = s.slice(a);
  const b = body.lastIndexOf('}');
  if (b > 0) body = body.slice(0, b + 1);

  try { return JSON.parse(body); } catch { /* 下面尝试修复截断 */ }

  /* 输出被截断时，尽量补全到最后一个完整的 day 对象 */
  const daysIdx = body.indexOf('"days"');
  if (daysIdx < 0) return null;
  const arrStart = body.indexOf('[', daysIdx);
  if (arrStart < 0) return null;

  const items = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = arrStart + 1; i < body.length; i++) {
    const ch = body[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (ch === '{') { if (depth === 0) start = i; depth++; }
    else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try { items.push(JSON.parse(body.slice(start, i + 1))); } catch { /* 跳过坏项 */ }
        start = -1;
      }
    }
  }
  if (!items.length) return null;
  return { days: items };
}

/** 校验并规范化 LLM 返回的行程结构 */
function normalizeItinerary(obj, days) {
  if (!obj || !Array.isArray(obj.days) || obj.days.length === 0) return null;
  const out = [];
  for (let i = 0; i < obj.days.length && i < days; i++) {
    const d = obj.days[i];
    if (!d || !Array.isArray(d.slots)) continue;
    const slots = [];
    for (const s of d.slots.slice(0, 3)) {
      if (!s) continue;
      const time = String(s.time || '').trim();
      const name = String(s.name || '').trim();
      const txt = String(s.text || '').trim();
      if (!time || (!name && !txt)) continue;
      slots.push({
        time,
        ...(name ? { name } : {}),
        ...(txt && !name ? { text: txt } : {}),
        ...(s.area ? { area: String(s.area).trim() } : {}),
        ...(s.addr ? { addr: String(s.addr).trim() } : {}),
        ...(s.tip ? { tip: String(s.tip).trim() } : {})
      });
    }
    if (slots.length === 0) continue;
    out.push({ day: i + 1, theme: String(d.theme || ('第 ' + (i + 1) + ' 天')).trim(), slots });
  }
  return out.length ? out : null;
}

/**
 * 调用 LLM 生成行程。
 * @returns {Promise<{ok:boolean, days?:Array, error?:string}>}
 */
/* 判断一条记录是不是餐饮场所（用于校验"整天只排餐厅"） */
const FOOD_RE = /餐厅|饭店|火锅|面馆|小吃|粉|饺|串串|酒家|酒楼|食府|茶餐厅|烧烤|饭庄|馆子|米线|卤|抄手|锅盔|茶社|咖啡|甜品|冰粉|烧烤|食堂|餐吧|小馆/;
/* 判断是不是游玩类地点 */
const SPOT_RE = /公园|博物馆|博物院|美术馆|纪念馆|展览馆|景区|古镇|古城|寺|庙|宫|塔|湖|山|江|河|街|巷|广场|乐园|动物园|植物园|书院|遗址|缆车|索道|步道|湿地|塔|观景|中心|剧场|剧院|艺术|文化|村|桥/;

function classifySlot(s) {
  const text = (s.name || '') + ' ' + (s.tip || '');
  if (s.time === '晚上' && FOOD_RE.test(s.name || '')) return 'food';
  if (FOOD_RE.test(s.name || '')) return 'food';
  if (SPOT_RE.test(s.name || '')) return 'spot';
  return 'other';
}

/**
 * 校验行程质量：不能整天全是餐厅。
 * @returns {{ok:boolean, reason?:string, stats:object}}
 */
function validateItinerary(days) {
  if (!days || !days.length) return { ok: false, reason: '空行程', stats: {} };

  let total = 0, food = 0, spot = 0;
  const names = new Set();
  for (const d of days) {
    for (const s of d.slots) {
      total++;
      if (s.name) names.add(s.name);
      const k = classifySlot(s);
      if (k === 'food') food++;
      else if (k === 'spot') spot++;
    }
  }

  const stats = { total, food, spot, unique: names.size, days: days.length };

  /* 硬性要求：游玩类地点至少占三分之一，且不少于 2 处 */
  if (spot < 2) return { ok: false, reason: '游玩景点不足（仅 ' + spot + ' 处，几乎全是餐厅）', stats };
  /* 第 1 天上午允许是"抵达+入住"，其余上午/下午必须是景点 */
  let weakMorning = 0;
  for (const d of days) {
    for (const s of d.slots) {
      if (s.time !== '上午') continue;
      if (d.day === 1) continue;
      if (classifySlot(s) !== 'spot') weakMorning++;
    }
  }
  if (weakMorning >= 2) return { ok: false, reason: '多个上午没有安排景点', stats };
  if (names.size < Math.min(6, total)) return { ok: false, reason: '地点重复过多', stats };

  return { ok: true, stats };
}

/** 调用一次模型并解析 */
async function callLLM(prompt) {
  const r = await requestJson(LLM_BASE.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + LLM_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [
        { role: 'system', content: '你是专业旅行规划师，只输出合法 JSON，不输出任何其他内容。' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.6,
      max_tokens: 8192,
      stream: false
    }),
    timeoutMs: 100000,
    retries: 0
  });

  if (!r.ok) return { ok: false, error: r.error, message: 'LLM 请求失败：' + r.error };

  const content = r.data && r.data.choices && r.data.choices[0] &&
    r.data.choices[0].message && r.data.choices[0].message.content;
  const parsed = extractJson(content);
  return { ok: true, days: normalizeItinerary(parsed, 7) };
}

/**
 * 生成行程：带质量校验与重试。
 * 若第一次结果"全是餐厅"，会让模型重排一次。
 */
async function generateItinerary(params) {
  if (!LLM_KEY) {
    return { ok: false, error: 'NO_KEY', message: '未配置 LLM_API_KEY 环境变量' };
  }

  const basePrompt = buildItineraryPrompt(params);
  let lastErr = '';
  let lastStats = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let prompt = basePrompt;
    if (attempt === 1) {
      prompt += '\n\n【上一次的问题】上一版行程几乎全是餐厅，不符合要求。请重新生成：'
        + '上午和下午必须是景点/博物馆/公园/街区等游玩地点，只有晚上（或一餐）是餐厅。';
    } else if (attempt === 2) {
      prompt += '\n\n【强制要求】请严格按下列结构输出：第1天上午=抵达+一个景点，下午=一个景点，晚上=餐厅；'
        + '其余每天上午=一个景点，下午=一个景点，晚上=餐厅。景点必须是' + params.dest + '有名的真实地点。';
    }

    const r = await callLLM(prompt);
    if (!r.ok) {
      lastErr = r.message || r.error;
      continue;
    }
    if (!r.days || !r.days.length) {
      lastErr = 'BAD_JSON';
      continue;
    }

    const trimmed = r.days.slice(0, params.days);
    const v = validateItinerary(trimmed);
    lastStats = v.stats;
    if (v.ok) {
      return { ok: true, days: trimmed, stats: v.stats, attempts: attempt + 1 };
    }
    lastErr = v.reason || '质量校验未通过';
  }

  return {
    ok: false,
    error: 'QUALITY',
    message: '生成内容质量不达标：' + lastErr,
    stats: lastStats
  };
}

/* ============ 天地图 POI 搜索（地名识别增强） ============ */

const TDT_SEARCH_URL = 'https://api.tianditu.gov.cn/v2/search';

/* 常用区域的搜索范围（minLon,minLat,maxLon,maxLat）。
   天地图 POI 搜索若不限定范围，会优先返回全国同名的小商铺，
   限定到省份范围后才能命中真正的地标。 */
const REGION_BOUNDS = {
  '北京': '115.4,39.4,117.5,41.1',
  '天津': '116.7,38.5,118.1,40.3',
  '上海': '120.8,30.6,122.2,31.9',
  '重庆': '105.2,28.1,110.2,32.3',
  '河北': '113.4,36.0,119.9,42.7',
  '山西': '110.2,34.5,114.6,40.8',
  '辽宁': '118.8,38.7,125.8,43.5',
  '吉林': '121.6,40.8,131.3,46.4',
  '黑龙江': '121.1,43.4,135.1,53.7',
  '江苏': '116.3,30.7,121.9,35.2',
  '浙江': '118.0,27.0,123.2,31.4',
  '安徽': '114.8,29.3,119.7,34.7',
  '福建': '115.8,23.5,120.7,28.4',
  '江西': '113.5,24.4,118.5,30.1',
  '山东': '114.8,34.3,122.8,38.5',
  '河南': '110.3,31.3,116.7,36.4',
  '湖北': '108.3,29.0,116.2,33.3',
  '湖南': '108.7,24.6,114.3,30.1',
  '广东': '109.7,20.2,117.3,25.6',
  '广西': '104.4,20.8,112.1,26.4',
  '海南': '108.6,18.1,111.1,20.2',
  '四川': '97.3,26.0,108.6,34.4',
  '贵州': '103.6,24.6,109.6,29.2',
  '云南': '97.5,21.1,106.2,29.3',
  '西藏': '78.3,26.8,99.2,36.5',
  '陕西': '105.5,31.7,111.3,39.6',
  '甘肃': '92.3,32.5,108.7,42.8',
  '青海': '89.3,31.6,103.1,39.3',
  '宁夏': '104.2,35.2,107.7,39.4',
  '新疆': '73.4,34.2,96.4,49.2',
  '内蒙古': '97.1,37.4,126.1,53.4',
  '香港': '113.8,22.1,114.5,22.6',
  '澳门': '113.5,22.1,113.6,22.3',
  '台湾': '119.3,21.8,122.1,25.4'
};

/* 城市名 → 所在省份（用于给搜索加范围约束） */
const CITY_PROVINCE = {
  '成都': '四川', '绵阳': '四川', '乐山': '四川', '宜宾': '四川', '泸州': '四川', '南充': '四川', '甘孜': '四川', '阿坝': '四川',
  '杭州': '浙江', '宁波': '浙江', '温州': '浙江', '绍兴': '浙江', '嘉兴': '浙江', '金华': '浙江', '湖州': '浙江', '舟山': '浙江', '丽水': '浙江', '台州': '浙江', '衢州': '浙江',
  '南京': '江苏', '苏州': '江苏', '无锡': '江苏', '常州': '江苏', '扬州': '江苏', '镇江': '江苏', '南通': '江苏', '徐州': '江苏', '泰州': '江苏', '盐城': '江苏',
  '广州': '广东', '深圳': '广东', '珠海': '广东', '佛山': '广东', '东莞': '广东', '中山': '广东', '惠州': '广东', '汕头': '广东',
  '西安': '陕西', '咸阳': '陕西', '宝鸡': '陕西', '延安': '陕西', '榆林': '陕西',
  '武汉': '湖北', '宜昌': '湖北', '襄阳': '湖北', '恩施': '湖北',
  '长沙': '湖南', '张家界': '湖南', '湘西': '湖南', '凤凰': '湖南', '岳阳': '湖南', '衡阳': '湖南',
  '昆明': '云南', '大理': '云南', '丽江': '云南', '西双版纳': '云南', '香格里拉': '云南', '迪庆': '云南', '腾冲': '云南', '普洱': '云南',
  '贵阳': '贵州', '黔东南': '贵州', '安顺': '贵州', '遵义': '贵州',
  '南宁': '广西', '桂林': '广西', '阳朔': '广西', '北海': '广西', '柳州': '广西',
  '福州': '福建', '厦门': '福建', '泉州': '福建', '武夷山': '福建', '漳州': '福建',
  '济南': '山东', '青岛': '山东', '烟台': '山东', '威海': '山东', '泰安': '山东', '曲阜': '山东', '淄博': '山东',
  '郑州': '河南', '洛阳': '河南', '开封': '河南', '少林': '河南',
  '合肥': '安徽', '黄山': '安徽', '宏村': '安徽', '西递': '安徽', '池州': '安徽',
  '南昌': '江西', '景德镇': '江西', '婺源': '江西', '九江': '江西', '赣州': '江西',
  '沈阳': '辽宁', '大连': '辽宁', '丹东': '辽宁',
  '哈尔滨': '黑龙江', '漠河': '黑龙江', '齐齐哈尔': '黑龙江',
  '长春': '吉林', '延吉': '吉林', '长白山': '吉林',
  '石家庄': '河北', '承德': '河北', '秦皇岛': '河北', '张家口': '河北',
  '太原': '山西', '大同': '山西', '平遥': '山西', '五台山': '山西', '晋中': '山西',
  '呼和浩特': '内蒙古', '呼伦贝尔': '内蒙古', '鄂尔多斯': '内蒙古', '阿拉善': '内蒙古',
  '兰州': '甘肃', '敦煌': '甘肃', '嘉峪关': '甘肃', '张掖': '甘肃',
  '西宁': '青海', '青海湖': '青海', '茶卡': '青海', '海西': '青海',
  '银川': '宁夏', '中卫': '宁夏',
  '拉萨': '西藏', '林芝': '西藏', '日喀则': '西藏', '纳木错': '西藏', '阿里': '西藏',
  '乌鲁木齐': '新疆', '喀什': '新疆', '伊犁': '新疆', '喀纳斯': '新疆', '吐鲁番': '新疆',
  '海口': '海南', '三亚': '海南', '三沙': '海南'
};

/* 城市中心点（lon,lat），用于把 POI 搜索限定在城市周边，
   避免命中其他省市的同名小地名（如"周庄"命中淮安乡镇） */
const CITY_CENTER = {
  '成都': [104.07, 30.57], '绵阳': [104.68, 31.47], '乐山': [103.77, 29.55], '宜宾': [104.64, 28.75], '都江堰': [103.62, 31.00],
  '杭州': [120.16, 30.27], '宁波': [121.55, 29.87], '温州': [120.70, 28.00], '绍兴': [120.58, 30.03], '嘉兴': [120.75, 30.75],
  '湖州': [120.09, 30.89], '舟山': [122.21, 29.99], '金华': [119.65, 29.08], '丽水': [119.92, 28.45], '台州': [121.42, 28.66],
  '南京': [118.80, 32.06], '苏州': [120.62, 31.32], '无锡': [120.31, 31.49], '常州': [119.97, 31.81], '扬州': [119.42, 32.39],
  '镇江': [119.45, 32.20], '南通': [120.86, 32.01], '徐州': [117.28, 34.21], '泰州': [119.92, 32.48],
  '广州': [113.26, 23.13], '深圳': [114.06, 22.55], '珠海': [113.58, 22.27], '佛山': [113.12, 23.02], '东莞': [113.75, 23.05],
  '中山': [113.39, 22.52], '惠州': [114.41, 23.11], '汕头': [116.68, 23.35],
  '西安': [108.94, 34.34], '咸阳': [108.71, 34.33], '宝鸡': [107.14, 34.36], '延安': [109.49, 36.60], '榆林': [109.73, 38.29],
  '武汉': [114.31, 30.59], '宜昌': [111.29, 30.69], '襄阳': [112.14, 32.04], '恩施': [109.49, 30.27],
  '长沙': [112.94, 28.23], '张家界': [110.48, 29.13], '湘西': [109.74, 28.31], '凤凰': [109.60, 27.95], '岳阳': [113.13, 29.36],
  '昆明': [102.72, 25.04], '大理': [100.23, 25.60], '丽江': [100.23, 26.86], '西双版纳': [100.80, 22.01],
  '香格里拉': [99.71, 27.83], '迪庆': [99.71, 27.83], '腾冲': [98.49, 25.02], '普洱': [100.97, 22.78],
  '贵阳': [106.63, 26.65], '黔东南': [107.98, 26.58], '安顺': [105.93, 26.25], '遵义': [106.93, 27.73],
  '南宁': [108.37, 22.82], '桂林': [110.29, 25.27], '阳朔': [110.50, 24.78], '北海': [109.12, 21.48], '柳州': [109.42, 24.33],
  '福州': [119.30, 26.07], '厦门': [118.09, 24.48], '泉州': [118.59, 24.91], '武夷山': [118.04, 27.76], '漳州': [117.65, 24.51],
  '济南': [117.00, 36.65], '青岛': [120.38, 36.07], '烟台': [121.39, 37.54], '威海': [122.12, 37.51],
  '泰安': [117.09, 36.20], '曲阜': [116.99, 35.58], '淄博': [118.05, 36.81],
  '郑州': [113.63, 34.75], '洛阳': [112.45, 34.62], '开封': [114.31, 34.80], '登封': [113.05, 34.46],
  '合肥': [117.23, 31.82], '黄山': [118.34, 29.71], '宏村': [117.99, 30.00], '西递': [117.99, 29.90], '池州': [117.49, 30.66],
  '南昌': [115.86, 28.68], '景德镇': [117.18, 29.27], '婺源': [117.86, 29.25], '九江': [115.99, 29.71],
  '沈阳': [123.43, 41.80], '大连': [121.61, 38.91], '丹东': [124.38, 40.13],
  '哈尔滨': [126.53, 45.80], '漠河': [122.54, 52.97], '齐齐哈尔': [123.92, 47.35],
  '长春': [125.32, 43.82], '延吉': [129.51, 42.91], '长白山': [128.06, 42.03],
  '石家庄': [114.51, 38.04], '承德': [117.96, 40.99], '秦皇岛': [119.60, 39.94], '张家口': [114.89, 40.77],
  '太原': [112.55, 37.87], '大同': [113.30, 40.08], '平遥': [112.18, 37.19], '五台山': [113.59, 39.00], '晋中': [112.75, 37.69],
  '呼和浩特': [111.75, 40.84], '呼伦贝尔': [119.77, 49.21], '鄂尔多斯': [109.78, 39.61], '阿拉善': [105.73, 38.85],
  '兰州': [103.83, 36.06], '敦煌': [94.66, 40.14], '嘉峪关': [98.29, 39.77], '张掖': [100.45, 38.93],
  '西宁': [101.78, 36.62], '茶卡': [99.08, 36.78], '海西': [97.37, 37.37],
  '银川': [106.23, 38.49], '中卫': [105.19, 37.51],
  '拉萨': [91.13, 29.65], '林芝': [94.36, 29.65], '日喀则': [88.89, 29.27], '纳木错': [90.60, 30.72],
  '乌鲁木齐': [87.62, 43.79], '喀什': [75.99, 39.47], '伊犁': [81.32, 43.92], '喀纳斯': [87.03, 48.71], '吐鲁番': [89.19, 42.95],
  '海口': [110.20, 20.04], '三亚': [109.51, 18.25],
  '北京': [116.40, 39.90], '天津': [117.20, 39.13], '上海': [121.47, 31.23], '重庆': [106.55, 29.56]
};

/** 依据地名推断搜索范围：优先用城市中心 ± 0.9°，回退到省份范围 */
function boundFor(city) {
  if (!city) return null;
  const s = String(city).replace(/[市省区县]$/, '');

  // 1) 城市中心
  const ctr = CITY_CENTER[s] || CITY_CENTER[String(city)];
  if (ctr) {
    const pad = 0.9;
    return (ctr[0] - pad).toFixed(3) + ',' + (ctr[1] - pad).toFixed(3) + ','
         + (ctr[0] + pad).toFixed(3) + ',' + (ctr[1] + pad).toFixed(3);
  }
  // 2) 省份
  if (REGION_BOUNDS[s]) return REGION_BOUNDS[s];
  const prov = CITY_PROVINCE[s];
  if (prov && REGION_BOUNDS[prov]) return REGION_BOUNDS[prov];
  for (const k of Object.keys(REGION_BOUNDS)) {
    if (s.indexOf(k) >= 0) return REGION_BOUNDS[k];
  }
  return null;
}

/**
 * 搜索地点（多范围策略）。
 * 1) 若给了 near 且能推断范围，先在范围内搜；
 * 2) 否则全国搜，并按"结果是否在地级市/景区级别"过滤掉同名小商铺。
 *
 * @param {string} keyword 关键词
 * @param {string} tdtKey  天地图密钥
 * @param {string} [near]  出发地（用于给目的地限定范围）
 */
async function searchPlace(keyword, tdtKey, near) {
  if (!tdtKey) return { ok: false, error: 'NO_KEY' };
  const kw = String(keyword || '').trim();
  if (!kw) return { ok: false, error: 'EMPTY' };

  async function query(bounds) {
    const postStr = JSON.stringify({
      keyWord: kw,
      level: 12,
      mapBound: bounds,
      queryType: 1,
      start: 0,
      count: 12
    });
    const url = TDT_SEARCH_URL + '?postStr=' + encodeURIComponent(postStr) + '&type=query&tk=' + tdtKey;
    const r = await requestJson(url, { timeoutMs: 12000, retries: 1 });
    if (!r.ok) return [];
    const pois = (r.data && r.data.pois) || [];
    return pois.map(p => {
      const lonlat = String(p.lonlat || '').split(',');
      return {
        name: String(p.name || '').trim(),
        address: String(p.address || '').trim(),
        lon: Number(lonlat[0]),
        lat: Number(lonlat[1]),
        province: String(p.province || '').trim(),
        city: String(p.city || '').trim(),
        county: String(p.county || '').trim(),
        type: String(p.poiType || '')
      };
    }).filter(p => p.name && Number.isFinite(p.lon) && Number.isFinite(p.lat));
  }

  /* 打分：名称精确 > 前缀；有省市信息 > 只有区县；地址含"省/市"更可信 */
  function score(p) {
    let s = 0;
    if (p.name === kw) s += 100;
    else if (p.name.indexOf(kw) === 0) s += 60;
    else if (p.name.indexOf(kw) >= 0) s += 30;

    /* 行政区/地标特征加分 */
    if (/风景区|景区|公园|古镇|古城|博物馆|寺庙|遗址|步行街|广场|大道|路$/.test(p.name)) s += 45;
    if (p.province) s += 20;
    if (p.city) s += 15;
    if (p.county) s += 5;
    if (/省|市|自治区/.test(p.address)) s += 15;

    /* 乡镇/村级同名点降分：常是其他地区的同名小地名 */
    if (/镇|村|乡/.test(p.address) && p.name.length <= 4) s -= 40;
    if (/商铺|门市|店$|路\d|号/.test(p.name)) s -= 25;

    return s;
  }

  const candidates = [];

  /* 策略：先用局部范围（near 推断）搜索，命中的视为高可信；
     再补一轮全国搜索作为兜底，但全国结果只保留带省市信息的地标类条目。 */
  const nearBounds = boundFor(near);
  let localHit = false;
  if (nearBounds) {
    const list = await query(nearBounds);
    if (list.length) localHit = true;
    list.forEach(p => { p._inNear = true; candidates.push(p); });
  }

  const national = await query('73,3,136,54');
  national.forEach(p => {
    if (candidates.some(q => q.lon === p.lon && q.lat === p.lat)) return;
    /* 全国结果中，只有带省市信息、或含地标关键词的才纳入 */
    if (p.province || p.city || /风景|景区|公园|古镇|古城|博物馆|遗址/.test(p.name)) {
      candidates.push(p);
    }
  });


  if (!candidates.length) return { ok: true, pois: [] };

  candidates.sort((a, b) => {
    /* 同分时，优先有出发地约束的 */
    const sb = score(b) + (b._inNear ? 5 : 0);
    const sa = score(a) + (a._inNear ? 5 : 0);
    return sb - sa;
  });

  /* 过滤：若最优候选没有省市信息且名称很短，视为小商铺排除 */
  /* 只保留看起来像地标/行政区的结果：有省市信息，或名称较长，或属于景区类 */
  const filtered = candidates.filter(p =>
    (p.province || p.city) || p.name.length >= 4 || /风景|景区|公园|古镇|古城|湖|山|寺|塔|宫|陵|馆/.test(p.name)
  );
  const final = filtered.length ? filtered : candidates;

  return { ok: true, pois: final.slice(0, 10) };
}

export { getWeather, generateItinerary, searchPlace, requestJson };