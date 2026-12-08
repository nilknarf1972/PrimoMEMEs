// Social media export targets for PrimoMEMEs. Pure data + math so it runs in the browser and in node tests.
// Sizes are the commonly recommended upload sizes as of late 2026 (Hootsuite, Buffer, Sprout Social, X API docs,
// HubSpot/Agorapulse publishing specs). `maxMB` is the platform's image upload limit; files are kept under it.
// Platforms change these often: re-check before relying on them for paid campaigns.

export const SOCIAL = [
  {
    id: 'x',
    name: 'X (Twitter)',
    url: 'https://x.com/intent/post',
    captionParam: 'text',
    captionMax: 280,
    note: 'PNG keeps caption text sharp; X compresses JPG harder. Up to 4 images per post.',
    types: [
      { id: 'landscape', label: 'Post · landscape 16:9', w: 1600, h: 900, format: 'image/png', maxMB: 5 },
      { id: 'square', label: 'Post · square 1:1', w: 1080, h: 1080, format: 'image/png', maxMB: 5 },
      { id: 'portrait', label: 'Post · portrait 4:5', w: 1080, h: 1350, format: 'image/png', maxMB: 5 },
      { id: 'header', label: 'Profile header 3:1', w: 1500, h: 500, format: 'image/jpeg', maxMB: 5 }
    ]
  },
  {
    id: 'instagram',
    name: 'Instagram',
    url: 'https://www.instagram.com/',
    captionMax: 2200,
    note: 'Portrait 4:5 takes the most feed space. Instagram accepts JPG/PNG up to 8 MB; JPG avoids re-encoding surprises. Posting from a PC: use the + Create button on instagram.com.',
    types: [
      { id: 'portrait', label: 'Feed · portrait 4:5 (best)', w: 1080, h: 1350, format: 'image/jpeg', maxMB: 8 },
      { id: 'square', label: 'Feed · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 8 },
      { id: 'landscape', label: 'Feed · landscape 1.91:1', w: 1080, h: 566, format: 'image/jpeg', maxMB: 8 },
      { id: 'story', label: 'Story / Reel cover 9:16', w: 1080, h: 1920, format: 'image/jpeg', maxMB: 8 }
    ]
  },
  {
    id: 'truth',
    name: 'Truth Social',
    url: 'https://truthsocial.com/',
    captionMax: null,
    note: 'Truth Social publishes no official image specs. Its timeline crops to about 16:9, so keep the subject centered; square also works for a single image.',
    types: [
      { id: 'landscape', label: 'Truth · landscape 16:9', w: 1200, h: 675, format: 'image/jpeg', maxMB: 8 },
      { id: 'square', label: 'Truth · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 8 }
    ]
  },
  {
    id: 'facebook',
    name: 'Facebook',
    url: 'https://www.facebook.com/',
    captionMax: null,
    note: 'Feed images up to 8 MB (JPG/PNG). Portrait 4:5 fills the most of the mobile feed.',
    types: [
      { id: 'portrait', label: 'Feed · portrait 4:5', w: 1080, h: 1350, format: 'image/jpeg', maxMB: 8 },
      { id: 'square', label: 'Feed · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 8 },
      { id: 'landscape', label: 'Feed · landscape 1.91:1', w: 1200, h: 630, format: 'image/jpeg', maxMB: 8 },
      { id: 'story', label: 'Story 9:16', w: 1080, h: 1920, format: 'image/jpeg', maxMB: 8 }
    ]
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    url: 'https://www.tiktok.com/upload',
    captionMax: 2200,
    note: 'TikTok photo posts want exactly 1080×1920 (or 1920×1080) as JPG/WebP. Keep text away from the bottom fifth, where the caption and buttons cover it.',
    types: [
      { id: 'photo', label: 'Photo post 9:16', w: 1080, h: 1920, format: 'image/jpeg', maxMB: 20 },
      { id: 'photo-wide', label: 'Photo post 16:9', w: 1920, h: 1080, format: 'image/jpeg', maxMB: 20 }
    ]
  },
  {
    id: 'threads',
    name: 'Threads',
    url: 'https://www.threads.com/',
    captionMax: 500,
    note: 'Square or portrait JPG/PNG up to 8 MB.',
    types: [
      { id: 'square', label: 'Post · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 8 },
      { id: 'portrait', label: 'Post · portrait 4:5', w: 1080, h: 1350, format: 'image/jpeg', maxMB: 8 }
    ]
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    url: 'https://www.linkedin.com/feed/',
    captionMax: 3000,
    note: 'JPG/PNG/GIF; 5 MB is the safe limit.',
    types: [
      { id: 'landscape', label: 'Post · landscape 1.91:1', w: 1200, h: 627, format: 'image/jpeg', maxMB: 5 },
      { id: 'square', label: 'Post · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 5 }
    ]
  },
  {
    id: 'bluesky',
    name: 'Bluesky',
    url: 'https://bsky.app/intent/compose',
    captionParam: 'text',
    captionMax: 300,
    note: 'Bluesky caps each image at about 1 MB, so the file is compressed to fit. Up to 4 images per post.',
    types: [
      { id: 'landscape', label: 'Post · landscape 16:9', w: 1200, h: 675, format: 'image/jpeg', maxMB: 0.95 },
      { id: 'square', label: 'Post · square 1:1', w: 1080, h: 1080, format: 'image/jpeg', maxMB: 0.95 }
    ]
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    url: 'https://www.pinterest.com/pin-creation-tool/',
    captionMax: 500,
    note: 'Pins are tall 2:3. JPG/PNG up to 20 MB.',
    types: [{ id: 'pin', label: 'Pin 2:3', w: 1000, h: 1500, format: 'image/jpeg', maxMB: 20 }]
  }
];

export const FIT_MODES = [
  { id: 'blur', label: 'Fit · blurred background (nothing cut off)' },
  { id: 'color', label: 'Fit · solid background (selected color)' },
  { id: 'cover', label: 'Fill · crop edges to fill' }
];

export function getTarget(platformId, typeId) {
  const p = SOCIAL.find((x) => x.id === platformId);
  if (!p) return null;
  const t = p.types.find((x) => x.id === typeId) || p.types[0];
  return { platform: p, type: t };
}

/** Where to draw a srcW×srcH picture inside dstW×dstH. contain = whole picture visible, cover = fills and crops. */
export function fitRect(srcW, srcH, dstW, dstH, mode = 'contain') {
  const scale = mode === 'cover' ? Math.max(dstW / srcW, dstH / srcH) : Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h, scale };
}

/** Compose/share page for a platform; X and Bluesky accept the caption in the URL, the others open their site. */
export function composeUrl(platformId, caption = '') {
  const p = SOCIAL.find((x) => x.id === platformId);
  if (!p) return null;
  if (!p.captionParam || !caption.trim()) return p.url;
  const u = new URL(p.url);
  u.searchParams.set(p.captionParam, caption.trim());
  return u.toString();
}

export function fitModeTag(fitMode = '') {
  const m = String(fitMode || '').trim().toLowerCase();
  if (!m) return '';
  if (m === 'cover' || m === 'fill') return 'fill';
  if (m === 'contain' || m === 'fit') return 'fit';
  if (m === 'blur' || m === 'color') return `fit-${m}`;
  return m.replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
}

export function fileName(platformId, type, stamp, fitMode = '') {
  const ext = type.format === 'image/png' ? 'png' : 'jpg';
  const mode = fitModeTag(fitMode);
  const parts = ['primomemes', platformId, type.id, `${type.w}x${type.h}`];
  if (mode) parts.push(mode);
  parts.push(stamp);
  return `${parts.join('-')}.${ext}`;
}

/** Working frame sizes, not a promise of platform upload eligibility. */
export const VIDEO_TARGETS = [
  { id: 'instagram', name: 'Instagram', types: [{ id: 'reel', label: 'Reel 9:16', w: 1080, h: 1920 }] },
  { id: 'facebook', name: 'Facebook', types: [{ id: 'reel', label: 'Reel 9:16', w: 1080, h: 1920 }] },
  { id: 'tiktok', name: 'TikTok', types: [{ id: 'vertical', label: 'Vertical 9:16', w: 1080, h: 1920 }] },
  { id: 'x', name: 'X (Twitter)', types: [{ id: 'landscape', label: 'Landscape 16:9', w: 1280, h: 720 }, { id: 'square', label: 'Square 1:1', w: 720, h: 720 }] },
  { id: 'youtube', name: 'YouTube', types: [{ id: 'short', label: 'Short 9:16', w: 1080, h: 1920 }, { id: 'standard', label: 'Standard 16:9', w: 1920, h: 1080 }] },
  { id: 'rumble', name: 'Rumble', types: [{ id: 'standard', label: 'Standard 16:9', w: 1920, h: 1080 }] },
  { id: 'custom', name: 'General purpose', types: [{ id: 'square', label: 'Square 1:1', w: 1080, h: 1080 }, { id: 'landscape', label: 'Landscape 16:9', w: 1280, h: 720 }] }
];
