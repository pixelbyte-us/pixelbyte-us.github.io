import { speedOfSound } from './acoustic-math.js';

function getPosition(geolocation) {
  return new Promise((resolve, reject) => {
    // The platform timeout can exclude time spent waiting for permission.
    const timer = setTimeout(() => reject(new Error('Location lookup timed out.')), 10000);
    const finish = (callback) => (value) => {
      clearTimeout(timer);
      callback(value);
    };
    geolocation.getCurrentPosition(finish(resolve), finish(reject), { timeout: 10000, maximumAge: 300000 });
  });
}

export async function getLocalTemperature(geolocation = navigator.geolocation) {
  if (!geolocation) return null;
  try {
    const { coords } = await getPosition(geolocation);
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: coords.latitude.toFixed(2),
      longitude: coords.longitude.toFixed(2),
      current: 'temperature_2m',
      temperature_unit: 'celsius',
      timeformat: 'unixtime',
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return null;
      const { current } = await response.json();
      const celsius = current?.temperature_2m;
      if (speedOfSound(celsius) === null) return null;
      const measuredAt = Number.isFinite(current.time) ? current.time * 1000 : Date.now();
      return { celsius, source: 'location', measuredAt };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
