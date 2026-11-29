# PrimoMEMEs (`primo-memes`)

**Owner:** Primo IT Tech LLC (Jupiter, FL) · **Port:** `127.0.0.1:4196` · **Version:** 2.1.0 · *formerly PrimoImageSnatcher*

Make memes on your own PC, and snatch the visual style of any image so new memes match it.

## Meme Studio (first tab)
1. **Picture:** **Load image**, paste (Ctrl+V), drag a file onto the canvas, **Use snatched image**, or **Blank canvas** (square / portrait / story / wide).
2. **Style & colors:** pick a preset or one of your snatched styles. Its colors become swatches and new text uses its font and colors. **Custom** opens a color picker. The selected color goes to the brush and to the selected text (**Fill** / **Outline**).
3. **Text:** type a caption, then click **+ Top / + Middle / + Bottom**. Drag to move. Set font, size, outline, rotation and ALL CAPS; **Duplicate**, **Replace text** or **Delete** it.
4. **Draw:** switch to **✎ Draw** (or press B) and drag. Change brush size, or **Clear drawing**.
5. **Rotate / flip** the whole picture with ⟲ ⟳ ⇋ ⇅. Text and drawings move with it.
6. **Watermark:** on by default, `@nilknarf1972`. Change the text, corner, opacity or size; settings are remembered in this browser.
7. **Download PNG** (full resolution, up to 2048 px) or **Copy image**.

8. **Post to social:** pick X, Instagram, Truth Social, Facebook, TikTok, Threads, LinkedIn, Bluesky or Pinterest and a post type. The preview shows the exact size; choose *Fit · blurred background* (keeps everything) or *Fill* (crops). **Download for …** exports the right size, file type and file-size limit; **Open …** opens the post page and copies your caption; **Share…** uses the Windows share sheet. You attach the file and post it yourself (specs live in `public/social.js`).

Shortcuts: V move · B draw · Ctrl+Z undo · Ctrl+Y redo · Delete removes the selected text · arrow keys nudge it (Shift = bigger steps) · double-click text to replace it.

## Built-in presets
Classic Impact Meme · Red Editorial Infographic · Neon Night · Retro Newsprint · Pastel Pop. Presets are read-only and listed first in the library (`src/presets.mjs`).

## Snatch a style
1. Drop, choose or paste an image (downscaled to 1600 px before upload).
2. Run the forensic prompt on Gemini (`GEMINI_MODEL`; `gemini-3.8-flash` works on the free tier, `gemini-4-neon` needs billing), Claude, Grok / xAI, or local Ollama (no key, needs a vision model).
3. The result is checked against the 7-layer schema and saved to `data/styles/`. It then appears in the Studio's style list.

No API key, or the model is busy? Click **Copy prompt**, paste it into the Gemini app with your image, then paste the JSON reply back and click **Check**.

The Studio's **AI image prompt** section builds a prompt for Gemini or any image generator from a style, your subject and captions.

## Setup
```powershell
cd C:\projects\PrimoMEMEs
copy .env.example .env   # paste GEMINI_API_KEY / ANTHROPIC_API_KEY / XAI_API_KEY (Ollama needs no key)
npm start                # or double-click Start-PrimoMEMEs.bat → http://127.0.0.1:4196
npm test
```

## Privacy & security
- API keys live only in the git-ignored `.env`. They are sent in request headers, never in URLs, responses or logs.
- Meme editing happens entirely in the browser; pictures leave the PC only when you run a style extraction with an online provider.
- The library stores style JSON plus a small thumbnail, not the original image. `data/` is git-ignored.
- The server binds to `127.0.0.1`, blocks cross-site writes, caps requests at 12 MB and sends a strict CSP. Model output is rendered as text only.

## Files
`server.mjs` (zero-dependency HTTP server) · `src/forensic.mjs` (prompt, schema check, prompt composer) · `src/providers.mjs` (Gemini / Claude / Grok / Ollama) · `src/library.mjs` (saved styles) · `src/presets.mjs` (built-in presets) · `public/studio.js` (Meme Studio) · `public/app.js` (tabs, snatch, library) · `test/`
