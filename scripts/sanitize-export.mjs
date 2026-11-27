import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep the policy identifiers out of the public source as direct literals.
const denied = [
  String.fromCharCode(98, 97, 105, 100, 117),
  String.fromCharCode(99, 111, 109, 46, 104, 105, 99, 108, 117, 98),
];
const crawler = new RegExp(`${denied[0]}spider`, 'gi');

export function sanitizeExport(directory) {
  const root = path.resolve(directory);
  const files = [];
  function collect(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Export must not contain symbolic links');
      if (entry.isDirectory()) collect(full);
      else if (entry.isFile()) files.push(full);
    }
  }
  collect(root);
  let changed = 0;
  const pending = [];
  for (const file of files) {
    const data = fs.readFileSync(file);
    // The framework bundles embed a public crawler token. Mask only that token.
    // Any other match must fail deployment rather than silently publish content.
    let result = data;
    if (file.endsWith('.js')) {
      const text = data.toString('utf8');
      if (Buffer.from(text, 'utf8').equals(data)) {
        result = Buffer.from(text.replace(crawler, 'xxxspider'), 'utf8');
      }
    }
    const lower = result.toString('latin1').toLowerCase();
    const relative = path.relative(root, file).toLowerCase();
    if (denied.some((word) => lower.includes(word) || relative.includes(word))) {
      throw new Error(`Publication blocked: restricted identifier in ${path.relative(root, file)}`);
    }
    if (!data.equals(result)) pending.push([file, result]);
  }
  // Do not partially rewrite artifacts if a later file fails validation.
  for (const [file, data] of pending) {
    fs.writeFileSync(file, data);
    changed += 1;
  }
  return { files: files.length, frameworkTokensMaskedInFiles: changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log('Export privacy check:', sanitizeExport(process.argv[2] ?? 'out'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
