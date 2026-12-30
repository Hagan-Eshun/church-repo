import { copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));
const outputDirectory = resolve(projectDirectory, 'dist');
const runtimeAssets = [
  'admin.js',
  'db.js',
  'member.js',
  'nav.js',
  'scripture.js',
  'style.css'
];

await Promise.all(runtimeAssets.map(file =>
  copyFile(
    resolve(projectDirectory, file),
    resolve(outputDirectory, file)
  )
));
