const allowedOrigins = new Set([
  'https://kortenu.github.io',
  'http://localhost:4173',
  'http://127.0.0.1:4173'
]);
const allowedRegions = new Set(['na', 'eu', 'fr', 'de', 'jp']);
const refreshLimit = 24;
const refreshWindowMs = 24 * 60 * 60 * 1000;

function corsHeaders(origin) {
  const headers = new Headers({
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return headers;
}

function jsonResponse(body, status, headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

function decodeEntities(value) {
  return value.replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function textFromMarkup(value) {
  return decodeEntities(value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
}

export function parseLodestoneProfile(html, id) {
  const nameMatch = html.match(/class="frame__chara__name"[^>]*>\s*([^<]+)\s*</i);
  const worldMatch = html.match(/class="frame__chara__world"[^>]*>([\s\S]*?)<\/p>/i);
  const jobs = {};
  const jobRows = html.matchAll(/<li>\s*<i class="character__job__icon">[\s\S]*?<\/li>/gi);

  for (const row of jobRows) {
    const nameMatch = row[0].match(/class="character__job__name(?: [^"]*)?"[^>]*>\s*([^<]+)\s*<\/div>/i);
    const levelMatch = row[0].match(/class="character__job__level">\s*(\d+|-)\s*<\/div>/i);
    if (!nameMatch || !levelMatch) continue;
    const name = textFromMarkup(nameMatch[1]);
    const level = levelMatch[1] === '-' ? null : Number(levelMatch[1]);
    if (name && (level === null || Number.isInteger(level))) jobs[name] = level;
  }

  return {
    character: {
      id,
      name: nameMatch ? textFromMarkup(nameMatch[1]) : '',
      world: worldMatch ? textFromMarkup(worldMatch[1]) : ''
    },
    jobs
  };
}

export class CharacterRefreshLimiter {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async fetch() {
    const now = Date.now();
    const cutoff = now - refreshWindowMs;
    const decision = await this.ctx.storage.transaction(async storage => {
      const saved = await storage.get('refreshTimestamps');
      const timestamps = Array.isArray(saved)
        ? saved.filter(timestamp => Number.isSafeInteger(timestamp) && timestamp > cutoff)
        : [];

      if (timestamps.length >= refreshLimit) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((timestamps[0] + refreshWindowMs - now) / 1000))
        };
      }

      timestamps.push(now);
      await storage.put('refreshTimestamps', timestamps);
      return { allowed: true, remaining: refreshLimit - timestamps.length };
    });

    return new Response(JSON.stringify(decision), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = corsHeaders(origin);

    if (!origin || !allowedOrigins.has(origin)) {
      return jsonResponse({ error: 'This app origin is not allowed.' }, 403, headers);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    const rateLimit = await env.CLIENT_RATE_LIMITER.limit({ key: clientIp });
    if (!rateLimit.success) {
      headers.set('Retry-After', '60');
      headers.set('Cache-Control', 'no-store');
      return jsonResponse({ error: 'Too many requests. Try again in a minute.' }, 429, headers);
    }

    const requestUrl = new URL(request.url);
    if (request.method !== 'GET' || requestUrl.pathname !== '/api/character') {
      return jsonResponse({ error: 'Use GET /api/character?characterId=<Lodestone ID>.' }, 404, headers);
    }

    const id = requestUrl.searchParams.get('characterId') || '';
    if (!/^\d{1,12}$/.test(id)) {
      return jsonResponse({ error: 'Enter a valid Lodestone character ID.' }, 400, headers);
    }
    const region = requestUrl.searchParams.get('region') || 'na';
    if (!allowedRegions.has(region)) {
      return jsonResponse({ error: 'Choose a supported Lodestone region.' }, 400, headers);
    }

    const limiterId = env.CHARACTER_REFRESH_LIMITER.idFromName(`${region}:${id}`);
    const limiter = env.CHARACTER_REFRESH_LIMITER.get(limiterId);
    const limitResponse = await limiter.fetch('https://refresh-limiter.internal/consume', { method: 'POST' });
    const limit = await limitResponse.json();
    if (!limit.allowed) {
      headers.set('Retry-After', String(limit.retryAfterSeconds));
      headers.set('Cache-Control', 'no-store');
      return jsonResponse({
        error: 'This character has reached 24 refresh requests in the last 24 hours. Try again later.',
        retryAfterSeconds: limit.retryAfterSeconds
      }, 429, headers);
    }

    let upstream;
    try {
      upstream = await fetch(
        `https://${region}.finalfantasyxiv.com/lodestone/character/${id}/class_job/`,
        {
          headers: { 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
          cf: { cacheTtl: 3600, cacheEverything: true }
        }
      );
    } catch {
      return jsonResponse({ error: 'Could not reach the Lodestone. Try again later.' }, 502, headers);
    }

    if (upstream.status === 404) {
      return jsonResponse({ error: 'That Lodestone character was not found.' }, 404, headers);
    }
    if (!upstream.ok) {
      return jsonResponse({ error: `Lodestone returned HTTP ${upstream.status}. Try again later.` }, 502, headers);
    }

    const profile = parseLodestoneProfile(await upstream.text(), id);
    if (!profile.character.name || Object.keys(profile.jobs).length < 20) {
      return jsonResponse({ error: 'Lodestone’s character page changed or could not be parsed.' }, 502, headers);
    }

    headers.set('Cache-Control', 'public, max-age=900, s-maxage=3600');
    return jsonResponse({ ...profile, fetchedAt: new Date().toISOString() }, 200, headers);
  }
};
