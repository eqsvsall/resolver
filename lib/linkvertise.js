/**
𝗡𝗮𝗺𝗲 : Linkvertise Bypass
𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Kuro
𝗕𝗮𝘀𝗲 : https://linkvertise(.)com
𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029VbFJGhCF6sn1Y9DlT01H
**/

const creator = 'Kuro';
const source = 'https://whatsapp.com/channel/0029VbFJGhCF6sn1Y9DlT01H';
const HOSTS = ['linkvertise.com', 'link-to.net', 'link-hub.net', 'link-target.org', 'link-target.net', 'link-center.net', 'direct-link.net'];
const cache = new Map();

const ok = (data) => ({ ok: true, status: 200, creator, source, data });
const err = (m) => ({ ok: false, status: 500, creator, source, data: { message: String(m) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = process.env.DEBUG ? (...a) => console.error('[' + ((Date.now() - t0) / 1000).toFixed(1) + 's]', ...a) : () => {};

async function clickText(page, texts, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const hit = await page.evaluate((list) => {
      const visible = (e) => {
        const r = e.getBoundingClientRect();
        const st = getComputedStyle(e);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.1 && !e.disabled;
      };
      const area = (e) => {
        const r = e.getBoundingClientRect();
        return r.width * r.height;
      };
      const groups = [
        [...document.querySelectorAll('button, a, [role="button"]')],
        [...document.querySelectorAll('div, span')]
      ];
      for (const els of groups) {
        for (const want of list) {
          const exact = els.filter((e) => visible(e) && e.textContent.trim().toLowerCase() === want).sort((a, b) => area(a) - area(b));
          const starts = els.filter((e) => visible(e) && e.textContent.trim().toLowerCase().startsWith(want)).sort((a, b) => area(a) - area(b));
          const el = exact[0] || starts[0];
          if (el) {
            el.scrollIntoView({ block: 'center' });
            const r = el.getBoundingClientRect();
            return { want, x: r.x + r.width / 2, y: r.y + r.height / 2, text: el.textContent.trim().slice(0, 60) };
          }
        }
      }
      return null;
    }, texts).catch(() => null);
    if (hit) {
      await page.mouse.click(hit.x, hit.y).catch(() => {});
      log('klik', hit.want, JSON.stringify(hit.text), Math.round(hit.x) + ',' + Math.round(hit.y));
      return true;
    }
    await sleep(1000);
  }
  return false;
}

const actions = {
  bypass: {
    sampleInput: 'https://linkvertise.com/4754615/5E9buBpxymsb',
    run: async (input) => {
      if (!input) return err('url kosong');
      let u;
      try {
        u = new URL(input);
      } catch (e) {
        return err('url tidak valid');
      }
      const host = u.hostname.replace(/^www\./, '');
      if (!HOSTS.some((h) => host === h || host.endsWith('.' + h))) return err('host tidak didukung: ' + host);
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length < 2) return err('url tidak valid, butuh /<userId>/<slug>');
      const accessUrl = 'https://linkvertise.com/access/' + parts[parts.length - 2] + '/' + parts[parts.length - 1];
      const key = parts[parts.length - 2] + '/' + parts[parts.length - 1];
      if (cache.has(key)) return ok({ input, url: cache.get(key), cache: true });
      let puppeteer;
      try {
        puppeteer = require('puppeteer-core');
      } catch (e) {
        return err('puppeteer-core belum terinstall');
      }
      const exe = process.env.PUPPETEER_EXECUTABLE_PATH;
      if (!exe) return err('export PUPPETEER_EXECUTABLE_PATH dulu');
      let browser;
      try {
        browser = await puppeteer.launch({
          executablePath: exe,
          headless: true,
          args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-zygote', '--disable-blink-features=AutomationControlled']
        });
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36');
        await page.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
        page.on('response', (r) => {
          if (r.url().includes('publisher.linkvertise.com/graphql')) log('graphql', r.status());
        });
        log('buka', accessUrl);
        await page.goto(accessUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        log('judul', await page.title());
        await clickText(page, ['watch ads'], 20000);
        const btns = await page.evaluate(() => [...document.querySelectorAll('button, a, [role="button"]')].map((e) => {
          const r = e.getBoundingClientRect();
          return e.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) + ' @' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height);
        }).filter((t) => t.length > 8));
        log('tombol:', btns.join(' || '));
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        let cont = false;
        for (let k = 0; k < 3 && !cont; k++) {
          cont = await clickText(page, ['continue'], 5000);
          if (!cont) {
            await clickText(page, ['watch ads'], 5000);
            await sleep(1500);
          }
        }
        log('continue', cont);
        log('setelah continue', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)).catch(() => ''));
        for (let i = 1; i <= 6; i++) {
          const before = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 220)).catch(() => '');
          log('sebelum skip ke-' + i, before);
          const skipped = await clickText(page, ['skip ad'], 30000);
          log('skip ke-' + i, skipped);
          if (!skipped) break;
          await sleep(1000);
          let ready = false;
          for (let w = 0; w < 10 && !ready; w++) {
            ready = await page.evaluate(() => document.body.innerText.toLowerCase().includes('content is ready') || document.body.innerText.toLowerCase().includes('open here')).catch(() => false);
            if (!ready) await sleep(1000);
          }
          if (ready) break;
        }
        const targetPromise = new Promise((resolve) => {
          browser.once('targetcreated', async (t) => {
            const p = await t.page().catch(() => null);
            resolve(p ? p.url() : t.url());
          });
          setTimeout(() => resolve(null), 30000);
        });
        const opened = await clickText(page, ['open here'], 30000);
        log('open here', opened);
        const target = await targetPromise;
        await sleep(1000);
        const pages = await browser.pages();
        const finalUrl = target || (pages[pages.length - 1] && pages[pages.length - 1].url());
        log('FINAL', finalUrl);
        log('semua tab', pages.map((p) => p.url()).join(' | '));
        if (!finalUrl || finalUrl.includes('linkvertise.com/access/')) return err('url tujuan tidak ketangkap');
        cache.set(key, finalUrl);
        return ok({ input, url: finalUrl, cache: false });
      } catch (e) {
        return err(e.message || e);
      } finally {
        if (browser) await browser.close().catch(() => {});
      }
    }
  }
};

module.exports = { actions, creator, source };

async function main() {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage:');
    console.log(' node scrape.js bypass <url linkvertise>');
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
