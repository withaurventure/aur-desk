// Copies the web app (the same files GitHub Pages serves) into www/ for the Android build.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
const OUT = 'www';
const KEEP = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons', 'logos', 'fonts', 'vendor'];
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const f of KEEP) if (existsSync(f)) cpSync(f, `${OUT}/${f}`, { recursive: true });
console.log('www/ ready:', KEEP.filter(existsSync).join(', '));
