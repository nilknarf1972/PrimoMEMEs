// Built-in style presets: read-only library entries that ship with PrimoMEMEs.
// Each has a valid 7-layer style plus `editor` defaults the Meme Studio uses for new text.

const preset = (id, name, editor, style) => ({ id: `preset-${id}`, name, preset: true, editor, style });

export const PRESETS = [
  preset(
    'classic-meme',
    'Classic Impact Meme',
    { font: 'Impact', textColor: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0.12, uppercase: true, background: '#7A7A7A' },
    {
      medium: { classification: 'photo', rendering_technique: 'unretouched snapshot photo with overlaid caption text', era_or_movement: '2008-2014 image macro meme' },
      palette: {
        polarity: 'high-contrast',
        temperature: 'neutral',
        colors: [
          { role: 'ground', hex: '#7A7A7A', dominance_pct: 82 },
          { role: 'primary_ink', hex: '#FFFFFF', dominance_pct: 12 },
          { role: 'secondary_ink', hex: '#000000', dominance_pct: 6 }
        ],
        saturation_ceiling: 'balanced',
        banned_hues: ['colored caption text', 'gradient fills']
      },
      lighting_and_atmosphere: { key_light_direction: 'whatever the source photo has, untouched', shadows: 'as photographed', highlights_and_glow: 'none added', texture_and_grain: 'light JPEG compression artifacts' },
      composition_and_camera: { aspect_ratio: '1:1 square', layout_grammar: 'centered subject with top and bottom caption bands', focal_hierarchy: 'top caption, subject, bottom punchline', depth_and_lens: 'casual phone or webcam snapshot', negative_space_ratio: 'tight, captions overlap the photo edges' },
      materials_and_geometry: { surfaces: 'photographic', shapes_and_edges: 'no borders, no frames', icon_and_line_style: null },
      typography: { primary_font_feel: 'Impact condensed sans, all caps, tight tracking', secondary_and_mono: null, text_treatment: 'white fill with thick black outline, centered at top and bottom' },
      reproduction_guardrails: {
        must_preserve: ['white Impact caps', 'thick black text outline', 'top setup and bottom punchline', 'centered captions', 'unedited photo underneath'],
        never_do: ['colored caption text', 'thin outlines', 'lowercase captions', 'decorative frames', 'polished studio lighting'],
        style_prompt_seed: 'Classic image macro meme: an unretouched candid photo with a short setup caption across the top and a punchline across the bottom, both in white all-caps Impact with a thick black outline, centered, slightly compressed JPEG look, no frames or graphics.'
      }
    }
  ),
  preset(
    'red-editorial',
    'Red Editorial Infographic',
    { font: 'Arial Black', textColor: '#141414', strokeColor: '#FBE1E1', strokeWidth: 0, uppercase: false, background: '#F2F2F3' },
    {
      medium: { classification: 'editorial', rendering_technique: 'flat vector, crisp 1px hairlines', era_or_movement: 'Swiss-influenced technical infographic' },
      palette: {
        polarity: 'light',
        temperature: 'neutral',
        colors: [
          { role: 'ground', hex: '#F2F2F3', dominance_pct: 55 },
          { role: 'surface', hex: '#FFFFFF', dominance_pct: 25 },
          { role: 'primary_ink', hex: '#141414', dominance_pct: 12 },
          { role: 'secondary_ink', hex: '#6B6B70', dominance_pct: 5 },
          { role: 'accent', hex: '#E8322F', dominance_pct: 3 }
        ],
        saturation_ceiling: 'muted',
        banned_hues: ['blue', 'green', 'yellow', 'purple']
      },
      lighting_and_atmosphere: { key_light_direction: 'none, strictly flat', shadows: 'none', highlights_and_glow: 'strictly flat', texture_and_grain: 'smooth digital' },
      composition_and_camera: { aspect_ratio: '4:5 portrait', layout_grammar: 'grid', focal_hierarchy: 'headline, then 3-step row, then code panel', depth_and_lens: 'flat 2D', negative_space_ratio: 'generous' },
      materials_and_geometry: { surfaces: 'flat vector', shapes_and_edges: '12px radius cards, 1px borders', icon_and_line_style: '1.5px outline icons' },
      typography: { primary_font_feel: 'geometric grotesk, bold, sentence case', secondary_and_mono: 'monospace labels at 0.45x', text_treatment: 'pink highlighter bars behind key words' },
      reproduction_guardrails: {
        must_preserve: ['single red accent', 'mono uppercase labels', 'numbered circle badges', 'hairline card borders', 'highlighter bars'],
        never_do: ['gradients', 'drop shadows', 'second accent hue', 'photographic textures', 'rounded bubbly type'],
        style_prompt_seed: 'Flat editorial infographic on pale gray ground with white hairline-bordered cards, near-black geometric grotesk headlines, small uppercase monospace labels, one red accent for numbered badges, arrows and highlighter bars, generous grid spacing, no shadows, no gradients, crisp vector icons throughout.'
      }
    }
  ),
  preset(
    'neon-night',
    'Neon Night',
    { font: 'Arial Black', textColor: '#00E5FF', strokeColor: '#FF2BD6', strokeWidth: 0.06, uppercase: true, background: '#0B0B1A' },
    {
      medium: { classification: '3d', rendering_technique: 'glossy synthwave render with bloom', era_or_movement: '1980s retrowave revival' },
      palette: {
        polarity: 'dark',
        temperature: 'cool',
        colors: [
          { role: 'ground', hex: '#0B0B1A', dominance_pct: 70 },
          { role: 'surface', hex: '#1E1240', dominance_pct: 14 },
          { role: 'primary_ink', hex: '#00E5FF', dominance_pct: 8 },
          { role: 'accent', hex: '#FF2BD6', dominance_pct: 6 },
          { role: 'secondary_ink', hex: '#FFD23F', dominance_pct: 2 }
        ],
        saturation_ceiling: 'vivid',
        banned_hues: ['earth browns', 'olive green', 'beige']
      },
      lighting_and_atmosphere: { key_light_direction: 'colored rim light from behind, magenta left and cyan right', shadows: 'deep navy, soft falloff', highlights_and_glow: 'strong neon bloom on edges and text', texture_and_grain: 'faint scanlines over smooth digital' },
      composition_and_camera: { aspect_ratio: '16:9 wide', layout_grammar: 'centered with perspective grid floor', focal_hierarchy: 'glowing headline, subject silhouette, horizon sun', depth_and_lens: 'low camera angle, wide lens, deep perspective', negative_space_ratio: 'balanced, dark edges' },
      materials_and_geometry: { surfaces: 'glossy chrome and glass', shapes_and_edges: 'hard geometric edges, wireframe grid lines', icon_and_line_style: '2px glowing outline strokes' },
      typography: { primary_font_feel: 'heavy extended sans, all caps, wide tracking', secondary_and_mono: 'thin script for subtitles', text_treatment: 'neon tube glow with chrome bevel' },
      reproduction_guardrails: {
        must_preserve: ['dark navy ground', 'cyan and magenta glow pair', 'perspective grid floor', 'neon bloom on text', 'striped horizon sun'],
        never_do: ['daylight scenes', 'flat matte colors', 'earth tones', 'serif type', 'white backgrounds'],
        style_prompt_seed: 'Retrowave neon night scene on a deep navy ground with a magenta and cyan glowing perspective grid floor, striped sunset on the horizon, heavy all-caps chrome text with tube-light bloom, low wide camera angle, faint scanlines, vivid saturated rim lighting.'
      }
    }
  ),
  preset(
    'retro-newsprint',
    'Retro Newsprint',
    { font: 'Georgia', textColor: '#1A1A1A', strokeColor: '#F3EBD8', strokeWidth: 0, uppercase: false, background: '#F3EBD8' },
    {
      medium: { classification: 'editorial', rendering_technique: 'offset print with coarse halftone dots', era_or_movement: '1940s-1950s newspaper and pulp print' },
      palette: {
        polarity: 'light',
        temperature: 'warm',
        colors: [
          { role: 'ground', hex: '#F3EBD8', dominance_pct: 64 },
          { role: 'primary_ink', hex: '#1A1A1A', dominance_pct: 28 },
          { role: 'accent', hex: '#C8102E', dominance_pct: 5 },
          { role: 'secondary_ink', hex: '#8A7F6A', dominance_pct: 3 }
        ],
        saturation_ceiling: 'muted',
        banned_hues: ['neon colors', 'purple', 'teal']
      },
      lighting_and_atmosphere: { key_light_direction: 'flat print, no light source', shadows: 'rendered only as halftone density', highlights_and_glow: 'strictly flat', texture_and_grain: 'paper tooth, coarse halftone, slight ink misregistration' },
      composition_and_camera: { aspect_ratio: '4:5 portrait', layout_grammar: 'column grid with headline banner', focal_hierarchy: 'banner headline, halftone photo, caption column', depth_and_lens: 'flat 2D', negative_space_ratio: 'tight, ruled gutters' },
      materials_and_geometry: { surfaces: 'uncoated newsprint paper', shapes_and_edges: 'thin black column rules, square corners', icon_and_line_style: 'engraved line art' },
      typography: { primary_font_feel: 'bold condensed serif headline, mixed case', secondary_and_mono: 'small serif body at 0.3x headline', text_treatment: 'black headline with one red kicker word' },
      reproduction_guardrails: {
        must_preserve: ['cream newsprint ground', 'coarse halftone photos', 'condensed serif headline', 'thin column rules', 'single red kicker'],
        never_do: ['gradients', 'glossy surfaces', 'neon colors', 'rounded corners', 'sans-serif headlines'],
        style_prompt_seed: 'Vintage newspaper front page on cream newsprint with coarse black halftone photography, a bold condensed serif headline banner, thin ruled columns of small serif text, one red kicker word, slight ink misregistration and paper tooth, flat print with no lighting effects.'
      }
    }
  ),
  preset(
    'pastel-pop',
    'Pastel Pop',
    { font: 'Arial Black', textColor: '#6B4E71', strokeColor: '#FFFFFF', strokeWidth: 0.1, uppercase: false, background: '#FFF4F8' },
    {
      medium: { classification: 'vector', rendering_technique: 'soft flat vector with subtle inner shading', era_or_movement: '2020s kawaii sticker illustration' },
      palette: {
        polarity: 'light',
        temperature: 'warm',
        colors: [
          { role: 'ground', hex: '#FFF4F8', dominance_pct: 58 },
          { role: 'surface', hex: '#FFB3C7', dominance_pct: 18 },
          { role: 'accent', hex: '#A7E0FF', dominance_pct: 12 },
          { role: 'primary_ink', hex: '#6B4E71', dominance_pct: 9 },
          { role: 'secondary_ink', hex: '#FFE08A', dominance_pct: 3 }
        ],
        saturation_ceiling: 'muted',
        banned_hues: ['pure black', 'dark red', 'olive']
      },
      lighting_and_atmosphere: { key_light_direction: 'soft diffused from top', shadows: 'tiny soft pink drop shadows under shapes', highlights_and_glow: 'small white sparkle highlights', texture_and_grain: 'smooth digital' },
      composition_and_camera: { aspect_ratio: '1:1 square', layout_grammar: 'centered sticker with scattered small doodles', focal_hierarchy: 'chubby central character, caption bubble, sparkles', depth_and_lens: 'flat 2D', negative_space_ratio: 'generous' },
      materials_and_geometry: { surfaces: 'matte vinyl sticker', shapes_and_edges: 'very round corners, thick white die-cut border', icon_and_line_style: '3px plum outline, rounded caps' },
      typography: { primary_font_feel: 'rounded heavy sans, sentence case', secondary_and_mono: null, text_treatment: 'plum text with thick white outline like a sticker' },
      reproduction_guardrails: {
        must_preserve: ['pastel pink and baby blue pair', 'thick white sticker border', 'plum outlines', 'round chubby shapes', 'small sparkle doodles'],
        never_do: ['pure black outlines', 'sharp corners', 'gritty textures', 'dark backgrounds', 'realistic shading'],
        style_prompt_seed: 'Cute pastel sticker illustration on a pale blush ground: chubby rounded character with plum outlines and a thick white die-cut border, pink and baby blue fills, tiny soft shadows, small sparkle and heart doodles around it, rounded heavy caption text with white outline.'
      }
    }
  )
];

export const PRESET_IDS = new Set(PRESETS.map((p) => p.id));

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || null;
}

/** Summary rows in the same shape the library list returns. */
export function presetSummaries() {
  return PRESETS.map((p) => ({
    id: p.id,
    name: p.name,
    preset: true,
    createdAt: '',
    source: { provider: 'preset' },
    thumbnail: null,
    editor: p.editor,
    seed: p.style.reproduction_guardrails.style_prompt_seed,
    colors: p.style.palette.colors.map((c) => ({ hex: c.hex, pct: c.dominance_pct, role: c.role }))
  }));
}
