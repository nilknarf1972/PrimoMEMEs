// PrimoMEMEs: snatch the visual style of any image as style.json, then make memes with it (text, drawing, watermark, presets).
// Zero runtime dependencies. Binds to 127.0.0.1 by default; API keys stay server-side.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadDotEnv } from './src/env.mjs';
import { FORENSIC_PROMPT, extractJson, validateStyle, composeMemePrompt } from './src/forensic.mjs';
import { providerConfig, runExtraction, listGeminiModels } from './src/providers.mjs';
import { createLibrary } from './src/library.mjs';
import { getPreset, presetSummaries } from './src/presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MAX_BODY_BYTES = 12 * 1024 * 1024;

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/app.css': ['app.css', 'text/css; charset=utf-8'],
  '/studio.js': ['studio.js', 'text/javascript; charset=utf-8'],
  '/social.js': ['social.js', 'text/javascript; charset=utf-8'],
  '/media.js': ['media.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/app.webmanifest': ['app.webmanifest', 'application/manifest+json; charset=utf-8'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png']
};

export function loadBuildInfo() {
  const stampPath = path.join(__dirname, 'artifacts', 'ops', 'build-info.json');
  const genScript = path.join(__dirname, 'scripts', 'gen-build-info.mjs');
  if (!fs.existsSync(stampPath) && fs.existsSync(genScript)) {
    try {
      spawnSync(process.execPath, [genScript, '--cwd', __dirname], { timeout: 8000, windowsHide: true });
    } catch {}
  }
  try {
    if (fs.existsSync(stampPath)) return JSON.parse(fs.readFileSync(stampPath, 'utf8'));
  } catch {}
  return { schemaVersion: '1.1.0', org: 'Primo IT Tech LLC', app: 'primo-memes', productVersion: '2.2.0', headerStamp: '1.0.0+local' };
}

function isCrossSiteWrite(req) {
  if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;
  try {
    const o = new URL(origin).hostname.toLowerCase();
    const h = String(req.headers.host || '').split(':')[0].toLowerCase();
    const loop = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
    return !(o === h || (loop.has(o) && loop.has(h)));
  } catch {
    return true;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        const err = new Error('Image too large (max 12 MB request)');
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

/**
 * @param {object} opts
 * @param {Record<string,string|undefined>} [opts.env]  environment (keys) — defaults to process.env + .env
 * @param {typeof fetch} [opts.fetchFn]                 injectable for tests
 * @param {string} [opts.dataDir]                       where saved styles live
 */
export function createServer({ env = process.env, fetchFn = fetch, dataDir = path.join(__dirname, 'data', 'styles') } = {}) {
  const library = createLibrary(dataDir);
  const buildInfo = loadBuildInfo();
  const baseHeaders = {
    'X-App-Build': buildInfo.headerStamp || '1.0.0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  };
  const send = (res, status, payload) => {
    res.writeHead(status, { ...baseHeaders, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const p = url.pathname;
    try {
      if (req.method === 'GET' && STATIC[p]) {
        const [file, type] = STATIC[p];
        res.writeHead(200, {
          ...baseHeaders,
          'Content-Type': type,
          'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'"
        });
        fs.createReadStream(path.join(__dirname, 'public', file)).pipe(res);
        return;
      }
      if (req.method === 'GET' && p === '/favicon.ico') {
        res.writeHead(204, baseHeaders);
        res.end();
        return;
      }
      if (req.method === 'GET' && (p === '/api/version' || p === '/api/health')) return send(res, 200, { status: 'ok', build: buildInfo });
      if (req.method === 'GET' && p === '/api/config') {
        const cfg = providerConfig(env);
        return send(res, 200, {
          ok: true,
          providers: Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, { enabled: v.enabled, model: v.model, label: v.label }]))
        });
      }
      if (req.method === 'GET' && p === '/api/prompt') return send(res, 200, { ok: true, prompt: FORENSIC_PROMPT });
      if (req.method === 'GET' && p === '/api/models') {
        const cfg = providerConfig(env);
        if (!cfg.gemini.enabled) return send(res, 400, { ok: false, error: 'GEMINI_API_KEY is not set in .env' });
        const ids = await listGeminiModels({ apiKey: env.GEMINI_API_KEY.trim(), fetchFn });
        return send(res, 200, { ok: true, configured: cfg.gemini.model, configuredAvailable: ids.includes(cfg.gemini.model), models: ids });
      }
      if (req.method === 'GET' && p === '/api/styles') return send(res, 200, { ok: true, styles: [...presetSummaries(), ...library.list()] });
      const styleMatch = p.match(/^\/api\/styles\/([^/]+)$/);
      if (req.method === 'GET' && styleMatch) {
        const id = decodeURIComponent(styleMatch[1]);
        const rec = getPreset(id) || library.get(id);
        return rec ? send(res, 200, { ok: true, record: rec }) : send(res, 404, { ok: false, error: 'Style not found' });
      }

      // Everything below writes or spends API quota: same-origin only.
      if (req.method !== 'GET' && isCrossSiteWrite(req)) return send(res, 403, { ok: false, error: 'Cross-site request blocked' });

      if (req.method === 'POST' && p === '/api/extract') {
        const body = await readJsonBody(req);
        const result = await runExtraction({
          provider: String(body.provider || ''),
          imageBase64: body.imageBase64,
          mimeType: String(body.mimeType || ''),
          env,
          fetchFn
        });
        return send(res, 200, { ok: true, provider: result.provider, model: result.model, style: result.style, check: validateStyle(result.style) });
      }
      if (req.method === 'POST' && p === '/api/validate') {
        const body = await readJsonBody(req);
        let style;
        try {
          style = extractJson(body.text ?? body.style);
        } catch (err) {
          return send(res, 200, { ok: true, style: null, check: { ok: false, errors: [err.message], warnings: [] } });
        }
        return send(res, 200, { ok: true, style, check: validateStyle(style) });
      }
      if (req.method === 'POST' && p === '/api/styles') {
        const body = await readJsonBody(req);
        const rec = library.save({ name: body.name, style: body.style, source: body.source, thumbnail: body.thumbnail });
        return send(res, 201, { ok: true, record: rec });
      }
      if (req.method === 'DELETE' && styleMatch) {
        if (getPreset(decodeURIComponent(styleMatch[1]))) return send(res, 403, { ok: false, error: 'Built-in presets cannot be deleted' });
        const removed = library.remove(decodeURIComponent(styleMatch[1]));
        return removed ? send(res, 200, { ok: true }) : send(res, 404, { ok: false, error: 'Style not found' });
      }
      if (req.method === 'POST' && p === '/api/compose') {
        const body = await readJsonBody(req);
        const style = body.styleId ? (getPreset(String(body.styleId)) || library.get(String(body.styleId)))?.style : body.style;
        if (!style) return send(res, 404, { ok: false, error: 'Style not found' });
        const prompt = composeMemePrompt(style, {
          subject: body.subject,
          topText: body.topText,
          bottomText: body.bottomText,
          aspectRatio: body.aspectRatio,
          mode: body.mode === 'full' ? 'full' : 'short'
        });
        return send(res, 200, { ok: true, prompt });
      }
      return send(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
      if (status === 500) console.error('[PrimoMEMEs]', err.message);
      if (!res.headersSent) send(res, status, { ok: false, error: status === 500 ? 'Internal error' : err.message });
      else res.end();
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadDotEnv(path.join(__dirname, '.env'));
  const port = Number(process.env.PORT || 4196);
  const host = process.env.HOST || '127.0.0.1';
  createServer().listen(port, host, () => {
    const cfg = providerConfig();
    const on = Object.entries(cfg).filter(([, v]) => v.enabled).map(([k, v]) => `${k} (${v.model})`);
    console.log(`[PrimoMEMEs] http://${host}:${port}  providers: ${on.length ? on.join(', ') : 'none (manual copy/paste mode)'}`);
  });
}
