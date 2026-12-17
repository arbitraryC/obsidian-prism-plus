// Obsidian Prism Plus — Open-Meteo Weather Service (Custom City + Today/Tomorrow Forecast + Proxy-Aware Transport)
import https from 'node:https';
import { URL } from 'node:url';
import { createProxyFetch } from '../../sidecars/daemon/proxy-fetch.mjs';

export const DEFAULT_WEATHER_CITY = '西安';
export const WEATHER_TTL_MS = 30 * 60 * 1000;
const GEOCODE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

export const PRESET_CITIES = Object.freeze({
  '西安': { name: '西安', lat: 34.3416, lon: 108.9398, tz: 'Asia/Shanghai' },
  "xi'an": { name: '西安', lat: 34.3416, lon: 108.9398, tz: 'Asia/Shanghai' },
  'xian': { name: '西安', lat: 34.3416, lon: 108.9398, tz: 'Asia/Shanghai' },
  '北京': { name: '北京', lat: 39.9042, lon: 116.4074, tz: 'Asia/Shanghai' },
  'beijing': { name: '北京', lat: 39.9042, lon: 116.4074, tz: 'Asia/Shanghai' },
  '上海': { name: '上海', lat: 31.2304, lon: 121.4737, tz: 'Asia/Shanghai' },
  'shanghai': { name: '上海', lat: 31.2304, lon: 121.4737, tz: 'Asia/Shanghai' },
  '广州': { name: '广州', lat: 23.1291, lon: 113.2644, tz: 'Asia/Shanghai' },
  'guangzhou': { name: '广州', lat: 23.1291, lon: 113.2644, tz: 'Asia/Shanghai' },
  '深圳': { name: '深圳', lat: 22.5431, lon: 114.0579, tz: 'Asia/Shanghai' },
  'shenzhen': { name: '深圳', lat: 22.5431, lon: 114.0579, tz: 'Asia/Shanghai' },
  '杭州': { name: '杭州', lat: 30.2741, lon: 120.1551, tz: 'Asia/Shanghai' },
  'hangzhou': { name: '杭州', lat: 30.2741, lon: 120.1551, tz: 'Asia/Shanghai' },
  '成都': { name: '成都', lat: 30.5728, lon: 104.0668, tz: 'Asia/Shanghai' },
  'chengdu': { name: '成都', lat: 30.5728, lon: 104.0668, tz: 'Asia/Shanghai' },
  '武汉': { name: '武汉', lat: 30.5928, lon: 114.3055, tz: 'Asia/Shanghai' },
  'wuhan': { name: '武汉', lat: 30.5928, lon: 114.3055, tz: 'Asia/Shanghai' },
  '南京': { name: '南京', lat: 32.0603, lon: 118.7969, tz: 'Asia/Shanghai' },
  'nanjing': { name: '南京', lat: 32.0603, lon: 118.7969, tz: 'Asia/Shanghai' },
  '重庆': { name: '重庆', lat: 29.563, lon: 106.5516, tz: 'Asia/Shanghai' },
  'chongqing': { name: '重庆', lat: 29.563, lon: 106.5516, tz: 'Asia/Shanghai' },
  '苏州': { name: '苏州', lat: 31.2989, lon: 120.5853, tz: 'Asia/Shanghai' },
  'suzhou': { name: '苏州', lat: 31.2989, lon: 120.5853, tz: 'Asia/Shanghai' },
  '天津': { name: '天津', lat: 39.3434, lon: 117.3616, tz: 'Asia/Shanghai' },
  'tianjin': { name: '天津', lat: 39.3434, lon: 117.3616, tz: 'Asia/Shanghai' },
  '郑州': { name: '郑州', lat: 34.7466, lon: 113.6253, tz: 'Asia/Shanghai' },
  'zhengzhou': { name: '郑州', lat: 34.7466, lon: 113.6253, tz: 'Asia/Shanghai' },
  '长沙': { name: '长沙', lat: 28.2282, lon: 112.9388, tz: 'Asia/Shanghai' },
  'changsha': { name: '长沙', lat: 28.2282, lon: 112.9388, tz: 'Asia/Shanghai' },
  '厦门': { name: '厦门', lat: 24.4798, lon: 118.0894, tz: 'Asia/Shanghai' },
  'xiamen': { name: '厦门', lat: 24.4798, lon: 118.0894, tz: 'Asia/Shanghai' },
  '青岛': { name: '青岛', lat: 36.0671, lon: 120.3826, tz: 'Asia/Shanghai' },
  'qingdao': { name: '青岛', lat: 36.0671, lon: 120.3826, tz: 'Asia/Shanghai' },
  '香港': { name: '香港', lat: 22.3193, lon: 114.1694, tz: 'Asia/Hong_Kong' },
  'hong kong': { name: '香港', lat: 22.3193, lon: 114.1694, tz: 'Asia/Hong_Kong' },
  '台北': { name: '台北', lat: 25.033, lon: 121.5654, tz: 'Asia/Taipei' },
  'taipei': { name: '台北', lat: 25.033, lon: 121.5654, tz: 'Asia/Taipei' },
  'tokyo': { name: 'Tokyo', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo' },
  '东京': { name: '东京', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo' },
  'singapore': { name: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore' },
  '新加坡': { name: '新加坡', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore' },
  'seoul': { name: 'Seoul', lat: 37.5665, lon: 126.978, tz: 'Asia/Seoul' },
  '首尔': { name: '首尔', lat: 37.5665, lon: 126.978, tz: 'Asia/Seoul' },
  'london': { name: 'London', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
  '伦敦': { name: '伦敦', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
  'new york': { name: 'New York', lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
  '纽约': { name: '纽约', lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
  'san francisco': { name: 'San Francisco', lat: 37.7749, lon: -122.4194, tz: 'America/Los_Angeles' },
  '旧金山': { name: '旧金山', lat: 37.7749, lon: -122.4194, tz: 'America/Los_Angeles' },
});

const WMO_CODES = new Map([
  [0, { text: '晴', en: 'Clear', icon: '☀️' }],
  [1, { text: '晴间多云', en: 'Mostly Clear', icon: '🌤️' }],
  [2, { text: '多云', en: 'Partly Cloudy', icon: '⛅' }],
  [3, { text: '阴', en: 'Overcast', icon: '☁️' }],
  [45, { text: '雾', en: 'Fog', icon: '🌫️' }],
  [48, { text: '冻雾', en: 'Rime Fog', icon: '🌫️' }],
  [51, { text: '毛毛雨', en: 'Light Drizzle', icon: '🌦️' }],
  [53, { text: '小雨', en: 'Drizzle', icon: '🌦️' }],
  [55, { text: '中雨', en: 'Heavy Drizzle', icon: '🌧️' }],
  [56, { text: '冻毛毛雨', en: 'Freezing Drizzle', icon: '🌧️' }],
  [57, { text: '冻雨', en: 'Heavy Freezing Drizzle', icon: '🌧️' }],
  [61, { text: '小雨', en: 'Light Rain', icon: '🌦️' }],
  [63, { text: '中雨', en: 'Moderate Rain', icon: '🌧️' }],
  [65, { text: '大雨', en: 'Heavy Rain', icon: '🌧️' }],
  [66, { text: '冻雨', en: 'Freezing Rain', icon: '🌧️' }],
  [67, { text: '强冻雨', en: 'Heavy Freezing Rain', icon: '🌧️' }],
  [71, { text: '小雪', en: 'Light Snow', icon: '🌨️' }],
  [73, { text: '中雪', en: 'Moderate Snow', icon: '❄️' }],
  [75, { text: '大雪', en: 'Heavy Snow', icon: '❄️' }],
  [77, { text: '雪粒', en: 'Snow Grains', icon: '❄️' }],
  [80, { text: '阵雨', en: 'Light Showers', icon: '🌦️' }],
  [81, { text: '强阵雨', en: 'Showers', icon: '🌧️' }],
  [82, { text: '暴雨', en: 'Heavy Showers', icon: '⛈️' }],
  [85, { text: '阵雪', en: 'Light Snow Showers', icon: '🌨️' }],
  [86, { text: '大阵雪', en: 'Heavy Snow Showers', icon: '❄️' }],
  [95, { text: '雷阵雨', en: 'Thunderstorm', icon: '⛈️' }],
  [96, { text: '雷雨冰雹', en: 'Thunderstorm w/ Hail', icon: '⛈️' }],
  [99, { text: '强雷暴冰雹', en: 'Heavy Thunderstorm', icon: '⛈️' }],
]);

export function decodeWmoCode(code) {
  return WMO_CODES.get(Number(code)) || { text: '未知', en: 'Unknown', icon: '🌡️' };
}

export function normalizeCityName(raw) {
  const cleaned = String(raw || '')
    .replace(/[\0\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return cleaned || DEFAULT_WEATHER_CITY;
}

export function normalizeWeatherDay(raw) {
  return raw === 'tomorrow' ? 'tomorrow' : 'today';
}

async function fetchJsonWithTimeout(fetchFn, targetUrl, timeoutMs = REQUEST_TIMEOUT_MS) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  timer?.unref?.();
  try {
    const res = await fetchFn(targetUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'obsidian-prism-plus/1.0' },
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    if (!res || !res.ok) {
      const err = new Error(`HTTP ${res?.status ?? 'error'}`);
      err.isHttpStatus = true;
      throw err;
    }
    return typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text());
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function defaultHttpGetJson(targetUrl, timeoutMs = REQUEST_TIMEOUT_MS, proxyFetchFn = null) {
  if (typeof proxyFetchFn === 'function') {
    try {
      return await fetchJsonWithTimeout(proxyFetchFn, targetUrl, timeoutMs);
    } catch (err) {
      if (err?.isHttpStatus) throw err;
      if (typeof globalThis.fetch === 'function') {
        try {
          return await fetchJsonWithTimeout(globalThis.fetch, targetUrl, timeoutMs);
        } catch {
          throw err;
        }
      }
      throw err;
    }
  }

  if (typeof globalThis.fetch === 'function') {
    return fetchJsonWithTimeout(globalThis.fetch, targetUrl, timeoutMs);
  }

  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: { 'User-Agent': 'obsidian-prism-plus/1.0' },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (body.length < 262144) body += chunk;
        });
        res.on('end', () => {
          if ((res.statusCode || 0) >= 400) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('Weather request timed out'));
    });
    req.on('error', reject);
    req.end();
  });
}

export class WeatherService {
  constructor(opts = {}) {
    this._now = typeof opts.now === 'function' ? opts.now : Date.now;
    this._ttlMs = Math.max(1000, Number(opts.ttlMs) || WEATHER_TTL_MS);
    this._timeoutMs = Math.max(500, Number(opts.timeoutMs) || REQUEST_TIMEOUT_MS);
    if (typeof opts.requestJson === 'function') {
      this._proxyFetch = null;
      this._requestJson = opts.requestJson;
    } else {
      this._proxyFetch =
        typeof opts.proxyFetch === 'function'
          ? opts.proxyFetch
          : createProxyFetch(opts.proxyOptions && typeof opts.proxyOptions === 'object' ? opts.proxyOptions : {});
      this._requestJson = (url) => defaultHttpGetJson(url, this._timeoutMs, this._proxyFetch);
    }
    this._geocodeCache = new Map();
    this._forecastCache = new Map();
    this._inflight = new Map();
  }

  clearProxyCache() {
    this._proxyFetch?.clearCache?.();
  }

  async resolveCity(cityInput) {
    const city = normalizeCityName(cityInput);
    const key = city.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(PRESET_CITIES, key)) {
      return { ...PRESET_CITIES[key], query: city };
    }
    const geoCached = this._geocodeCache.get(key);
    if (geoCached && this._now() - geoCached.at < GEOCODE_TTL_MS) {
      return geoCached.value;
    }
    const geoUrl =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}` +
      '&count=1&language=zh&format=json';
    const data = await this._requestJson(geoUrl);
    const hit = Array.isArray(data?.results) && data.results[0];
    if (!hit || !Number.isFinite(Number(hit.latitude)) || !Number.isFinite(Number(hit.longitude))) {
      throw new Error(`未找到城市「${city}」的坐标`);
    }
    const resolved = {
      name: String(hit.name || city).slice(0, 48),
      lat: Number(hit.latitude),
      lon: Number(hit.longitude),
      tz: String(hit.timezone || 'auto'),
      country: String(hit.country || ''),
      query: city,
    };
    if (this._geocodeCache.size >= 32) {
      const oldest = this._geocodeCache.keys().next().value;
      if (oldest !== undefined) this._geocodeCache.delete(oldest);
    }
    this._geocodeCache.set(key, { at: this._now(), value: resolved });
    return resolved;
  }

  async _fetchCityBundle(cityInput, force = false) {
    const city = normalizeCityName(cityInput);
    const key = city.toLowerCase();
    const cached = this._forecastCache.get(key);
    const now = this._now();
    if (!force && cached && now - cached.updatedAt < this._ttlMs) {
      return { ...cached.bundle, cached: true };
    }
    if (this._inflight.has(key)) {
      return this._inflight.get(key);
    }
    const task = (async () => {
      try {
        const loc = await this.resolveCity(city);
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(loc.lat)}` +
          `&longitude=${encodeURIComponent(loc.lon)}` +
          '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m' +
          '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
          `&forecast_days=2&timezone=${encodeURIComponent(loc.tz || 'auto')}`;
        const raw = await this._requestJson(url);
        if (!raw || (!raw.current && !raw.daily)) {
          throw new Error('天气接口返回数据不完整');
        }
        const cur = raw.current || {};
        const daily = raw.daily || {};
        const curCode = cur.weather_code ?? daily.weather_code?.[0] ?? 0;
        const curWmo = decodeWmoCode(curCode);
        const todayCode = daily.weather_code?.[0] ?? curCode;
        const todayWmo = decodeWmoCode(todayCode);
        const tomorrowCode = daily.weather_code?.[1] ?? todayCode;
        const tomorrowWmo = decodeWmoCode(tomorrowCode);

        const todayTemp = Number.isFinite(Number(cur.temperature_2m)) ? Math.round(Number(cur.temperature_2m)) : null;
        const tomorrowMax = Number.isFinite(Number(daily.temperature_2m_max?.[1])) ? Math.round(Number(daily.temperature_2m_max[1])) : null;
        const tomorrowMin = Number.isFinite(Number(daily.temperature_2m_min?.[1])) ? Math.round(Number(daily.temperature_2m_min[1])) : null;
        const tomorrowMid =
          tomorrowMax !== null && tomorrowMin !== null
            ? Math.round((tomorrowMax + tomorrowMin) / 2)
            : tomorrowMax ?? tomorrowMin;

        const bundle = {
          city: loc.name || city,
          query: city,
          updatedAt: this._now(),
          today: {
            day: 'today',
            date: Array.isArray(daily.time) ? String(daily.time[0] || '') : '',
            temp: todayTemp,
            apparentTemp: Number.isFinite(Number(cur.apparent_temperature)) ? Math.round(Number(cur.apparent_temperature)) : todayTemp,
            tempMin: Number.isFinite(Number(daily.temperature_2m_min?.[0])) ? Math.round(Number(daily.temperature_2m_min[0])) : null,
            tempMax: Number.isFinite(Number(daily.temperature_2m_max?.[0])) ? Math.round(Number(daily.temperature_2m_max[0])) : null,
            humidity: Number.isFinite(Number(cur.relative_humidity_2m)) ? Math.round(Number(cur.relative_humidity_2m)) : null,
            windSpeed: Number.isFinite(Number(cur.wind_speed_10m)) ? Math.round(Number(cur.wind_speed_10m)) : null,
            precipProb: Number.isFinite(Number(daily.precipitation_probability_max?.[0])) ? Math.round(Number(daily.precipitation_probability_max[0])) : null,
            code: Number(curCode),
            text: curWmo.text || todayWmo.text,
            enText: curWmo.en || todayWmo.en,
            icon: curWmo.icon || todayWmo.icon,
          },
          tomorrow: {
            day: 'tomorrow',
            date: Array.isArray(daily.time) ? String(daily.time[1] || '') : '',
            temp: tomorrowMid,
            tempMin: tomorrowMin,
            tempMax: tomorrowMax,
            precipProb: Number.isFinite(Number(daily.precipitation_probability_max?.[1])) ? Math.round(Number(daily.precipitation_probability_max[1])) : null,
            code: Number(tomorrowCode),
            text: tomorrowWmo.text,
            enText: tomorrowWmo.en,
            icon: tomorrowWmo.icon,
          },
        };
        if (this._forecastCache.size >= 24) {
          const oldest = this._forecastCache.keys().next().value;
          if (oldest !== undefined) this._forecastCache.delete(oldest);
        }
        this._forecastCache.set(key, { updatedAt: bundle.updatedAt, bundle });
        return { ...bundle, cached: false };
      } catch (err) {
        if (cached) {
          return { ...cached.bundle, cached: true, stale: true, error: err?.message || String(err) };
        }
        throw err;
      } finally {
        this._inflight.delete(key);
      }
    })();

    this._inflight.set(key, task);
    return task;
  }

  async getWeather({ city = DEFAULT_WEATHER_CITY, day = 'today', force = false } = {}) {
    const normCity = normalizeCityName(city);
    const normDay = normalizeWeatherDay(day);
    try {
      const bundle = await this._fetchCityBundle(normCity, Boolean(force));
      const active = normDay === 'tomorrow' ? bundle.tomorrow : bundle.today;
      return {
        ok: true,
        city: bundle.city,
        query: normCity,
        day: normDay,
        cached: Boolean(bundle.cached),
        stale: Boolean(bundle.stale),
        updatedAt: bundle.updatedAt,
        current: active,
        today: bundle.today,
        tomorrow: bundle.tomorrow,
        ...(bundle.error ? { warning: bundle.error } : {}),
      };
    } catch (err) {
      return {
        ok: false,
        city: normCity,
        query: normCity,
        day: normDay,
        error: err?.message || String(err),
      };
    }
  }
}
