# ChangeLOG — PrimoImageSnatcher (`primo-image-snatcher`)

Version & build history for **PrimoImageSnatcher** under the Primo IT Tech LLC **Schema v1.1.0** standard (declared `productVersion: 1.0.0`).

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
