import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { CharacterRefreshLimiter, parseLodestoneProfile } from './src/index.mjs';

function limiterBinding(decision) {
  let requestedKey;
  let calls = 0;
  return {
    get key() { return requestedKey; },
    get calls() { return calls; },
    idFromName(key) {
      requestedKey = key;
      return key;
    },
    get() {
      return {
        fetch: async () => {
          calls++;
          return new Response(JSON.stringify(decision), {
            headers: { 'Content-Type': 'application/json' }
          });
        }
      };
    }
  };
}

function clientRateLimitBinding(decision = { success: true }) {
  let requestedKey;
  let calls = 0;
  return {
    get key() { return requestedKey; },
    get calls() { return calls; },
    limit: async ({ key }) => {
      requestedKey = key;
      calls++;
      return decision;
    }
  };
}

function jobRow(name, level, className = 'character__job__name') {
  return `<li><i class="character__job__icon"><img></i><div class="character__job__level">${level}</div><div class="${className}">${name}</div></li>`;
}

function profileHtml() {
  const jobs = [
    jobRow('Warrior', '95'),
    jobRow('Blacksmith', '64', 'character__job__name character__job__name--meister'),
    jobRow('Gunbreaker', '-')
  ];
  for (let i = jobs.length; i < 20; i++) jobs.push(jobRow(`Job ${i}`, String(i)));
  return `<p class="frame__chara__name">Test &amp; Player</p><p class="frame__chara__world"><i></i>Cactuar [Aether]</p>${jobs.join('')}`;
}

test('parses level, locked jobs, character name and world', () => {
  const profile = parseLodestoneProfile(profileHtml(), '12345');
  assert.equal(profile.character.name, 'Test & Player');
  assert.equal(profile.character.world, 'Cactuar [Aether]');
  assert.equal(profile.jobs.Warrior, 95);
  assert.equal(profile.jobs.Blacksmith, 64);
  assert.equal(profile.jobs.Gunbreaker, null);
});

test('limits each character to 24 requests in a rolling 24-hour window', async () => {
  const values = new Map();
  const ctx = {
    storage: {
      transaction: async callback => callback({
        get: async key => values.get(key),
        put: async (key, value) => values.set(key, [...value])
      })
    }
  };
  const limiter = new CharacterRefreshLimiter(ctx);
  const originalNow = Date.now;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  try {
    for (let i = 0; i < 24; i++) {
      const response = await limiter.fetch();
      assert.equal((await response.json()).allowed, true);
    }
    const limited = await limiter.fetch();
    const limitedData = await limited.json();
    assert.equal(limitedData.allowed, false);
    assert.equal(limitedData.retryAfterSeconds, 86400);

    now += 24 * 60 * 60 * 1000;
    const afterWindow = await limiter.fetch();
    assert.equal((await afterWindow.json()).allowed, true);
  } finally {
    Date.now = originalNow;
  }
});

test('rejects an invalid character ID without requesting Lodestone', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected upstream request'); };
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=abc',
      { headers: { Origin: 'https://kortenu.github.io', 'CF-Connecting-IP': '203.0.113.4' } }
    ), { CLIENT_RATE_LIMITER: clientRateLimitBinding() });
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('returns parsed profile data with app CORS headers', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = url;
    return new Response(profileHtml(), { status: 200 });
  };
  const env = { CHARACTER_REFRESH_LIMITER: limiterBinding({ allowed: true, remaining: 23 }) };
  env.CLIENT_RATE_LIMITER = clientRateLimitBinding();
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=12345&region=eu',
      { headers: { Origin: 'https://kortenu.github.io', 'CF-Connecting-IP': '203.0.113.5' } }
    ), env);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://kortenu.github.io');
    assert.equal(data.character.id, '12345');
    assert.equal(data.jobs.Warrior, 95);
    assert.equal(data.jobs.Gunbreaker, null);
    assert.ok(data.fetchedAt);
    assert.equal(requestedUrl, 'https://eu.finalfantasyxiv.com/lodestone/character/12345/class_job/');
    assert.equal(env.CHARACTER_REFRESH_LIMITER.key, 'eu:12345');
    assert.equal(env.CLIENT_RATE_LIMITER.key, '203.0.113.5');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects refreshes over the limit without fetching Lodestone', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected upstream request'); };
  const env = {
    CHARACTER_REFRESH_LIMITER: limiterBinding({ allowed: false, retryAfterSeconds: 3600 }),
    CLIENT_RATE_LIMITER: clientRateLimitBinding()
  };
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=12345&region=na',
      { headers: { Origin: 'https://kortenu.github.io', 'CF-Connecting-IP': '203.0.113.6' } }
    ), env);
    const data = await response.json();
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('Retry-After'), '3600');
    assert.equal(data.retryAfterSeconds, 3600);
    assert.equal(calls, 0);
    assert.equal(env.CHARACTER_REFRESH_LIMITER.calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects unsupported Lodestone regions without requesting upstream', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected upstream request'); };
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=12345&region=evil.example',
      { headers: { Origin: 'https://kortenu.github.io', 'CF-Connecting-IP': '203.0.113.7' } }
    ), { CLIENT_RATE_LIMITER: clientRateLimitBinding() });
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects browser origins outside the app and local development', async () => {
  const response = await worker.fetch(new Request(
    'https://worker.test/api/character?characterId=12345',
    { headers: { Origin: 'https://example.com' } }
  ));
  assert.equal(response.status, 403);
});

test('rejects requests without an allowed browser origin', async () => {
  const clientRateLimiter = clientRateLimitBinding();
  const response = await worker.fetch(new Request(
    'https://worker.test/api/character?characterId=12345'
  ), { CLIENT_RATE_LIMITER: clientRateLimiter });
  assert.equal(response.status, 403);
  assert.equal(clientRateLimiter.calls, 0);
});

test('rate limits a client IP before Durable Object or Lodestone requests', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => { upstreamCalls++; throw new Error('Unexpected upstream request'); };
  const refreshLimiter = limiterBinding({ allowed: true, remaining: 23 });
  const clientRateLimiter = clientRateLimitBinding({ success: false });
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=12345',
      { headers: { Origin: 'https://kortenu.github.io', 'CF-Connecting-IP': '203.0.113.8' } }
    ), {
      CHARACTER_REFRESH_LIMITER: refreshLimiter,
      CLIENT_RATE_LIMITER: clientRateLimiter
    });
    const data = await response.json();
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('Retry-After'), '60');
    assert.match(data.error, /Too many requests/);
    assert.equal(clientRateLimiter.key, '203.0.113.8');
    assert.equal(refreshLimiter.calls, 0);
    assert.equal(upstreamCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
