import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocalConditions } from '../weather.js';

const timestamp = new Date(2025, 3, 12, 14).getTime();
function browserLocation(latitude, longitude) {
  return { getCurrentPosition: (success) => success({ coords: { latitude, longitude }, timestamp }) };
}

test('uses the rounded device location for weather and retains the original capture times', async () => {
  const captured = await getLocalConditions(browserLocation(35.234, -111.976), async (url) => {
    assert.equal(url.searchParams.get('latitude'), '35.23');
    assert.equal(url.searchParams.get('longitude'), '-111.98');
    return new Response(JSON.stringify({ current: { temperature_2m: 23, time: timestamp / 1000 - 60 } }));
  });
  assert.deepEqual(captured, {
    location: { latitude: 35.23, longitude: -111.98, capturedAt: timestamp },
    air: { celsius: 23, source: 'location', measuredAt: timestamp - 60000 },
  });
});

test('retains valid coordinates when weather fails and skips a request for invalid coordinates', async () => {
  const failed = await getLocalConditions(browserLocation(0, 0), async () => new Response(null, { status: 503 }));
  assert.deepEqual(failed, { location: { latitude: 0, longitude: 0, capturedAt: timestamp }, air: null });
  let requests = 0;
  const request = () => { requests += 1; };
  const denied = { getCurrentPosition: (_success, reject) => reject(new Error('Denied')) };
  assert.equal(await getLocalConditions(denied, request), null);
  assert.equal(await getLocalConditions(browserLocation(100, 0), request), null);
  assert.equal(requests, 0);
});
