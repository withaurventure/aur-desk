// Rebuild vendor/firebase.js (run after updating the firebase package): node scripts/build-firebase.mjs
import { build } from 'esbuild';
await build({
  entryPoints: ['scripts/firebase-entry.js'], bundle: true, format: 'esm', minify: true,
  target: 'es2020', outfile: 'vendor/firebase.js', legalComments: 'eof',
});
console.log('vendor/firebase.js built');
