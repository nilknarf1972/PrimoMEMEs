# PrimoImageSnatcher (`primo-image-snatcher`)

**Owner:** Primo IT Tech LLC (Jupiter, FL) · **Port:** `127.0.0.1:4196` · **Version:** 1.1.0

Upload any image and get its visual style as a 7-layer `style.json`. Subject matter is stripped. Save styles to a library, then turn any saved style into a copy-ready prompt for a new meme or image. The subject and captions change; the look stays the same.

## How it works
1. **Reference:** drop, choose or paste (Ctrl+V) an image. It is downscaled to 1600 px in the browser before upload.
2. **Extract:** runs the forensic prompt on Gemini (default `gemini-4-neon`), Claude, Grok / xAI (default `grok-4.7`, unconfirmed without a key), or local Ollama (default `llava`, no key). The 7 layers are medium, palette, lighting & atmosphere, composition & camera, materials & geometry, typography and reproduction guardrails.
3. **Save & inject:** the result is checked against the schema, then saved to `data/styles/`. The **Make a meme** tab combines the style's 40-word seed, palette ratios, banned hues and must/never lists with your subject and captions.

No API key? Use **manual mode**: click **Copy prompt**, paste it into the Gemini app with your image, then paste the JSON reply back and click **Check**.

## Setup
```powershell
cd C:\projects\PrimoImageSnatcher
copy .env.example .env   # then paste GEMINI_API_KEY, ANTHROPIC_API_KEY, and/or XAI_API_KEY (Ollama needs no key)
npm start                # http://127.0.0.1:4196
npm test
```
If extraction fails with "model id not found", click **Check models** and set `GEMINI_MODEL` in `.env` to an id it lists.

## Privacy & security
- API keys live only in the git-ignored `.env`. They are sent in request headers, never in URLs, responses or logs.
- Images go only to the provider you pick. The library stores the JSON plus a small thumbnail, not the original image.
- The server binds to `127.0.0.1`, blocks cross-site writes and caps requests at 12 MB. Model output is rendered as text only.
- `data/` is git-ignored. Back it up with the rest of `C:\projects`.

## Files
`server.mjs` (zero-dependency HTTP server) · `src/forensic.mjs` (prompt, schema check, meme composer) · `src/providers.mjs` (Gemini / Claude / Grok / Ollama) · `src/library.mjs` (saved styles) · `public/` (UI) · `test/snatcher.test.mjs`
