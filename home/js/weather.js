// weather.js — current conditions and a 5-day forecast from Open-Meteo (free, no key).
// Only the town's latitude/longitude from settings.weather is sent. The last forecast is kept
// in localStorage, so the card still shows something offline, with its age.

import { TZ } from './schema.js';

const CACHE_KEY = 'hd:weather';
export const REFRESH_MS = 30 * 60 * 1000;
const STALE_MS = 3 * 60 * 60 * 1000; // older than this, the card says "as of …"

/** The forecast URL for a place. Exported for tests. */
export function forecastUrl({ latitude, longitude }) {
  const q = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day', forecast_hours: '24',
    temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', timezone: TZ, forecast_days: '8',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

// WMO weather codes → [label, day emoji, night emoji]
const CODES = {
  0: ['Clear', '☀️', '🌙'], 1: ['Mostly clear', '🌤️', '🌙'], 2: ['Partly cloudy', '⛅', '☁️'], 3: ['Cloudy', '☁️', '☁️'],
  45: ['Fog', '🌫️', '🌫️'], 48: ['Fog', '🌫️', '🌫️'],
  51: ['Light drizzle', '🌦️', '🌧️'], 53: ['Drizzle', '🌦️', '🌧️'], 55: ['Heavy drizzle', '🌧️', '🌧️'],
  56: ['Freezing drizzle', '🌧️', '🌧️'], 57: ['Freezing drizzle', '🌧️', '🌧️'],
  61: ['Light rain', '🌦️', '🌧️'], 63: ['Rain', '🌧️', '🌧️'], 65: ['Heavy rain', '🌧️', '🌧️'],
  66: ['Freezing rain', '🌧️', '🌧️'], 67: ['Freezing rain', '🌧️', '🌧️'],
  71: ['Light snow', '🌨️', '🌨️'], 73: ['Snow', '🌨️', '🌨️'], 75: ['Heavy snow', '❄️', '❄️'], 77: ['Snow grains', '🌨️', '🌨️'],
  80: ['Showers', '🌦️', '🌧️'], 81: ['Showers', '🌧️', '🌧️'], 82: ['Heavy showers', '🌧️', '🌧️'],
  85: ['Snow showers', '🌨️', '🌨️'], 86: ['Snow showers', '🌨️', '🌨️'],
  95: ['Thunderstorms', '⛈️', '⛈️'], 96: ['Thunderstorms, hail', '⛈️', '⛈️'], 99: ['Thunderstorms, hail', '⛈️', '⛈️'],
};

export function describe(code, isDay = true) {
  const c = CODES[code] || ['—', '🌡️', '🌡️'];
  return { label: c[0], emoji: isDay ? c[1] : c[2] };
}

/** Open-Meteo's JSON → the small shape the card draws. Exported for tests. */
export function simplify(raw) {
  const cur = raw.current || {};
  const d = raw.daily || {};
  const days = (d.time || []).map((date, i) => ({
    date,
    code: d.weather_code[i],
    high: Math.round(d.temperature_2m_max[i]),
    low: Math.round(d.temperature_2m_min[i]),
    rain: d.precipitation_probability_max?.[i] ?? null,
  }));
  const hr = raw.hourly || {};
  const hours = (hr.time || []).map((time, i) => ({
    time, // "2026-12-20T14:00", already household time
    temp: Math.round(hr.temperature_2m[i]),
    code: hr.weather_code[i],
    rain: hr.precipitation_probability?.[i] ?? null,
    isDay: hr.is_day?.[i] !== 0,
  }));
  return {
    temp: Math.round(cur.temperature_2m),
    feels: Math.round(cur.apparent_temperature),
    wind: Math.round(cur.wind_speed_10m),
    code: cur.weather_code,
    isDay: cur.is_day !== 0,
    days,
    hours,
  };
}

/** { data, fetchedAt, place } from the cache, or null. */
export function cached() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}

export function isStale(entry, now = Date.now()) {
  return !entry || now - entry.fetchedAt > STALE_MS;
}

/**
 * Fetches if the cache is older than REFRESH_MS or for a different place. Resolves with the
 * cache entry (possibly old). Never throws: a failed fetch just keeps the old forecast.
 */
export async function refresh(place, { force = false, fetchFn = fetch } = {}) {
  const key = `${place?.latitude},${place?.longitude}`;
  const entry = cached();
  if (!place?.latitude) return entry;
  if (!force && entry && entry.place === key && Date.now() - entry.fetchedAt < REFRESH_MS) return entry;
  try {
    const res = await fetchFn(forecastUrl(place), { cache: 'no-store' });
    if (!res.ok) return entry;
    const next = { data: simplify(await res.json()), fetchedAt: Date.now(), place: key };
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return entry;
  }
}
