# ChangeLOG — PrimoMEMEs (`primo-memes`, formerly PrimoImageSnatcher)

Version & build history for **PrimoMEMEs** under the Primo IT Tech LLC **Schema v1.1.0** standard (declared `productVersion: 2.0.0`).

## [2.0.0] — 2026-11-29 (`Renamed to PrimoMEMEs + Meme Studio`)
**Summary:** The project is now **PrimoMEMEs** (folder `C:\projects\PrimoMEMEs`, same port `127.0.0.1:4196`). A new **Meme Studio** canvas editor is the first tab; style snatching, the library and the AI prompt builder are kept.
- **Meme Studio:** load, paste or drop an image, or start a blank canvas (square, portrait, story, wide). Add captions at the top, middle or bottom; drag to move; set font, size, outline, rotation, ALL CAPS, fill and outline color; duplicate, replace or delete text.
- **Color palette:** swatches from the selected style plus white and black, and a custom color picker. The selected color drives the brush and the selected text.
- **Draw:** freehand brush with adjustable size; clear drawing.
- **Rotate & flip:** lossless 90° left/right and horizontal/vertical flips; text and drawings move with the picture.
- **Watermark:** on by default with `@nilknarf1972`; text, corner or center, opacity and size are adjustable and remembered in this browser.
- **Undo/redo** (Ctrl+Z / Ctrl+Y), keyboard nudging, **Download PNG** at full resolution (up to 2048 px), **Copy image** to the clipboard.
- **5 built-in style presets** (read-only, listed first in the library): Classic Impact Meme, Red Editorial Infographic, Neon Night, Retro Newsprint, Pastel Pop. Each carries text defaults for the studio.
- **How to** tab with step-by-step instructions and shortcuts.
- Tests: 21/21 (`test/snatcher.test.mjs` + new `test/memes.test.mjs`). Still zero runtime dependencies; model output still rendered as text only.

## [1.1.1] — 2026-11-29 (`Clearer provider errors + Gemini 503 retry`)
**Summary:** Gemini 503 (high demand) is retried up to twice with backoff. 429 with `limit: 0` is not retried. User-facing errors now say when Google is busy, when a model needs billing, or when the xAI account is out of credits.
- **Gemini 503:** up to 2 retries (1s then 2s). After that: `Google is busy, try again in a minute`.
- **Gemini 429 `limit: 0`:** no retry; message is `this model needs billing`.
- **xAI:** credit / spending-limit / permission-denied credit errors map to `xAI account is out of credits`.
- Default `GEMINI_MODEL` in code is unchanged (`gemini-4-neon`). A live key may override this in the git-ignored `.env`.
## [1.1.0] — 2026-11-29 (`Grok/xAI + Ollama providers`)
**Summary:** Added optional Grok (xAI) and Ollama vision providers so extraction can run locally or via xAI, still with no runtime dependencies. Manual copy/paste remains available (15/15 tests).
- **Grok / xAI:** `XAI_API_KEY` + `XAI_MODEL` (default `grok-4.7`, from xAI docs; not confirmed against a real key). Uses `POST https://api.x.ai/v1/chat/completions` with a data-URL image. Key is sent only in the `Authorization` header.
- **Ollama:** no key. `OLLAMA_HOST` (default `http://127.0.0.1:11434`), `OLLAMA_MODEL` (default `llava`). Enabled by default; set `OLLAMA_ENABLED=0` to hide it. Unverified until a vision model is pulled. Errors clearly if Ollama is not reachable.
- **Repo:** local `git init` + first commit (no remote). `data/styles` user files stay git-ignored; folder kept with `.gitkeep`.
- **Suite:** added to `C:\projects\Start-Primo-Suite.ps1` on `127.0.0.1:4196`.

## [1.0.0] — 2026-11-29 (`Initial Release — 7-Layer Visual Style Extraction & Meme Prompt Builder`)
**Summary:** Upload or paste any image, extract a subject-free 7-layer `style.json`, save it to a local library, and build copy-ready meme prompts that reuse the same look (`127.0.0.1:4196`).
- **Forensic extraction:** Gemini (`GEMINI_MODEL`, default `gemini-4-neon`) or Claude (`ANTHROPIC_MODEL`). Manual copy/paste mode works with no key.
- **Schema check:** errors for missing layers, bad hex codes and bad percentages; warnings for drift (dominance not ~100%, guardrails not 5 items, seed not ~40 words, banned vague words).
- **Style library & meme composer:** file-based library with thumbnails and palette bars; prompt builder for subject, captions and aspect ratio, in short or full (`style.json`-injected) modes.
- **Security:** loopback bind, cross-site write block, 12 MB cap, CSP, keys header-only, path-safe ids; zero runtime dependencies; `node --test` suite with mocked providers.
