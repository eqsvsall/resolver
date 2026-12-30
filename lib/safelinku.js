/**
𝗡𝗮𝗺𝗲 : Safelinku Bypass
𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Kuro
𝗕𝗮𝘀𝗲 : https://sfl(.)gl
𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbFJGhCF6sn1Y9DlT01H
**/

const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');

const creator = 'Kuro';
const source = 'https://whatsapp.com/channel/0029VbFJGhCF6sn1Y9DlT01H';
const BASE = 'https://tutwuri.id';
const APP = 'https://app.khaddavi.net';
const HOSTS = ['sfl.gl', 'safelinku.net', 'safelinkku.com', 'tutwuri.id'];
const HEAD = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
  'accept-language': 'id-ID,id;q=0.9'
};
const resultCache = new Map();

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const makeJar = () => {
  const jar = new Map();

  return {
    save(url, headers) {
      const host = new URL(url).hostname;
      if (!jar.has(host)) jar.set(host, new Map());

      for (const line of headers['set-cookie'] || []) {
        const pair = String(line).split(';')[0];
        const i = pair.indexOf('=');
        if (i > 0) jar.get(host).set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header(url) {
      const m = jar.get(new URL(url).hostname);
      return m ? [...m.entries()].map(([k, v]) => k + '=' + v).join('; ') : '';
    },
    get(url, name) {
      const m = jar.get(new URL(url).hostname);
      return m ? decodeURIComponent(m.get(name) || '') : '';
    }
  };
};

const request = async (jar, method, url, data, referer, tries = 3) => {
  for (let i = 1; ; i++) {
    let res;

    try {
      res = await axios({
        method,
        url,
        data,
        timeout: 20000,
        maxRedirects: 0,
        validateStatus: () => true,
        headers: {
          ...HEAD,
          accept: data ? 'application/json' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          cookie: jar.header(url),
          ...(referer ? { referer } : {}),
          ...(data ? { 'content-type': 'application/json', origin: new URL(url).origin } : {})
        }
      });
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(i * 1000);
      continue;
    }

    jar.save(url, res.headers);

    if (![429, 502, 503, 504].includes(res.status) || i >= tries) return res;

    const wait = Number(res.headers['retry-after']) * 1000 || i * 1500;
    if (wait > 10000) return res;
    await sleep(wait);
  }
};

const sessionToken = (xsrf) => {
  const raw = [
    'webgl:ANGLE (Qualcomm, Adreno (TM) 610, OpenGL ES 3.2)|Google Inc. (Qualcomm)|23|23',
    'audio:0.000123456789',
    'canvas:1a2b3c4d',
    'fonts:1000100001000100000000010',
    'system:8,8,Linux armv8l,5,1,1',
    'env:Asia/Makassar,id-ID,412,915,24,-480,24',
    'network:4g|10|50'
  ].join('||');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const suffix = '#' + Buffer.from(hash).toString('base64');

  return xsrf.slice(0, 128 - suffix.length) + suffix;
};

const openSession = async (jar, article) => {
  const xsrf = jar.get(article, 'XSRF-TOKEN');
  if (!xsrf) throw new Error('session: XSRF-TOKEN kosong');

  const r = await request(jar, 'post', APP + '/api/session', { _token: sessionToken(xsrf) }, article);
  if (r.status !== 200 || !r.data || !r.data.step) {
    throw new Error('session: HTTP ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 200));
  }
  if (r.data.captcha) throw new Error('session: butuh captcha ' + r.data.captcha);
  if (r.data.passcode) throw new Error('session: butuh passcode');

  return r.data;
};

const destination = async (jar, readyUrl, referer) => {
  const ready = new URL(readyUrl);
  const alt = BASE + ready.pathname + ready.search;
  const r = await request(jar, 'get', alt, null, referer);
  if (r.status !== 200) throw new Error('ready: HTTP ' + r.status);

  const m = String(r.data).match(/window\.location\.href\s*=\s*"([^"]+)"/);
  if (!m) throw new Error('ready: link tujuan tidak ditemukan');

  return m[1].replace(/\\\//g, '/');
};

const actions = {
  bypass: {
    sampleInput: 'https://sfl.gl/gOfplaB',
    run: async (input) => {
      if (!input) return err('url kosong');

      let target;

      try {
        target = new URL(String(input).trim());
      } catch (e) {
        return err('url tidak valid');
      }

      if (!HOSTS.some((h) => target.hostname === h || target.hostname.endsWith('.' + h))) {
        return err('host tidak didukung: ' + target.hostname);
      }

      const jar = makeJar();

      try {
        if (target.pathname === '/ready/go') {
          const url = await destination(jar, target.toString(), BASE + '/');
          return ok({ input: target.toString(), url, cache: false });
        }

        const alias = target.pathname.split('/').filter(Boolean)[0];
        if (!alias) return err('alias kosong');

        if (resultCache.has(alias)) {
          return ok({ input: target.toString(), alias, url: resultCache.get(alias), cache: true });
        }

        const start = await request(jar, 'get', BASE + '/' + encodeURIComponent(alias));
        if (start.status !== 200) return err('start: HTTP ' + start.status);

        const $ = cheerio.load(String(start.data));
        const action = $('form#form').attr('action') || $('form').first().attr('action');
        const ray = $('input[name="ray_id"]').attr('value');
        if (!action || !ray) return err('start: form ray_id tidak ditemukan');

        const redir = await request(
          jar,
          'get',
          action + '?ray_id=' + encodeURIComponent(ray) + '&alias=' + encodeURIComponent(alias),
          null,
          BASE + '/' + alias
        );
        if (!redir.headers.location) return err('redirect: HTTP ' + redir.status);

        const article1 = new URL(redir.headers.location, action).toString();
        await request(jar, 'get', article1, null, BASE + '/' + alias);

        const s1 = await openSession(jar, article1);
        if (s1.step !== 1) return err('session: step tidak terduga ' + s1.step);

        const verify = await request(jar, 'post', APP + '/api/verify', { _a: 0 }, article1);
        if (verify.status !== 200 || !verify.data || verify.data.message !== 'OK') {
          return err('verify: HTTP ' + verify.status + ' ' + JSON.stringify(verify.data).slice(0, 200));
        }

        const next = new URL(verify.data.target || '/redirect.php', APP).toString();
        const redir2 = await request(jar, 'get', next, null, article1);
        if (!redir2.headers.location) return err('redirect2: HTTP ' + redir2.status);

        const article2 = new URL(redir2.headers.location, APP).toString();
        await request(jar, 'get', article2, null, article1);

        const s2 = await openSession(jar, article2);
        if (s2.step !== 2) return err('session2: step tidak terduga ' + s2.step);

        const key = Math.floor(Math.random() * 1000);
        const size = (412 + key) * 2 + '.' + (915 + key) * 2;
        const go = await request(jar, 'post', APP + '/api/go', { key, size, ado: null }, article2);
        if (go.status !== 200 || !go.data || !go.data.url) {
          return err('go: HTTP ' + go.status + ' ' + JSON.stringify(go.data).slice(0, 200));
        }

        const url = await destination(jar, go.data.url, article2);
        if (!/^https?:\/\//.test(url)) return err('ready: url tujuan tidak valid');

        resultCache.set(alias, url);
        return ok({ input: target.toString(), alias, url, cache: false });
      } catch (e) {
        return err('bypass: ' + ((e && e.message) || e));
      }
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js bypass <url safelinku>');
    console.log(' node scrape.js test');
    return;
  }

  const fail = (e) => ({ ok: false, status: 500, creator, source, data: { message: String((e && e.message) || e) } });
  const has = (name) => Object.prototype.hasOwnProperty.call(actions, name);
  const cache = {};

  const parseFlags = (arr) => {
    const flags = {};
    const pos = [];

    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];

      if (!a.startsWith('--')) {
        pos.push(a);
        continue;
      }

      const eq = a.indexOf('=');
      const next = arr[i + 1];

      if (eq > -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (next !== undefined && !next.startsWith('--')) flags[a.slice(2)] = arr[++i];
      else flags[a.slice(2)] = true;
    }

    return { flags, pos };
  };

  const getSample = async (name) => {
    const a = actions[name];

    for (const n of (a.needs || [])) {
      const r = await runSample(n);
      if (!r || r.ok !== true) throw new Error('butuh ' + n + ': ' + ((r && r.data && r.data.message) || 'gagal'));
    }

    return typeof a.sampleInput === 'function' ? a.sampleInput(cache) : a.sampleInput;
  };

  const runSample = async (name) => {
    if (!cache[name]) {
      try {
        cache[name] = await actions[name].run(await getSample(name), {});
      } catch (e) {
        cache[name] = fail(e);
      }
    }

    return cache[name];
  };

  const print = (out) => {
    console.log(JSON.stringify(out, null, 2));
    if (!out.ok) process.exitCode = 1;
  };

  const command = argv[0].startsWith('--') ? null : argv[0];
  const { flags, pos } = parseFlags(command ? argv.slice(1) : argv);

  if (command && has(command)) {
    let result;

    try {
      const input = pos.length ? pos.join(' ') : await getSample(command);
      result = await actions[command].run(input, flags);
    } catch (e) {
      result = fail(e);
    }

    return print(result);
  }

  if (command === 'test') {
    const data = {};
    let allOk = true;

    for (const name of Object.keys(actions)) {
      const r = await runSample(name);

      if (!r || r.ok !== true) {
        allOk = false;
        data[name] = { message: (r && r.data && r.data.message) || 'gagal' };
      } else {
        data[name] = r.data;
      }
    }

    const out = { ok: allOk, status: allOk ? 200 : 500, creator, source, data };
    const allowEmpty = Object.keys(actions).filter((n) => actions[n].allowEmpty);
    if (allowEmpty.length) out.allowEmpty = allowEmpty;

    return print(out);
  }

  print({ ok: false, status: 400, creator, source, data: { message: 'Action tidak dikenal: ' + argv[0] + '. Pilihan: ' + Object.keys(actions).join(', ') } });
}

if (require.main === module) main();
