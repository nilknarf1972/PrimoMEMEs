// Vision providers. Keys come from the server's environment only and are sent in headers, never in URLs or replies.
import { FORENSIC_PROMPT, extractJson } from './forensic.mjs';

export const SUPPORTED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const XAI_CHAT_URL = 'https://api.x.ai/v1/chat/completions';
const DEFAULT_OLLAMA_HOST = 'http://127.0.0.1:11434';

export const DEFAULT_MODELS = {
  // Gemini 4 Neon (released 2026-11-18). Override with GEMINI_MODEL if your key lists a different id.
  gemini: 'gemini-4-neon',
  anthropic: 'claude-sonnet-5-5',
  // xAI docs (checked 2026-11-29) recommend grok-4.7 for chat and document image understanding
  // on the OpenAI-compatible POST /v1/chat/completions endpoint. Not confirmed against a real key.
  xai: 'grok-4.7',
  // Classic Ollama vision model. Unverified until `ollama pull llava` (or another vision model) is run.
  ollama: 'llava'
};

function flagOn(value, defaultOn = true) {
  const raw = String(value ?? (defaultOn ? '1' : '0')).trim().toLowerCase();
  return !['0', 'false', 'no', 'off'].includes(raw);
}

export function providerConfig(env = process.env) {
  return {
    gemini: {
      enabled: Boolean(env.GEMINI_API_KEY?.trim()),
      model: env.GEMINI_MODEL?.trim() || DEFAULT_MODELS.gemini,
      label: 'Gemini'
    },
    anthropic: {
      enabled: Boolean(env.ANTHROPIC_API_KEY?.trim()),
      model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODELS.anthropic,
      label: 'Claude'
    },
    xai: {
      enabled: Boolean(env.XAI_API_KEY?.trim()),
      model: env.XAI_MODEL?.trim() || DEFAULT_MODELS.xai,
      label: 'Grok'
    },
    ollama: {
      enabled: flagOn(env.OLLAMA_ENABLED, true),
      model: env.OLLAMA_MODEL?.trim() || DEFAULT_MODELS.ollama,
      label: 'Ollama',
      host: (env.OLLAMA_HOST?.trim() || DEFAULT_OLLAMA_HOST).replace(/\/$/, '')
    }
  };
}

class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.statusCode = status;
  }
}

async function readError(res) {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.error?.type || (typeof body?.error === 'string' ? body.error : '');
  } catch {}
  return detail ? `${res.status}: ${detail}` : `HTTP ${res.status}`;
}

function checkImage(imageBase64, mimeType) {
  if (!SUPPORTED_MIME.includes(mimeType)) throw new ProviderError(`Unsupported image type ${mimeType}`, 400);
  if (typeof imageBase64 !== 'string' || !/^[A-Za-z0-9+/=\s]+$/.test(imageBase64) || imageBase64.length < 100) {
    throw new ProviderError('Image data must be base64', 400);
  }
}

function compactBase64(imageBase64) {
  return String(imageBase64).replace(/\s+/g, '');
}

function textFromOpenAIMessage(msg) {
  const c = msg?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('');
  return '';
}

export async function extractWithGemini({ apiKey, model, imageBase64, mimeType, fetchFn = fetch }) {
  checkImage(imageBase64, mimeType);
  const res = await fetchFn(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: FORENSIC_PROMPT }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
    })
  });
  if (!res.ok) {
    const hint = res.status === 404 ? ' (model id not found: set GEMINI_MODEL to an id from "Check models")' : '';
    throw new ProviderError(`Gemini ${await readError(res)}${hint}`, res.status === 429 ? 429 : 502);
  }
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) {
    const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || 'no text returned';
    throw new ProviderError(`Gemini returned no style (${reason})`);
  }
  return { style: extractJson(text), raw: text };
}

export async function extractWithAnthropic({ apiKey, model, imageBase64, mimeType, fetchFn = fetch }) {
  checkImage(imageBase64, mimeType);
  const res = await fetchFn(ANTHROPIC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBase64 } },
            { type: 'text', text: FORENSIC_PROMPT }
          ]
        }
      ]
    })
  });
  if (!res.ok) throw new ProviderError(`Claude ${await readError(res)}`, res.status === 429 ? 429 : 502);
  const data = await res.json();
  const text = (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text) throw new ProviderError('Claude returned no style');
  return { style: extractJson(text), raw: text };
}

