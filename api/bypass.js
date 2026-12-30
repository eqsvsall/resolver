const safelinku = require('../lib/safelinku');
const linkvertise = require('../lib/linkvertise');
const move2link = require('../lib/move2link');

const SERVICES = [
  { name: 'Safelinku', hosts: ['sfl.gl', 'safelinku.net', 'safelinkku.com', 'tutwuri.id'], run: (u) => safelinku.actions.bypass.run(u) },
  { name: 'Linkvertise', hosts: ['linkvertise.com', 'link-to.net', 'link-hub.net', 'link-target.org', 'link-target.net', 'link-center.net', 'direct-link.net'], run: runLinkvertise },
  { name: 'Move2link', hosts: ['move2link.co', 'move2link.com'], run: async (u) => ({ ok: true, data: { url: (await move2link.resolveShortlink(u)).finalUrl } }) },
];

async function runLinkvertise(url) {
  if (process.env.VERCEL) {
    const chromium = (await import('@sparticuz/chromium')).default;
    process.env.PUPPETEER_EXECUTABLE_PATH = await chromium.executablePath();
    process.env.CHROME_ARGS = JSON.stringify(chromium.args);
  }
  return linkvertise.actions.bypass.run(url);
}

// best effort only: each serverless instance keeps its own count
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 8;
}

module.exports = async (req, res) => {
  const fail = (status, message) => res.status(status).json({ ok: false, message });
  if (req.method !== 'POST') return fail(405, 'Pakai POST');
  if (limited(String(req.headers['x-forwarded-for'] || '').split(',')[0])) return fail(429, 'Terlalu sering, tunggu semenit');

  let url;
  try {
    url = new URL(String((req.body || {}).url || '').trim());
  } catch {
    return fail(400, 'Link tidak valid');
  }
  if (!/^https?:$/.test(url.protocol)) return fail(400, 'Link tidak valid');

  const host = url.hostname.replace(/^www\./, '');
  const service = SERVICES.find((s) => s.hosts.some((h) => host === h || host.endsWith('.' + h)));
  if (!service) return fail(400, 'Situs ini belum didukung');

  const start = Date.now();
  try {
    const out = await service.run(url.toString());
    const result = out && out.data && out.data.url;
    if (!out.ok || !/^https?:\/\//i.test(result || '')) return fail(502, (out.data && out.data.message) || 'Gagal bypass');
    res.status(200).json({ ok: true, service: service.name, url: result, seconds: +((Date.now() - start) / 1000).toFixed(1) });
  } catch (e) {
    fail(502, e.message || 'Gagal bypass');
  }
};
