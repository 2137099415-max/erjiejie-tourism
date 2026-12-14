/**
 * 天地图「服务端密钥」转发代理
 *
 * 作用：驾车规划接口需要服务端密钥，不能写进前端。
 *       本服务持有密钥，替页面调用接口，前端只与本代理通信。
 *
 * 用法：
 *   node server/tdt-proxy.mjs
 *   （默认 http://127.0.0.1:8787，页面 TDT.proxy 已指向这里）
 *
 * 接口：GET /route?origin=lon,lat&destination=lon,lat
 * 返回：{ ok, path:[{lat,lon}], distance, duration } 或 { ok:false, error }
 */

import http from 'node:http';
import { getWeather, generateItinerary, searchPlace } from './services.mjs';

const TDT_KEY = process.env.TIANDITU_SERVER_KEY || '5c2b4bf9740d3e3a00043722968f62dc';
const PORT = Number(process.env.PORT || 8787);

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

/* 从天地图 XML 里取第一个标签文本 */
function tag(xml, name) {
  const m = new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>').exec(xml);
  return m ? m[1].trim() : '';
}

async function queryDrive(orig, dest) {
  const postStr = JSON.stringify({ orig: orig, dest: dest, style: '0' });
  const api = 'https://api.tianditu.gov.cn/drive'
    + '?postStr=' + encodeURIComponent(postStr)
    + '&type=search&tk=' + TDT_KEY;
  const r = await fetch(api, { signal: AbortSignal.timeout(12000) });
  const xml = await r.text();

  if (xml.includes('IP不匹配')) return { err: 'IP_NOT_ALLOWED' };
  if (/count='0'/.test(xml) || !/<routes/.test(xml)) return { err: 'NO_ROUTE' };

  /* routelatlon 格式为 "lon,lat;lon,lat;..." */
  const raw = tag(xml, 'routelatlon');
  if (!raw) return { err: 'NO_PATH' };

  const path = [];
  for (const seg of raw.split(';')) {
    const p = seg.split(',');
    if (p.length < 2) continue;
    const lon = Number(p[0]), lat = Number(p[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat)) path.push({ lat: lat, lon: lon });
  }
  if (path.length < 2) return { err: 'NO_PATH' };

  /* 天地图 distance 单位是公里，duration 单位是秒 */
  const km = Number(tag(xml, 'distance'));
  const sec = Number(tag(xml, 'duration'));
  const distance = Number.isFinite(km) && km > 0 ? km.toFixed(1) + ' 公里' : '';
  const duration = Number.isFinite(sec) && sec > 0 ? Math.round(sec / 60) + ' 分钟' : '';

  return { path: path, distance: distance, duration: duration };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,OPTIONS',
      'Access-Control-Allow-Headers': 'Accept,Content-Type'
    });
    res.end();
    return;
  }

  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/health') {
    sendJson(res, 200, { ok: true, weather: true, llm: true, poi: true });
    return;
  }

  /* ---- 天气：UAPI（密钥在服务端） ---- */
  if (url.pathname === '/weather') {
    const q = url.searchParams;
    const bool = v => v === 'true' || v === '1';
    const result = await getWeather({
      city: q.get('city') || undefined,
      adcode: q.get('adcode') || undefined,
      extended: bool(q.get('extended')),
      forecast: bool(q.get('forecast')),
      hourly: bool(q.get('hourly')),
      minutely: bool(q.get('minutely')),
      indices: bool(q.get('indices')),
      lang: q.get('lang') || undefined
    });
    sendJson(res, result.ok ? 200 : (result.error === 'NOT_FOUND' ? 404 : 400), result);
    return;
  }

  /* ---- 攻略生成：LLM（密钥在服务端） ---- */
  if (url.pathname === '/itinerary') {
    const q = url.searchParams;
    const origin = (q.get('origin') || '').trim();
    const dest = (q.get('dest') || '').trim();
    const days = Number(q.get('days'));
    const prefsRaw = (q.get('prefs') || '').trim();

    if (!dest || !Number.isInteger(days) || days < 1 || days > 7) {
      sendJson(res, 400, { ok: false, error: 'INVALID_PARAMETER', message: 'dest 必填，days 需为 1-7 的整数' });
      return;
    }
    const prefs = prefsRaw ? prefsRaw.split(/[,，、]/).map(s => s.trim()).filter(Boolean) : ['轻松慢游'];

    const result = await generateItinerary({
      origin: origin || '出发地',
      dest,
      days,
      prefs,
      weatherHint: (q.get('weather') || '').trim()
    });
    sendJson(res, result.ok ? 200 : 502, result);
    return;
  }

  /* ---- 地名搜索：天地图 POI（提升小地点识别率） ---- */
  if (url.pathname === '/search') {
    const kw = (url.searchParams.get('q') || '').trim();
    if (!kw) { sendJson(res, 400, { ok: false, error: 'EMPTY_QUERY' }); return; }
    const near = (url.searchParams.get('near') || '').trim();
    const result = await searchPlace(kw, TDT_KEY, near);
    sendJson(res, result.ok ? 200 : 502, result);
    return;
  }


  /* 瓦片转发：天地图密钥为「服务器端」类型，浏览器直接请求会被拒绝（code 301013），
     因此由代理取回图片再回传给页面。路径形如 /tile/vec/5/12/25.png */
  if (url.pathname.startsWith('/tile/')) {
    const m = /^\/tile\/(vec|cva|img|cia)\/(\d+)\/(\d+)\/(\d+)\.(png|jpg)$/.exec(url.pathname);
    if (!m) { sendJson(res, 400, { ok: false, error: 'bad tile path' }); return; }
    const [, layer, z, x, y] = m;
    const sub = ['0','1','2','3','4','5','6','7'][Number(x) % 8];
    const tileUrl = 'https://t' + sub + '.tianditu.gov.cn/' + layer + '_w/wmts'
      + '?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=' + layer
      + '&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles'
      + '&TILEMATRIX=' + z + '&TILEROW=' + y + '&TILECOL=' + x
      + '&tk=' + TDT_KEY;
    try {
      const r = await fetch(tileUrl, {
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': 'ai-travel-guide-proxy/1.0' }
      });
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !/image/.test(type)) {
        res.writeHead(502, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ ok: false, error: 'tile upstream ' + r.status }));
        return;
      }
      const buf = Buffer.from(await r.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400',
        'Content-Length': buf.length
      });
      res.end(buf);
    } catch (e) {
      res.writeHead(504, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
    }
    return;
  }
  if (url.pathname !== '/route') { sendJson(res, 404, { ok: false, error: 'not found' }); return; }

  const origin = url.searchParams.get('origin');
  const destination = url.searchParams.get('destination');
  const re = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/;
  if (!origin || !destination || !re.test(origin) || !re.test(destination)) {
    sendJson(res, 400, { ok: false, error: 'origin/destination required as "lon,lat"' });
    return;
  }

  try {
    let r = await queryDrive(origin, destination);

    /* 天地图对个别城市对有数据缺陷（如 上海→成都 返回空），
       用途经中点做一次中继请求兜底拼接 */
    if (r.err === 'NO_ROUTE' || r.err === 'NO_PATH') {
      const [olon, olat] = origin.split(',').map(Number);
      const [dlon, dlat] = destination.split(',').map(Number);
      const mid = ((olon + dlon) / 2).toFixed(6) + ',' + ((olat + dlat) / 2).toFixed(6);
      const a = await queryDrive(origin, mid);
      const b = await queryDrive(mid, destination);
      if (a.path && b.path) {
        const path = a.path.concat(b.path);
        const kmA = parseFloat(a.distance) || 0;
        const kmB = parseFloat(b.distance) || 0;
        const minA = parseFloat(a.duration) || 0;
        const minB = parseFloat(b.duration) || 0;
        r = {
          path: path,
          distance: (kmA + kmB) > 0 ? (kmA + kmB).toFixed(1) + ' 公里' : '',
          duration: (minA + minB) > 0 ? Math.round(minA + minB) + ' 分钟' : '',
          via: 'midpoint'
        };
      }
    }

    if (r.err) {
      const msg = r.err === 'IP_NOT_ALLOWED' ? '天地图密钥被 IP 白名单限制，请到控制台解除绑定' : '该线路暂无驾车路径数据';
      sendJson(res, 200, { ok: false, error: msg, code: r.err });
      return;
    }

    /* 抽稀，避免前端一次画上万个点 */
    let thin = r.path;
    if (thin.length > 1500) {
      const step = Math.ceil(thin.length / 1500);
      const out = [];
      for (let i = 0; i < thin.length; i += step) out.push(thin[i]);
      const last = thin[thin.length - 1];
      const tail = out[out.length - 1];
      if (!tail || tail.lat !== last.lat || tail.lon !== last.lon) out.push(last);
      thin = out;
    }

    sendJson(res, 200, { ok: thin.length > 1, path: thin, distance: r.distance, duration: r.duration, via: r.via || '' });
  } catch (e) {
    sendJson(res, 200, { ok: false, error: String((e && e.message) || e) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[tdt-proxy] listening on http://127.0.0.1:${PORT}`);
  console.log('[tdt-proxy] GET /tile/:layer/:z/:x/:y.png  瓦片');
  console.log('[tdt-proxy] GET /route?origin=lon,lat&destination=lon,lat  驾车路线');
  console.log('[tdt-proxy] GET /weather?city=成都&forecast=true&indices=true  天气');
  console.log('[tdt-proxy] GET /itinerary?dest=成都&days=3&prefs=美食探店  攻略生成');
  console.log('[tdt-proxy] GET /search?q=宽窄巷子  地名搜索');
});