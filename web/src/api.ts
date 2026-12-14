import type {
  ItineraryResponse,
  RouteResponse,
  SearchResponse,
  WeatherResponse,
} from './types';

/**
 * 后端地址：开发时走 Vite 代理（相对路径即可），
 * 生产由同域静态托管，也用相对路径。
 */
const BASE = '';

/** 带超时的 fetch，返回 JSON */
async function getJson<T>(url: string, timeoutMs = 30000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error('返回内容不是合法 JSON');
    }
  } finally {
    clearTimeout(timer);
  }
}

/** 查询天气（UAPI，经后端） */
export function fetchWeather(city: string): Promise<WeatherResponse> {
  const qs = new URLSearchParams({
    city,
    forecast: 'true',
    extended: 'true',
    indices: 'true',
    lang: 'zh',
  });
  return getJson<WeatherResponse>(`/weather?${qs}`, 25000);
}

/** 搜索地名（天地图 POI，经后端） */
export function searchPlace(keyword: string, near?: string): Promise<SearchResponse> {
  const qs = new URLSearchParams({ q: keyword });
  if (near) qs.set('near', near);
  return getJson<SearchResponse>(`/search?${qs}`, 20000);
}

/** 驾车路线 */
export function fetchRoute(
  origin: { lon: number; lat: number },
  destination: { lon: number; lat: number }
): Promise<RouteResponse> {
  const qs = new URLSearchParams({
    origin: `${origin.lon},${origin.lat}`,
    destination: `${destination.lon},${destination.lat}`,
  });
  return getJson<RouteResponse>(`/route?${qs}`, 45000);
}

/** 生成行程（LLM，经后端） */
export function fetchItinerary(params: {
  origin: string;
  dest: string;
  days: number;
  prefs: string[];
  weather?: string;
}): Promise<ItineraryResponse> {
  const qs = new URLSearchParams({
    dest: params.dest,
    origin: params.origin,
    days: String(params.days),
    prefs: params.prefs.join(','),
  });
  if (params.weather) qs.set('weather', params.weather);
  // 生成较慢，给足时间
  return getJson<ItineraryResponse>(`/itinerary?${qs}`, 240000);
}

/** 瓦片地址（交给 Leaflet 直接引用） */
export function tileUrl(layer: 'vec' | 'cva'): string {
  return `${BASE}/tile/${layer}/{z}/{x}/{y}.png`;
}