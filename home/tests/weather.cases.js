// Weather refresh and cache (browser only: uses localStorage). A fake fetch, never the network.
import { refresh, cached, REFRESH_MS } from '../js/weather.js';

const RAW = { current: { temperature_2m: 70, apparent_temperature: 70, weather_code: 0, wind_speed_10m: 5, is_day: 1 }, daily: { time: ['2026-12-19'], weather_code: [0], temperature_2m_max: [75], temperature_2m_min: [60], precipitation_probability_max: [0] } };
const PLACE = { name: 'Test town', latitude: 10, longitude: 20 };
const ok = () => { ok.calls++; return Promise.resolve({ ok: true, json: () => Promise.resolve(RAW) }); };
const down = () => { down.calls++; return Promise.reject(new TypeError('offline')); };

export default [
  ['fetches once, then serves the cache; a failure keeps the old forecast', async (a) => {
    const saved = localStorage.getItem('hd:weather');
    localStorage.removeItem('hd:weather');
    try {
      ok.calls = 0; down.calls = 0;
      const first = await refresh(PLACE, { fetchFn: ok });
      a.equal(first.data.temp, 70);
      await refresh(PLACE, { fetchFn: ok });
      a.equal(ok.calls, 1, 'fresh cache: no second request');
      const entry = cached();
      entry.fetchedAt -= REFRESH_MS + 1000;
      localStorage.setItem('hd:weather', JSON.stringify(entry));
      const after = await refresh(PLACE, { fetchFn: down });
      a.equal(down.calls, 1, 'old cache: tries again');
      a.equal(after.data.temp, 70, 'offline: keeps the last forecast');
      await refresh({ ...PLACE, latitude: 11 }, { fetchFn: ok });
      a.equal(ok.calls, 2, 'a new place fetches straight away');
    } finally {
      if (saved) localStorage.setItem('hd:weather', saved); else localStorage.removeItem('hd:weather');
    }
  }],
];
