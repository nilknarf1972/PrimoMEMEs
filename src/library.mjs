// File-based style library: one JSON file per saved style in data/styles/.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateStyle } from './forensic.mjs';

export const ID_PATTERN = /^[a-z0-9-]{1,80}$/;
const MAX_THUMB_CHARS = 200_000; // ~150 KB data URL

const slug = (s) =>
  String(s || 'style')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'style';

export function createLibrary(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const fileFor = (id) => {
    if (!ID_PATTERN.test(id)) {
      const err = new Error('Invalid style id');
      err.statusCode = 400;
      throw err;
    }
    return path.join(dir, `${id}.json`);
  };

  return {
    list() {
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          try {
            const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
            return {
              id: rec.id,
              name: rec.name,
              createdAt: rec.createdAt,
              source: rec.source,
              thumbnail: rec.thumbnail || null,
              seed: rec.style?.reproduction_guardrails?.style_prompt_seed || '',
              colors: (rec.style?.palette?.colors || []).map((c) => ({ hex: c.hex, pct: c.dominance_pct, role: c.role }))
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    },

    get(id) {
      const file = fileFor(id);
      if (!fs.existsSync(file)) return null;
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    },

    save({ name, style, source = {}, thumbnail = null }) {
      const check = validateStyle(style);
      if (!check.ok) {
        const err = new Error(`Style is not valid: ${check.errors.join('; ')}`);
        err.statusCode = 400;
        throw err;
      }
      if (thumbnail && (typeof thumbnail !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(thumbnail) || thumbnail.length > MAX_THUMB_CHARS)) {
        thumbnail = null;
      }
      const cleanName = String(name || '').trim().slice(0, 80) || 'Untitled style';
      const id = `${slug(cleanName)}-${crypto.randomBytes(3).toString('hex')}`;
      const record = {
        id,
        name: cleanName,
        createdAt: new Date().toISOString(),
        source: {
          fileName: String(source.fileName || '').slice(0, 120),
          provider: String(source.provider || 'manual').slice(0, 20),
          model: String(source.model || '').slice(0, 60)
        },
        warnings: check.warnings,
        thumbnail,
        style
      };
      fs.writeFileSync(fileFor(id), JSON.stringify(record, null, 2), 'utf8');
      return record;
    },

    remove(id) {
      const file = fileFor(id);
      if (!fs.existsSync(file)) return false;
      fs.unlinkSync(file);
      return true;
    }
  };
}
