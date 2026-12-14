/** 与后端约定的数据类型 */

export interface Place {
  name: string;
  lon: number;
  lat: number;
  type?: string;
  address?: string;
  online?: boolean;
}

export interface Poi {
  name: string;
  address: string;
  lon: number;
  lat: number;
  province: string;
  city: string;
  county: string;
  type: string;
}

export interface Slot {
  time: string;
  name?: string;
  text?: string;
  area?: string;
  addr?: string;
  tip?: string;
}

export interface Day {
  day: number;
  theme: string;
  slots: Slot[];
}

export interface ItineraryStats {
  total: number;
  food: number;
  spot: number;
  unique: number;
}

export interface ItineraryResponse {
  ok: boolean;
  days?: Day[];
  stats?: ItineraryStats;
  attempts?: number;
  error?: string;
  message?: string;
}

export interface WeatherForecastDay {
  date: string;
  week: string;
  temp_max: number;
  temp_min: number;
  weather_day: string;
  weather_night: string;
  wind_scale_day?: string;
  humidity?: number;
  precip?: number;
  sunrise?: string;
  sunset?: string;
}

export interface LifeIndex {
  level: string;
  brief: string;
  advice: string;
}

export interface WeatherData {
  province?: string;
  city?: string;
  district?: string;
  weather?: string;
  weather_icon?: string;
  temperature?: number;
  wind_direction?: string;
  wind_power?: string;
  humidity?: number;
  report_time?: string;
  feels_like?: number;
  aqi?: number;
  aqi_category?: string;
  temp_max?: number;
  temp_min?: number;
  forecast?: WeatherForecastDay[];
  life_indices?: Record<string, LifeIndex>;
  alerts?: Array<{ title: string; type: string; level: string; text: string }>;
}

export interface WeatherResponse {
  ok: boolean;
  data?: WeatherData;
  error?: string;
  message?: string;
}

export interface RouteResponse {
  ok: boolean;
  path?: Array<{ lat: number; lon: number }>;
  distance?: string;
  duration?: string;
  error?: string;
}

export interface SearchResponse {
  ok: boolean;
  pois?: Poi[];
  error?: string;
}

export type ViewName = 'home' | 'planner' | 'result' | 'guide';