// What the scripts share: reading JSON files people edit by hand, and errors that read as a sentence.
import fs from 'node:fs';
import { Problem } from './problem.js';

export { Problem };

process.on('uncaughtException', (err) => {
  console.error(err instanceof Problem ? err.message : err);
  process.exit(1);
});

export function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); // Windows editors can add a byte order mark
  if (!text.trim()) throw new Problem(`${file} is empty. Fill it in or delete it.`);
  try {
    return JSON.parse(text);
  } catch (err) {
    const at = /position (\d+)/.exec(err.message)?.[1];
    const before = at && text.slice(0, Number(at)).split('\n');
    throw new Problem(`${file} isn't valid JSON${before ? ` (line ${before.length}, column ${before.at(-1).length + 1})` : ''}. Look for a missing quote or a comma too many, or paste it again if it was copied.`);
  }
}
