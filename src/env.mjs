// Minimal .env loader (zero dependencies). Values already in process.env win over the file.
import fs from 'node:fs';

export function loadDotEnv(file, target = process.env) {
  if (!fs.existsSync(file)) return target;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (target[m[1]] === undefined || target[m[1]] === '') target[m[1]] = value;
  }
  return target;
}
