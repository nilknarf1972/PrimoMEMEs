// Forensic visual-style extraction: the prompt, the 7-layer schema check, JSON recovery and the meme prompt builder.
// Pure functions only (no I/O) so they are easy to test.

export const LAYERS = [
  'medium',
  'palette',
  'lighting_and_atmosphere',
  'composition_and_camera',
  'materials_and_geometry',
  'typography',
  'reproduction_guardrails'
];

// Sub-fields expected inside each layer. Any field may be null when the trait is absent ("null if absent").
export const LAYER_FIELDS = {
  medium: ['classification', 'rendering_technique', 'era_or_movement'],
  palette: ['polarity', 'temperature', 'colors', 'saturation_ceiling', 'banned_hues'],
  lighting_and_atmosphere: ['key_light_direction', 'shadows', 'highlights_and_glow', 'texture_and_grain'],
  composition_and_camera: ['aspect_ratio', 'layout_grammar', 'focal_hierarchy', 'depth_and_lens', 'negative_space_ratio'],
  materials_and_geometry: ['surfaces', 'shapes_and_edges', 'icon_and_line_style'],
  typography: ['primary_font_feel', 'secondary_and_mono', 'text_treatment'],
  reproduction_guardrails: ['must_preserve', 'never_do', 'style_prompt_seed']
};

export const COLOR_ROLES = ['ground', 'surface', 'primary_ink', 'secondary_ink', 'accent'];

export const FORENSIC_PROMPT = `Perform a forensic visual style extraction of the attached image and output a single valid JSON object.

Rules:
1. Strip ALL subject matter. Never mention objects, people, brands, logos, characters or any copy/text content. Describe only HOW it looks, never WHAT it shows.
2. Concrete and measurable only. Banned words: "modern", "clean", "aesthetic", "nice", "beautiful". Use hex codes, percentages, angles, weights and named techniques instead.
3. Null if absent. If a layer or field does not apply (for example the image has no text), set it to null. Never guess.

Return exactly this JSON schema (7 layers, 1 object, no markdown fences, no commentary):
{
  "medium": {
    "classification": "photo | 3d | vector | editorial | ui | mixed",
    "rendering_technique": "exact finish, lens/brush/engine look, sharpness",
    "era_or_movement": "specific design or photographic lineage"
  },
  "palette": {
    "polarity": "light | dark | high-contrast",
    "temperature": "cool | neutral | warm",
    "colors": [{ "role": "ground | surface | primary_ink | secondary_ink | accent", "hex": "#000000", "dominance_pct": 0 }],
    "saturation_ceiling": "muted | balanced | vivid",
    "banned_hues": ["colors explicitly absent from this style"]
  },
  "lighting_and_atmosphere": {
    "key_light_direction": "angle and hardness (soft diffused vs hard directional)",
    "shadows": "density, softness, edge falloff, and tint",
    "highlights_and_glow": "specular intensity, rim light, bloom, or strictly flat",
    "texture_and_grain": "paper tooth, film grain, noise, halftone, or smooth digital"
  },
  "composition_and_camera": {
    "aspect_ratio": "detected framing",
    "layout_grammar": "grid, symmetry, centered, or asymmetric",
    "focal_hierarchy": "exact eye path from primary anchor to secondary details",
    "depth_and_lens": "flat 2D vs depth-of-field, focal length feel, camera angle",
    "negative_space_ratio": "tight | balanced | generous + edge margin feel"
  },
  "materials_and_geometry": {
    "surfaces": "matte, glossy, glass, paper, metal, or flat vector",
    "shapes_and_edges": "corner radius feel, border weight, hairline vs bold",
    "icon_and_line_style": "stroke weight, caps, filled vs outline, recurring motifs"
  },
  "typography": {
    "primary_font_feel": "category, weight, casing, tracking",
    "secondary_and_mono": "body/label pairing and size contrast ratio",
    "text_treatment": "alignment, highlights, pills, underlines, or null"
  },
  "reproduction_guardrails": {
    "must_preserve": ["5 non-negotiable traits that make this style unmistakable"],
    "never_do": ["5 things that immediately break the style"],
    "style_prompt_seed": "one dense 40-word paragraph ready to prepend to any new generation"
  }
}

Palette: list every significant color with its role and an integer dominance_pct; the percentages should add up to about 100.`;

