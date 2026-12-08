# PrimoMEMEs (`primo-memes`)

**Owner:** Primo IT Tech LLC (Jupiter, FL) · **Live Public Demo:** [primoittech.com/primomemes/](https://primoittech.com/primomemes/) · **Version:** `2.2.1` · **Zero Dependencies (Node 20+)**

Create memes locally in your browser, **snatch the 7-layer visual style of any reference image using Grok / xAI Vision API (`XAI_API_KEY`)** (plus Gemini, Claude, or local Ollama), and export platform-sized images & videos for X, Instagram, TikTok, Threads, Bluesky, Facebook, LinkedIn, Truth Social, and Pinterest.

![PrimoMEMEs Desktop Workspace](docs/screenshot-desktop.png)

> **Highlights:** Zero npm dependencies · Installable offline PWA · Multi-provider Vision AI (`xAI / Grok`, `Gemini`, `Claude`, `Ollama`) · Local read-only Media Prep · Distinct Fit/Fill exports · **29/29 automated tests passing** (`npm test`) · All rights reserved (source-available showcase by Primo IT Tech LLC).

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


## Media Prep (local folders)
1. Open **04 Media Prep** and choose a folder. The app lists recognized images and videos (including subfolders), sizes and file counts. Nothing is converted during this scan.
2. Select an original in the list. Pick a platform, post type and framing: **Fit** keeps the entire frame; **Fill** crops the edges.
3. Choose **Prepare preview**. Compare **Original (read-only)** and **Prepared copy**, then choose **Download prepared copy**. The browser downloads a separately named file. Repeat for additional items.
4. Use current Edge or Chrome on Windows. JPEG/PNG image exports use the preset size limit. Some source formats can be listed but not decoded; animated images export as stills. Video export is single-file, in real time, and limited to 3-minute clips. Stay on the visible app tab. It exports MP4 where supported and otherwise WebM. Presets set frame dimensions, not platform eligibility; check the platform's upload rules, especially if the result is WebM. No media in this tab goes to the server or an AI provider.

## Install as an app
Open http://127.0.0.1:4196 in Edge or Chrome. Use the install icon in the address bar or the browser menu's **Install this site as an app** option. The app shell is cached after the first successful visit. Media Prep can reopen offline; you'll need to reselect your folder. Style-library data and AI extraction require the server and, for online AI providers, a connection. Existing saved styles are not copied into the offline cache.

## Private remote setup (not deployed)
- For personal access from trusted devices, keep the Node server on 127.0.0.1:4196 and use [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve), not Funnel. The Windows host must stay on, the app must be running, and both devices must join the authorized Tailscale network. Configure the network policy so only approved users/devices can reach this service. Use the assigned HTTPS origin and test that an unapproved device is denied before relying on remote access.
- For a version that works while the PC is asleep, use a Node-capable, always-on host, Node 20 or later, a private persistent volume for the style library, and access control at the HTTPS reverse proxy before exposing any route. Keep provider keys server-side in protected environment variables, and never copy the local .env to a public web directory. Do not expose the server directly: it has no multi-user authentication or quota protections. The public demo above stays safe only because the gateway allow-lists the free endpoints. Static file hosting alone does not run its API.
- Browser-picked files stay on the device that selected them, not on the Windows host. The separate **Snatch a style** feature can send a chosen image to the configured provider when you explicitly run it.

## GitHub
Public repo: https://github.com/nilknarf1972/PrimoMEMEs (`master`). Never commit .env, saved media, user styles, or generated artifacts; `.gitignore` covers them.

## Public demo (primoittech.com/primomemes/)
The Universal Portfolio Gateway (`C:\projects\primo-portfolio-gateway.js`, :8090) proxies `/primomemes/` to this server on 127.0.0.1:4196. Public visitors get a free demo: `/api/config` reports no AI providers, the library shows built-in presets only, and AI extraction, model listing, saving and deleting styles return 403. The signed-in gateway operator gets the full app. The front end uses relative URLs so it works at `/` and under `/primomemes/`. The public listing is controlled by `C:\projects\.logs\public-projects.json` (slug `primomemes`).

## Browser verification
Run **npm test** for the Node regression suite. For the Windows Edge smoke test, with FFmpeg and FFprobe on PATH, run **node test/browser-smoke.mjs**. It tests in a separate temporary browser profile with synthetic fixtures, not your files.

## Privacy & security
- API keys live only in the git-ignored `.env`. They are sent in request headers, never in URLs, responses or logs.
- Meme editing happens entirely in the browser; pictures leave the PC only when you run a style extraction with an online provider.
- The library stores style JSON plus a small thumbnail, not the original image. `data/` is git-ignored.
- The server binds to `127.0.0.1`, blocks cross-site writes, caps requests at 12 MB and sends a strict CSP. Model output is rendered as text only.

## Files
`server.mjs` (zero-dependency HTTP server) · `src/forensic.mjs` (prompt, schema check, prompt composer) · `src/providers.mjs` (Gemini / Claude / Grok / Ollama) · `src/library.mjs` (saved styles) · `src/presets.mjs` (built-in presets) · `public/studio.js` (Meme Studio) · `public/app.js` (tabs, snatch, library) · `test/`
