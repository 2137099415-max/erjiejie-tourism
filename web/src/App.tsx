import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchItinerary, fetchRoute, fetchWeather, searchPlace } from './api';
import { Aurora } from './effects/Aurora';
import { BlurText } from './effects/BlurText';
import { CountUp } from './effects/CountUp';
import { MagneticButton } from './effects/MagneticButton';
import { Reveal } from './effects/Reveal';
import { SpotlightCard } from './effects/SpotlightCard';
import { ItineraryList } from './ItineraryList';
import { MapView } from './MapView';
import { WeatherCard } from './WeatherCard';
import { PLACES, normalizeName, resolvePlace, typeLabel, weatherCityOf } from './places';
import type { Day, Place, RouteResponse, ViewName, WeatherData } from './types';

const PREFS = ['美食探店', '自然风光', '人文历史', '轻松慢游', '小众打卡', '亲子友好'];

type ResolveState = { place: Place | null; status: 'idle' | 'searching' | 'ok' | 'fail'; message: string };
const IDLE: ResolveState = { place: null, status: 'idle', message: '' };

export default function App() {
  const [view, setView] = useState<ViewName>('home');

  const [originInput, setOriginInput] = useState('上海');
  const [destInput, setDestInput] = useState('大理');
  const [days, setDays] = useState(3);
  const [prefs, setPrefs] = useState<string[]>(['美食探店']);

  const [originState, setOriginState] = useState<ResolveState>(IDLE);
  const [destState, setDestState] = useState<ResolveState>(IDLE);

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');

  const [itinerary, setItinerary] = useState<Day[]>([]);
  const [itineraryNote, setItineraryNote] = useState('');
  const [route, setRoute] = useState<RouteResponse | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherFailed, setWeatherFailed] = useState(false);
  const [toast, setToast] = useState('');
  const [mapStatus, setMapStatus] = useState<'ok' | 'fallback'>('ok');

  const toastShow = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  }, []);

  const resolve = useCallback(async (raw: string, near?: string): Promise<ResolveState> => {
    const val = normalizeName(raw);
    if (!val) return IDLE;

    const local = resolvePlace(val);
    if (local) {
      return { place: local, status: 'ok', message: `已识别：${local.name}（中国境内 · ${typeLabel(local)}）` };
    }
    try {
      const res = await searchPlace(val, near);
      const poi = res.pois?.[0];
      if (poi) {
        const place: Place = { name: poi.name, lon: poi.lon, lat: poi.lat, type: 'scenic', online: true, address: poi.address };
        return { place, status: 'ok', message: `已识别：${poi.name}${poi.address ? `（${poi.address}）` : '（在线检索）'}` };
      }
      return { place: null, status: 'fail', message: `未识别到中国境内的「${val}」，请检查后重试` };
    } catch {
      return { place: null, status: 'fail', message: `未识别到中国境内的「${val}」，请检查后重试` };
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!normalizeName(originInput)) return setOriginState(IDLE);
      setOriginState(await resolve(originInput));
    }, 350);
    return () => clearTimeout(t);
  }, [originInput, resolve]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!normalizeName(destInput)) return setDestState(IDLE);
      setDestState(await resolve(destInput, normalizeName(originInput)));
    }, 350);
    return () => clearTimeout(t);
  }, [destInput, originInput, resolve]);

  const togglePref = (p: string) => setPrefs((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  /** 加载所选目的地的天气与路线；进入结果页或切换目的地时自动调用 */
  const loadWeatherAndRoute = useCallback(async (origin: Place | null, dest: Place | null) => {
    if (!dest) return;

    setWeatherLoading(true);
    setWeatherFailed(false);

    const tasks: Array<Promise<unknown>> = [fetchWeather(weatherCityOf(dest))];
    if (origin) tasks.push(fetchRoute(origin, dest));

    const results = await Promise.allSettled(tasks);

    const w = results[0];
    if (w.status === 'fulfilled' && w.value && (w.value as { ok?: boolean }).ok) {
      setWeather((w.value as { data?: WeatherData }).data ?? null);
      setWeatherFailed(false);
    } else {
      setWeather(null);
      setWeatherFailed(true);
    }
    setWeatherLoading(false);

    if (origin && results[1]) {
      const r = results[1];
      setRoute(r.status === 'fulfilled' ? (r.value as RouteResponse) : null);
    }
  }, []);

  // 目的地或出发地变化、且结果页已打开时，自动刷新天气与路线
  useEffect(() => {
    if (view !== 'result') return;
    loadWeatherAndRoute(originState.place, destState.place);
  }, [view, originState.place, destState.place, loadWeatherAndRoute]);
  const generate = async () => {
    if (generating) return toastShow('正在生成中，请稍候');
    if (!normalizeName(originInput) || !normalizeName(destInput)) return toastShow('请填写出发地和目的地');
    if (!prefs.length) return toastShow('请至少选择一个偏好');

    setGenerating(true);
    setProgress(10);
    setStage('识别地名');
    setView('planner');

    try {
      let o = originState;
      let d = destState;
      if (!o.place) { o = await resolve(originInput); setOriginState(o); }
      if (!d.place) { d = await resolve(destInput, normalizeName(originInput)); setDestState(d); }
      if (!o.place || !d.place) {
        toastShow('地名未识别，请检查后重试');
        setGenerating(false); setProgress(0);
        return;
      }
      const origin = o.place;
      const dest = d.place;

      setProgress(28);
      setStage('获取天气与路线');

      const [weatherRes, routeRes] = await Promise.allSettled([
        fetchWeather(weatherCityOf(dest)),
        fetchRoute(origin, dest),
      ]);

      let weatherHint = '';
      setWeatherLoading(false);
      if (weatherRes.status === 'fulfilled' && weatherRes.value.ok && weatherRes.value.data) {
        const wd = weatherRes.value.data;
        setWeather(wd);
        setWeatherFailed(false);
        if (wd.weather && wd.temperature != null) weatherHint = `${wd.weather} ${Math.round(wd.temperature)}°C`;
      } else {
        setWeather(null);
        setWeatherFailed(true);
      }
      setRoute(routeRes.status === 'fulfilled' ? routeRes.value : null);

      setProgress(58);
      setStage('生成行程');
      const it = await fetchItinerary({ origin: origin.name, dest: dest.name, days, prefs, weather: weatherHint });

      if (it.ok && it.days?.length) {
        setItinerary(it.days);
        const st = it.stats;
        const ratio = st && st.total ? Math.round((st.spot / st.total) * 100) : 0;
        setItineraryNote(`偏好：${prefs.join('、')} · 已生成具体点位与实用提示（景点占比 ${ratio}%）`);
      } else {
        setItinerary([]);
        setItineraryNote(`生成失败：${it.message || '未知原因'}`);
        toastShow('行程生成失败，请稍后重试');
      }

      setProgress(100);
      setStage('完成');
      setView('result');
    } catch (e) {
      toastShow('生成出错：' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setGenerating(false);
      setTimeout(() => setProgress(0), 600);
    }
  };

  const originPlace = originState.place;
  const destPlace = destState.place;
  const routeLine = useMemo(
    () => (route?.ok ? [route.distance, route.duration].filter(Boolean).join(' · ') : ''),
    [route]
  );

  const scenicCount = useMemo(() => PLACES.filter((p) => p.t === 'scenic').length, []);
  const cityCount = useMemo(() => PLACES.filter((p) => p.t === 'city').length, []);

  return (
    <div className="app">
      <header className="nav">
        <div className="nav-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
                <circle cx="12" cy="10" r="2.6" />
              </svg>
            </span>
            <span>AI 旅行攻略</span>
          </div>
          <nav className="nav-links">
            {(['home', 'planner', 'result', 'guide'] as ViewName[]).map((v) => (
              <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
                {{ home: '首页', planner: '行程规划', result: '攻略结果', guide: '使用说明' }[v]}
              </button>
            ))}
          </nav>
          <MagneticButton size="sm" onClick={() => setView('planner')}>
            开始生成
          </MagneticButton>
        </div>
      </header>

      {view === 'home' && (
        <section className="hero">
          <Aurora />
          <div className="hero-inner hero-grid">
            <div className="hero-left">
            <Reveal>
              <span className="pill">
                <span className="pill-dot" /> 中国境内 · 地名识别 · 实时天气
              </span>
            </Reveal>

            <h1 className="hero-title">
              <BlurText text={'出发地与目的地，\n一键生成带路线地图\n的旅行攻略'} />
            </h1>

            <Reveal delay={700}>
              <p className="hero-desc">
                输入你想从哪出发、要去哪里，自动识别中国境内地名，生成具体到店的分日行程，
                附真实驾车路线与目的地实时天气。
              </p>
            </Reveal>

            <Reveal delay={850}>
              <div className="hero-actions">
                <MagneticButton size="lg" onClick={() => setView('planner')}>
                  开始规划行程
                </MagneticButton>
                <MagneticButton size="lg" variant="ghost" onClick={() => setView('guide')}>
                  使用说明
                </MagneticButton>
              </div>
            </Reveal>

            <Reveal delay={1000}>
              <div className="stats">
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={PLACES.length} suffix="+" />
                  </span>
                  <span className="stat-label">本地地名库</span>
                </div>
                <div className="stat-sep" />
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={scenicCount} />
                  </span>
                  <span className="stat-label">收录景区</span>
                </div>
                <div className="stat-sep" />
                <div className="stat">
                  <span className="stat-num">
                    <CountUp to={cityCount} />
                  </span>
                  <span className="stat-label">覆盖城市</span>
                </div>
              </div>
            </Reveal>
            </div>

            <div className="hero-right">
              <Reveal delay={500}>
                <div className="preview-card">
                  <div className="pc-head">
                    <span className="pc-title">上海 → 成都 · 3 天</span>
                    <span className="pc-badge">示例</span>
                  </div>
                  <div className="pc-days">
                    <div className="pc-day">
                      <span className="pc-day-tag">第 1 天</span>
                      <div className="pc-slot"><i>下午</i><b>成都博物馆</b><em>青羊区 · 小河街 1 号</em></div>
                      <div className="pc-slot"><i>晚上</i><b>陈麻婆豆腐</b><em>招牌麻婆豆腐</em></div>
                    </div>
                    <div className="pc-day">
                      <span className="pc-day-tag">第 2 天</span>
                      <div className="pc-slot"><i>上午</i><b>大熊猫繁育研究基地</b><em>成华区 · 熊猫大道 1375 号</em></div>
                      <div className="pc-slot"><i>下午</i><b>东郊记忆</b><em>成华区 · 建设南支路 4 号</em></div>
                    </div>
                  </div>
                  <div className="pc-foot">
                    <span>真实驾车路线</span>
                    <span className="pc-dot" />
                    <span>实时天气</span>
                    <span className="pc-dot" />
                    <span>景点占比校验</span>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      )}

      {view === 'home' && (
        <section className="features">
          <Reveal>
            <h2 className="section-title">它能帮你做什么</h2>
          </Reveal>
          <div className="feature-grid">
            <Reveal delay={80}>
              <SpotlightCard>
                <div className="feature-icon">🗺️</div>
                <h3>真实路线地图</h3>
                <p>天地图底图，规划真实驾车路线，显示里程与耗时。</p>
              </SpotlightCard>
            </Reveal>
            <Reveal delay={160}>
              <SpotlightCard color="240, 165, 0">
                <div className="feature-icon">🍜</div>
                <h3>具体到店</h3>
                <p>景点、餐厅都给到区县与门牌，附开放时间与避坑提示。</p>
              </SpotlightCard>
            </Reveal>
            <Reveal delay={240}>
              <SpotlightCard color="59, 130, 246">
                <div className="feature-icon">🌤️</div>
                <h3>出行天气</h3>
                <p>目的地实时天气、体感、空气质量与未来三天预报。</p>
              </SpotlightCard>
            </Reveal>
          </div>
        </section>
      )}

      {view === 'planner' && (
        <section className="panel">
          <h2>行程规划</h2>

          <div className="field">
            <label>出发地</label>
            <input value={originInput} onChange={(e) => setOriginInput(e.target.value)} placeholder="例如：上海" />
            {originState.status === 'ok' && <div className="ok-tip">{originState.message}</div>}
            {originState.status === 'fail' && <div className="err-tip">{originState.message}</div>}
          </div>

          <div className="field">
            <label>目的地</label>
            <input value={destInput} onChange={(e) => setDestInput(e.target.value)} placeholder="例如：大理、宽窄巷子、乌镇" />
            {destState.status === 'ok' && <div className="ok-tip">{destState.message}</div>}
            {destState.status === 'fail' && <div className="err-tip">{destState.message}</div>}
          </div>

          <div className="field">
            <label>天数</label>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>{d} 天</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>旅行偏好（可多选）</label>
            <div className="chips">
              {PREFS.map((p) => (
                <button key={p} className={prefs.includes(p) ? 'chip active' : 'chip'} onClick={() => togglePref(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>

          <MagneticButton size="lg" onClick={generate} loading={generating}>
            {generating ? '正在生成…' : '生成攻略'}
          </MagneticButton>

          {generating && (
            <div className="progress-wrap">
              <div className="progress">
                <div className="bar" style={{ width: `${progress}%` }} />
              </div>
              <span className="stage">{stage}</span>
            </div>
          )}
        </section>
      )}

      {view === 'result' && (
        <div className="result-wrap">
          <header className="result-head">
            <div className="rh-left">
              <div className="rh-route">
                <span className="rh-city">{originPlace?.name || originInput}</span>
                <svg className="rh-arrow" viewBox="0 0 24 24" width="17" height="17" fill="none"
                     stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
                <span className="rh-city dest">{destPlace?.name || destInput}</span>
              </div>
              <div className="rh-meta">
                <span className="rh-badge">{days} 天</span>
                {routeLine && <span className="rh-badge ghost">{routeLine}</span>}
                {weather?.temperature != null && (
                  <span className="rh-badge ghost">
                    {weather.weather} {Math.round(weather.temperature)}°
                  </span>
                )}
              </div>
            </div>
            <MagneticButton size="md" onClick={generate} loading={generating}>
              {generating ? '生成中…' : itinerary.length ? '重新生成' : '生成攻略'}
            </MagneticButton>
          </header>

          <div className="result-grid">
            {/* 左栏：地图 + 天气 */}
            <aside className="result-side">
              <div className="side-card map-card">
                <MapView
                  origin={originPlace}
                  destination={destPlace}
                  route={route}
                  height={300}
                  onStatus={setMapStatus}
                />
                <div className="map-foot">
                  <span className={'dot ' + (mapStatus === 'ok' ? 'ok' : 'bad')} />
                  {mapStatus === 'ok' ? '天地图 · 在线底图' : '底图不可用'}
                  {routeLine && <span className="mf-sep">·</span>}
                  {routeLine}
                </div>
              </div>

              <WeatherCard
                title="目的地"
                cityName={destPlace?.name || destInput}
                data={weather}
                loading={weatherLoading}
                failed={weatherFailed}
              />
            </aside>

            {/* 右栏：行程 */}
            <main className="result-main">
              {itinerary.length > 0 ? (
                <ItineraryList days={itinerary} />
              ) : (
                <div className="result-empty">
                  <div className="re-icon">
                    <svg viewBox="0 0 24 24" width="42" height="42" fill="none"
                         stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M3 12h18M12 3c2.6 2.7 4 6 4 9s-1.4 6.3-4 9c-2.6-2.7-4-6-4-9s1.4-6.3 4-9z" />
                    </svg>
                  </div>
                  <h3>{generating ? '正在为你规划行程…' : '准备生成你的专属行程'}</h3>
                  <p>
                    {itineraryNote ||
                      `将为你规划 ${days} 天的分日安排：每天上午、下午安排游玩地点，晚上安排当地餐厅，全部给出区县与门牌。`}
                  </p>

                  {!generating && (
                    <>
                      <div className="re-steps">
                        <span><b>1</b> 规划路线</span>
                        <span><b>2</b> 生成行程</span>
                        <span><b>3</b> 附天气建议</span>
                      </div>
                      <MagneticButton size="lg" onClick={generate}>
                        生成 {days} 天攻略
                      </MagneticButton>
                    </>
                  )}
                </div>
              )}
            </main>
          </div>
        </div>
      )}

      {view === 'guide' && (
        <section className="panel">
          <h2>使用说明</h2>
          {[
            ['1. 输入地名', '支持省、市、景区名称。本地未收录的地点会自动在线检索。'],
            ['2. 选择偏好', '可多选。行程会保证上午、下午是游玩地点，晚餐为餐厅。'],
            ['3. 生成与调整', '生成需要 20-60 秒。结果包含分日行程、路线地图与目的地天气。'],
            ['数据来源', '地图：天地图 · 天气：UAPI · 行程：大模型生成（仅供参考）'],
          ].map(([t, d], i) => (
            <Reveal key={t} delay={i * 70}>
              <div className="guide-item">
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            </Reveal>
          ))}
        </section>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}