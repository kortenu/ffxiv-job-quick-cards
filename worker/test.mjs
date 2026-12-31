import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { parseLodestoneProfile } from './src/index.mjs';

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

test('rejects an invalid character ID without requesting Lodestone', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected upstream request'); };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/character?characterId=abc'));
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
  try {
    const response = await worker.fetch(new Request(
      'https://worker.test/api/character?characterId=12345&region=eu',
      { headers: { Origin: 'https://kortenu.github.io' } }
    ));
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://kortenu.github.io');
    assert.equal(data.character.id, '12345');
    assert.equal(data.jobs.Warrior, 95);
    assert.equal(data.jobs.Gunbreaker, null);
    assert.ok(data.fetchedAt);
    assert.equal(requestedUrl, 'https://eu.finalfantasyxiv.com/lodestone/character/12345/class_job/');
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
      'https://worker.test/api/character?characterId=12345&region=evil.example'
    ));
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