/** Lists Gemini model ids that support generateContent, so the right GEMINI_MODEL can be picked. */
export async function listGeminiModels({ apiKey, fetchFn = fetch }) {
  const ids = [];
  let pageToken = '';
  for (let i = 0; i < 5; i++) {
    const url = `${GEMINI_BASE}/models?pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetchFn(url, { headers: { 'x-goog-api-key': apiKey } });
    if (!res.ok) throw new ProviderError(`Gemini ${await readError(res)}`);
    const data = await res.json();
    for (const m of data.models || []) {
      if ((m.supportedGenerationMethods || []).includes('generateContent')) ids.push(String(m.name).replace(/^models\//, ''));
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return ids;
}

export async function extractWithXai({ apiKey, model, imageBase64, mimeType, fetchFn = fetch }) {
  checkImage(imageBase64, mimeType);
  const dataUrl = `data:${mimeType};base64,${compactBase64(imageBase64)}`;
  const res = await fetchFn(XAI_CHAT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
            { type: 'text', text: FORENSIC_PROMPT }
          ]
        }
      ]
    })
  });
  if (!res.ok) {
    const hint = res.status === 404 ? ' (model id not found: set XAI_MODEL to an id your key can use)' : '';
    throw new ProviderError(`Grok ${await readError(res)}${hint}`, res.status === 429 ? 429 : 502);
  }
  const data = await res.json();
  const text = textFromOpenAIMessage(data?.choices?.[0]?.message);
  if (!text) throw new ProviderError('Grok returned no style');
  return { style: extractJson(text), raw: text };
}

export async function extractWithOllama({ host, model, imageBase64, mimeType, fetchFn = fetch }) {
  checkImage(imageBase64, mimeType);
  const base = String(host || DEFAULT_OLLAMA_HOST).replace(/\/$/, '');
  let res;
  try {
    res = await fetchFn(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        messages: [{ role: 'user', content: FORENSIC_PROMPT, images: [compactBase64(imageBase64)] }]
      })
    });
  } catch {
    throw new ProviderError(
      `Ollama is not reachable at ${base}. Install Ollama with a vision model (default llava), or set OLLAMA_ENABLED=0 to hide this provider.`,
      502
    );
  }
  if (!res.ok) {
    const hint = ' (if the model is missing, pull a vision model or set OLLAMA_MODEL)';
    throw new ProviderError(`Ollama ${await readError(res)}${hint}`, res.status === 429 ? 429 : 502);
  }
  const data = await res.json();
  const text = data?.message?.content || '';
  if (!text) throw new ProviderError('Ollama returned no style');
  return { style: extractJson(text), raw: text };
}

export async function runExtraction({ provider, imageBase64, mimeType, env = process.env, fetchFn = fetch }) {
  const cfg = providerConfig(env);
  if (provider === 'gemini') {
    if (!cfg.gemini.enabled) throw new ProviderError('GEMINI_API_KEY is not set in .env', 400);
    return { ...(await extractWithGemini({ apiKey: env.GEMINI_API_KEY.trim(), model: cfg.gemini.model, imageBase64, mimeType, fetchFn })), provider, model: cfg.gemini.model };
  }
  if (provider === 'anthropic') {
    if (!cfg.anthropic.enabled) throw new ProviderError('ANTHROPIC_API_KEY is not set in .env', 400);
    return { ...(await extractWithAnthropic({ apiKey: env.ANTHROPIC_API_KEY.trim(), model: cfg.anthropic.model, imageBase64, mimeType, fetchFn })), provider, model: cfg.anthropic.model };
  }
  if (provider === 'xai' || provider === 'grok') {
    if (!cfg.xai.enabled) throw new ProviderError('XAI_API_KEY is not set in .env', 400);
    return { ...(await extractWithXai({ apiKey: env.XAI_API_KEY.trim(), model: cfg.xai.model, imageBase64, mimeType, fetchFn })), provider: 'xai', model: cfg.xai.model };
  }
  if (provider === 'ollama') {
    if (!cfg.ollama.enabled) throw new ProviderError('Ollama is disabled (OLLAMA_ENABLED=0)', 400);
    return { ...(await extractWithOllama({ host: cfg.ollama.host, model: cfg.ollama.model, imageBase64, mimeType, fetchFn })), provider, model: cfg.ollama.model };
  }
  throw new ProviderError(`Unknown provider "${provider}"`, 400);
}