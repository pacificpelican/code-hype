import { build } from 'esbuild';

await build({
  entryPoints: ['src/adapters/editor/codemirror-entry.js'],
  outfile: 'vendor/codemirror.js',
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  legalComments: 'eof',
});

console.log('Built vendor/codemirror.js');