/** Pull the first JSON object out of a model reply (handles ```json fences and leading/trailing prose). */
export function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const raw = String(text ?? '').trim();
  if (!raw) throw new Error('Empty response: no JSON found');
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(candidate);
  } catch {}
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object found in the response');
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (err) {
    throw new Error(`Response contained invalid JSON: ${err.message}`);
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const BANNED_WORDS = ['modern', 'clean', 'aesthetic'];

/**
 * Check a style object against the 7-layer schema.
 * errors   = structure is wrong (missing layers, bad hex, wrong types): the file should be fixed before saving.
 * warnings = it works, but it drifts from the prompt's rules (counts, percentages, vague words).
 */
export function validateStyle(style) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(style)) return { ok: false, errors: ['Top level must be a JSON object'], warnings };

  for (const layer of LAYERS) {
    if (!(layer in style)) {
      errors.push(`Missing layer "${layer}"`);
      continue;
    }
    const value = style[layer];
    if (value === null) {
      if (layer === 'palette' || layer === 'reproduction_guardrails') errors.push(`Layer "${layer}" cannot be null`);
      continue;
    }
    if (!isPlainObject(value)) {
      errors.push(`Layer "${layer}" must be an object or null`);
      continue;
    }
    for (const field of LAYER_FIELDS[layer]) {
      if (!(field in value)) warnings.push(`"${layer}.${field}" is missing`);
    }
  }
  const extra = Object.keys(style).filter((k) => !LAYERS.includes(k));
  if (extra.length) warnings.push(`Extra top-level keys ignored: ${extra.join(', ')}`);

  const palette = isPlainObject(style.palette) ? style.palette : null;
  if (palette) {
    if (!Array.isArray(palette.colors) || palette.colors.length === 0) {
      errors.push('"palette.colors" must be a non-empty array');
    } else {
      let total = 0;
      palette.colors.forEach((c, i) => {
        if (!isPlainObject(c)) {
          errors.push(`palette.colors[${i}] must be an object`);
          return;
        }
        if (!HEX.test(String(c.hex || ''))) errors.push(`palette.colors[${i}].hex "${c.hex}" is not a hex color`);
        if (c.role && !COLOR_ROLES.includes(c.role)) warnings.push(`palette.colors[${i}].role "${c.role}" is not a standard role`);
        const pct = Number(c.dominance_pct);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) errors.push(`palette.colors[${i}].dominance_pct must be 0-100`);
        else total += pct;
      });
      if (total && (total < 90 || total > 110)) warnings.push(`Color dominance adds up to ${total}%, not about 100%`);
    }
    if (palette.banned_hues != null && !Array.isArray(palette.banned_hues)) errors.push('"palette.banned_hues" must be an array');
  }

  const guard = isPlainObject(style.reproduction_guardrails) ? style.reproduction_guardrails : null;
  if (guard) {
    for (const key of ['must_preserve', 'never_do']) {
      if (!Array.isArray(guard[key])) errors.push(`"reproduction_guardrails.${key}" must be an array`);
      else if (guard[key].length !== 5) warnings.push(`"reproduction_guardrails.${key}" has ${guard[key].length} items, expected 5`);
    }
    const seed = guard.style_prompt_seed;
    if (typeof seed !== 'string' || !seed.trim()) {
      errors.push('"reproduction_guardrails.style_prompt_seed" must be a non-empty string');
    } else {
      const words = seed.trim().split(/\s+/).length;
      if (words < 25 || words > 60) warnings.push(`style_prompt_seed is ${words} words, expected about 40`);
    }
  }

  const flat = JSON.stringify(style).toLowerCase();
  const vague = BANNED_WORDS.filter((w) => new RegExp(`\\b${w}\\b`).test(flat));
  if (vague.length) warnings.push(`Vague words the prompt bans: ${vague.join(', ')}`);

  return { ok: errors.length === 0, errors, warnings };
}

const listLine = (label, items) =>
  Array.isArray(items) && items.length ? `${label}: ${items.filter(Boolean).join('; ')}.` : '';

/**
 * Build a copy-ready meme/image prompt: the locked visual DNA from the style plus the new subject and captions.
 * mode "short": seed + guardrails + palette. mode "full": also appends the whole style.json for injection.
 */
export function composeMemePrompt(style, opts = {}) {
  const check = validateStyle(style);
  if (!check.ok) throw new Error(`Style is not valid: ${check.errors[0]}`);
  const subject = String(opts.subject || '').trim();
  const topText = String(opts.topText || '').trim();
  const bottomText = String(opts.bottomText || '').trim();
  const aspect = String(opts.aspectRatio || '').trim() || style.composition_and_camera?.aspect_ratio || '';
  const g = style.reproduction_guardrails;
  const colors = (style.palette.colors || [])
    .map((c) => `${c.hex} ${c.role || ''} ${Number(c.dominance_pct)}%`.replace(/\s+/g, ' ').trim())
    .join(', ');

  const lines = [
    `STYLE: ${g.style_prompt_seed.trim()}`,
    '',
    `SUBJECT: ${subject || '[describe the new meme subject here]'}`
  ];
  if (topText || bottomText) {
    lines.push('CAPTIONS (render the text exactly, spelled correctly):');
    if (topText) lines.push(`- Top: "${topText}"`);
    if (bottomText) lines.push(`- Bottom: "${bottomText}"`);
    const t = style.typography;
    if (t && (t.primary_font_feel || t.text_treatment)) {
      lines.push(`- Caption lettering: ${[t.primary_font_feel, t.text_treatment].filter(Boolean).join('; ')}`);
    }
  }
  if (aspect) lines.push(`ASPECT RATIO: ${aspect}`);
  lines.push('', `PALETTE (keep these ratios): ${colors}.`);
  const banned = listLine('NEVER USE THESE HUES', style.palette.banned_hues);
  if (banned) lines.push(banned);
  const keep = listLine('MUST PRESERVE', g.must_preserve);
  if (keep) lines.push(keep);
  const never = listLine('NEVER DO', g.never_do);
  if (never) lines.push(never);
  if (opts.mode === 'full') {
    lines.push('', 'Follow this style.json exactly (it describes the look only, not the subject):', JSON.stringify(style, null, 2));
  }
  return lines.join('\n');
}
