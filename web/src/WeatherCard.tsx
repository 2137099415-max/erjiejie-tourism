import type { WeatherData } from './types';

interface Props {
  title: string;
  cityName: string;
  data: WeatherData | null;
  loading?: boolean;
  failed?: boolean;
}

/** 天气卡：温度、体感、空气质量、穿衣建议、未来几天 */
export function WeatherCard({ title, cityName, data, loading, failed }: Props) {
  if (loading) {
    return (
      <div className="weather-card">
        <div className="wc-city">
          {title} · <span>{cityName || '—'}</span>
        </div>
        <div className="wc-meta">正在获取天气…</div>
      </div>
    );
  }

  if (failed || !data) {
    return (
      <div className="weather-card is-fallback">
        <div className="wc-city">
          {title} · <span>{cityName || '—'}</span>
        </div>
        <div className="wc-meta">天气暂不可用</div>
      </div>
    );
  }

  const temp = data.temperature != null ? Math.round(data.temperature) : null;
  const range =
    data.temp_min != null && data.temp_max != null
      ? `${Math.round(data.temp_min)}~${Math.round(data.temp_max)}°`
      : '';

  const metaBits: string[] = [];
  if (range) metaBits.push(range);
  if (data.humidity != null) metaBits.push(`湿度 ${data.humidity}%`);
  if (data.wind_direction || data.wind_power) {
    metaBits.push(`${data.wind_direction || ''} ${data.wind_power || ''}`.trim());
  }
  if (data.report_time) metaBits.push(data.report_time.slice(11, 16));

  const chips: string[] = [];
  if (data.feels_like != null) chips.push(`体感 ${Math.round(data.feels_like)}°`);
  if (data.aqi != null) chips.push(`空气 ${data.aqi_category || ''} ${data.aqi}`.trim());
  if (data.alerts && data.alerts.length > 0) chips.push(`⚠ ${data.alerts[0].type}预警`);

  // 取 2 条最实用的生活建议
  const advice: string[] = [];
  if (data.life_indices) {
    for (const key of ['clothing', 'umbrella', 'travel', 'uv', 'comfort']) {
      const it = data.life_indices[key];
      if (it?.advice && advice.length < 2) advice.push(it.advice);
    }
  }

  const forecast = (data.forecast || []).slice(1, 4);

  return (
    <div className="weather-card">
      <div className="wc-city">
        {title} · <span>{data.city || cityName || '—'}</span>
      </div>

      <div className="wc-main">
        <span className="wc-t">{temp != null ? `${temp}°` : '—'}</span>
        <span className="wc-w">{data.weather || '—'}</span>
      </div>
      <div className="wc-meta">{metaBits.join(' · ')}</div>

      {chips.length > 0 && (
        <div className="wc-chips">
          {chips.map((c) => (
            <span className="wc-chip" key={c}>
              {c}
            </span>
          ))}
        </div>
      )}

      {advice.length > 0 && (
        <div className="wc-advice">
          {advice.map((a) => (
            <div key={a}>· {a}</div>
          ))}
        </div>
      )}

      {forecast.length > 0 && (
        <div className="wc-days">
          {forecast.map((f) => (
            <span className="wc-day" key={f.date}>
              <b>{f.week}</b>
              <i>{f.weather_day}</i>
              <em>
                {Math.round(f.temp_min)}~{Math.round(f.temp_max)}°
              </em>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}