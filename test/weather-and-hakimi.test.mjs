import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  WeatherService,
  DEFAULT_WEATHER_CITY,
  normalizeCityName,
  decodeWmoCode,
} from '../src/plus/weather-service.mjs';
import {
  HakimiAssetStore,
  HAKIMI_OUTFITS,
  HAKIMI_POSES_BY_OUTFIT,
} from '../src/plus/hakimi-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('WeatherService resolves Xi\'an default, supports tomorrow toggle, custom city geocoding, and stale cache fallback', async () => {
  let fakeNow = 1000000;
  let calls = [];
  let shouldFail = false;

  const svc = new WeatherService({
    now: () => fakeNow,
    ttlMs: 30000,
    requestJson: async (url) => {
      calls.push(url);
      if (shouldFail) throw new Error('network down');
      if (url.includes('geocoding-api.open-meteo.com')) {
        if (url.includes(encodeURIComponent('不存在的城市'))) {
          return { results: [] };
        }
        return {
          results: [{ name: '大理', latitude: 25.6065, longitude: 100.2679, timezone: 'Asia/Shanghai' }],
        };
      }
      return {
        current: {
          temperature_2m: 21.6,
          apparent_temperature: 20.4,
          weather_code: 0,
          relative_humidity_2m: 44,
          wind_speed_10m: 8.2,
        },
        daily: {
          time: ['2026-12-05', '2026-12-06'],
          weather_code: [0, 61],
          temperature_2m_min: [9.1, 7.4],
          temperature_2m_max: [22.3, 15.8],
          precipitation_probability_max: [5, 70],
        },
      };
    },
  });

  assert.equal(normalizeCityName('  \n\t '), DEFAULT_WEATHER_CITY);
  assert.equal(decodeWmoCode(61).text, '小雨');

  // Default Xi'an today (no geocode request needed for preset)
  const wToday = await svc.getWeather({ day: 'today' });
  assert.equal(wToday.ok, true);
  assert.equal(wToday.city, '西安');
  assert.equal(wToday.day, 'today');
  assert.equal(wToday.current.temp, 22);
  assert.equal(wToday.current.text, '晴');
  assert.equal(wToday.tomorrow.text, '小雨');
  assert.equal(calls.length, 1);

  // Switch to tomorrow within TTL -> uses cache (0 extra HTTP calls)
  const wTomorrow = await svc.getWeather({ city: '西安', day: 'tomorrow' });
  assert.equal(wTomorrow.ok, true);
  assert.equal(wTomorrow.cached, true);
  assert.equal(wTomorrow.day, 'tomorrow');
  assert.equal(wTomorrow.current.tempMax, 16);
  assert.equal(wTomorrow.current.tempMin, 7);
  assert.equal(calls.length, 1);

  // Custom city triggers geocoding + forecast
  const wCustom = await svc.getWeather({ city: '大理', day: 'today' });
  assert.equal(wCustom.ok, true);
  assert.equal(wCustom.city, '大理');
  assert.equal(calls.length, 3);

  // Network failure after TTL falls back to stale cache cleanly
  fakeNow += 60000;
  shouldFail = true;
  const wStale = await svc.getWeather({ city: '西安', day: 'today', force: true });
  assert.equal(wStale.ok, true);
  assert.equal(wStale.stale, true);
  assert.equal(wStale.city, '西安');

  // Unknown uncached city returns clean ok: false error
  const wMissing = await svc.getWeather({ city: '不存在的城市', day: 'today' });
  assert.equal(wMissing.ok, false);
  assert.match(wMissing.error, /network down/);
});

test('WeatherService uses proxyFetch transport when no custom requestJson is provided and falls back cleanly if proxy fails', async () => {
  const proxyCalls = [];
  const samplePayload = {
    current: { temperature_2m: 16.2, apparent_temperature: 15.0, weather_code: 2, relative_humidity_2m: 55, wind_speed_10m: 6 },
    daily: {
      time: ['2026-12-05', '2026-12-06'],
      weather_code: [2, 0],
      temperature_2m_min: [8, 7],
      temperature_2m_max: [18, 19],
      precipitation_probability_max: [10, 0],
    },
  };

  // 1. Proxy fetch succeeds
  const svcProxy = new WeatherService({
    proxyFetch: async (url) => {
      proxyCalls.push(url);
      return { ok: true, status: 200, json: async () => samplePayload };
    },
  });
  const res1 = await svcProxy.getWeather({ city: '西安', day: 'today' });
  assert.equal(res1.ok, true);
  assert.equal(res1.current.temp, 16);
  assert.equal(proxyCalls.length, 1);

  // 2. Proxy transport throws -> clean fallback to globalThis.fetch
  const origFetch = globalThis.fetch;
  let directCalls = 0;
  globalThis.fetch = async () => {
    directCalls += 1;
    return { ok: true, status: 200, json: async () => samplePayload };
  };
  try {
    const svcFallback = new WeatherService({
      proxyFetch: async () => {
        throw new Error('Client network socket disconnected before secure TLS connection was established');
      },
    });
    const res2 = await svcFallback.getWeather({ city: '西安', day: 'today' });
    assert.equal(res2.ok, true);
    assert.equal(res2.current.temp, 16);
    assert.equal(directCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('HakimiAssetStore serves all outfits safely and blocks invalid/traversal poses', () => {
  const store = new HakimiAssetStore(ROOT_DIR);

  for (const outfit of HAKIMI_OUTFITS) {
    const bundle = store.getOutfitBundle(outfit);
    assert.equal(bundle.ok, true, `Outfit ${outfit} bundle should load`);
    for (const pose of HAKIMI_POSES_BY_OUTFIT[outfit]) {
      assert.ok(bundle.assets[pose]?.startsWith('data:image/webp;base64,'), `Missing pose ${outfit}/${pose}`);
    }
  }

  const single = store.getAsset('dynamic', 'think');
  assert.equal(single.ok, true);
  assert.ok(single.dataUri.startsWith('data:image/webp;base64,'));

  const badPose = store.getAsset('dynamic', '../../package.json');
  assert.equal(badPose.ok, false);
  assert.equal(badPose.error, 'invalid_pose');
});
