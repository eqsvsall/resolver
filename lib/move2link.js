/**
 * @name move2link.js
 * @author Ryza
 * @description Resolve shortlink move2link.co ke URL tujuan
 * @source https://move2link.co
 * Cara pakai: node move2link.js <url>
 * Jangan hapus wm, Ryza ngambek nanti 🥺
 * Buy panel murah? https://rinz.cloud
 */
const DEFAULT_URL = 'https://move2link.co/ChessV2';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CSRF_TOKEN = 'f62i45iojk53j53kjqnfa';
const IMPS = [1200, 1500, 1800];
const FIELDS = ['short_url', 'alias', 'final_url'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const out = { url: DEFAULT_URL, limit: 100 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--url') {
      if (!argv[i + 1]) throw new Error('--url butuh nilai');
      out.url = argv[++i];
    } else if (arg.startsWith('--url=')) {
      out.url = arg.slice(6);
    } else if (arg === '--limit') {
      if (!argv[i + 1]) throw new Error('--limit butuh nilai');
      out.limit = Number(argv[++i]);
    } else if (arg.startsWith('--limit=')) {
      out.limit = Number(arg.slice(8));
    } else if (!arg.startsWith('-')) {
      out.url = arg;
    } else {
      throw new Error(`argumen tidak dikenal: ${arg}`);
    }
  }
  if (!Number.isFinite(out.limit) || out.limit < 1) {
    throw new Error('limit harus lebih dari 0');
  }
  return out;
}

function extractSlug(urlOrSlug) {
  const cleaned = String(urlOrSlug || '').trim();
  if (!cleaned) return null;
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      const segments = parsed.pathname.split('/').filter(Boolean);
      return segments[segments.length - 1] || null;
    } catch {
      return null;
    }
  }
  return cleaned;
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(base64, 'base64').toString('utf-8'));
  } catch {
    return null;
  }
}

async function getWithRetry(url, options = {}, tries = 3) {
  let lastError;
  for (let attempt = 0; attempt <= tries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = `HTTP ${response.status}`;
        if (attempt < tries) {
          const retryAfter = Number(response.headers.get('retry-after'));
          const delay =
            Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** attempt;
          process.stderr.write(`[retry] ${lastError} ${url} wait ${delay}s\n`);
          await sleep(delay * 1000 + Math.random() * 500);
          continue;
        }
      }
      return response;
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      if (attempt < tries) {
        const delay = 2 ** attempt;
        process.stderr.write(`[retry] transport ${url} wait ${delay}s\n`);
        await sleep(delay * 1000 + Math.random() * 500);
      }
    }
  }
  throw new Error(`request gagal setelah ${tries} retry: ${url} (${lastError})`);
}

async function resolveShortlink(shortUrl) {
  const slug = extractSlug(shortUrl);
  if (!slug) throw new Error('shortlink tidak valid');

  const initialRes = await getWithRetry(
    `https://api.move2link.com/${encodeURIComponent(slug)}`,
    {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    }
  );

  const location = initialRes.headers.get('location');
  if (!location) {
    throw new Error(
      `gagal mendapatkan token redirect dari api.move2link.com (status ${initialRes.status})`
    );
  }
  if (location.includes('link-not-found')) {
    throw new Error('shortlink tidak ditemukan atau sudah kedaluwarsa');
  }

  let token = new URL(location).searchParams.get('token');
  if (!token) throw new Error('token tidak ada di URL redirect');

  const payload = decodeJwtPayload(token);
  if (!payload) throw new Error('JWT token tidak valid');

  let currentStep = Number.parseInt(payload.step || '0', 10);
  const maxStep = Number.parseInt(payload.max_step || '3', 10);

  const apiHeaders = {
    'Content-Type': 'application/json',
    'User-Agent': UA,
    Origin: 'https://siendu.com',
    Referer: 'https://siendu.com/',
  };

  while (currentStep < maxStep - 1) {
    const trackRes = await getWithRetry('https://m2l-api.siendu.com/api/v1/views/track', {
      method: 'PUT',
      headers: apiHeaders,
      body: JSON.stringify({ token, csrf_token: CSRF_TOKEN, imps: IMPS }),
    });
    if (!trackRes.ok) {
      throw new Error(`track step ${currentStep} gagal: HTTP ${trackRes.status}`);
    }
    const trackJson = await trackRes.json();
    if (!trackJson?.data?.token) {
      throw new Error(`token tidak ada pada track step ${currentStep}`);
    }
    token = trackJson.data.token;
    currentStep += 1;
  }

  const finalizeRes = await getWithRetry(
    'https://m2l-api.siendu.com/api/v1/views/finalize',
    {
      method: 'POST',
      headers: apiHeaders,
      body: JSON.stringify({ token, csrf_token: CSRF_TOKEN, imps: IMPS }),
    }
  );
  if (!finalizeRes.ok) {
    throw new Error(`finalize gagal: HTTP ${finalizeRes.status}`);
  }
  const finalizeJson = await finalizeRes.json();
  const finalUrl = finalizeJson?.data?.redirect_url;
  if (!finalUrl) throw new Error('finalize tidak mengembalikan redirect_url');

  return { slug, finalUrl };
}

function cleanRecord(record) {
  const out = {};
  for (const key of FIELDS) out[key] = record[key] ?? null;
  return out;
}

async function main() {
  const started = Date.now();
  let payload = { success: true };
  const rows = [];

  try {
    const args = parseArgs(process.argv.slice(2));
    const target = args.url.trim();
    process.stderr.write(`[recon] ${target}\n`);
    const { slug, finalUrl } = await resolveShortlink(target);
    process.stderr.write(`[resolve] ${target} -> ${finalUrl}\n`);

    const record = cleanRecord({ short_url: target, alias: slug, final_url: finalUrl });
    if (!/^https?:\/\//i.test(record.final_url || '')) {
      throw new Error('field final_url tidak valid');
    }
    if (!record.alias) throw new Error('field alias kosong');

    if (rows.length < args.limit) rows.push(record);
    process.stderr.write(`[ok] ${record.final_url}\n`);
  } catch (err) {
    payload = { success: false, error: err && err.message ? err.message : String(err) };
  }

  payload.total = rows.length;
  payload.data = rows;
  const elapsed = ((Date.now() - started) / 1000).toFixed(2);
  process.stderr.write(`[done] ${rows.length} record dalam ${elapsed}s\n`);
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  if (!payload.success) process.exit(1);
}

module.exports = { resolveShortlink };

if (require.main === module) main().catch((err) => {
  const payload = {
    success: false,
    error: err && err.message ? err.message : String(err),
    total: 0,
    data: [],
  };
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  process.exit(1);
});
