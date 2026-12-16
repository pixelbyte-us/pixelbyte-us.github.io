import { speedOfSound } from './acoustic-math.js';

function getPosition(geolocation) {
  return new Promise((resolve, reject) => {
    // The platform timeout can exclude time spent waiting for permission.
    const timer = setTimeout(() => reject(new Error('Location lookup timed out.')), 10000);
    const finish = (callback) => (value) => {
      clearTimeout(timer);
      callback(value);
    };
    try {
      geolocation.getCurrentPosition(finish(resolve), finish(reject), { timeout: 10000, maximumAge: 0 });
    } catch (error) {
      finish(reject)(error);
    }
  });
}

export async function getLocalConditions(geolocation = globalThis.navigator?.geolocation, requestWeather = globalThis.fetch) {
  if (!geolocation) return null;
  try {
    const { coords, timestamp } = await getPosition(geolocation);
    if (!Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90
      || !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180) return null;
    const location = {
      latitude: Number(coords.latitude.toFixed(2)),
      longitude: Number(coords.longitude.toFixed(2)),
      capturedAt: Number.isFinite(timestamp) ? timestamp : Date.now(),
    };
    return { location, air: await getTemperature(location, requestWeather) };
  } catch {
    return null;
  }
}

async function getTemperature(location, requestWeather) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: location.latitude,
      longitude: location.longitude,
      current: 'temperature_2m',
      temperature_unit: 'celsius',
      timeformat: 'unixtime',
    });
    const response = await requestWeather(url, { signal: controller.signal });
    if (!response.ok) return null;
    const { current } = await response.json();
    const celsius = current?.temperature_2m;
    if (speedOfSound(celsius) === null) return null;
    const measuredAt = Number.isFinite(current.time) ? current.time * 1000 : Date.now();
    return { celsius, source: 'location', measuredAt };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
