import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);

async function build(source, target) {
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      await build(new URL(entry.name + '/', source), new URL(entry.name + '/', target));
    } else if (entry.name.endsWith('.ts')) {
      const original = await readFile(new URL(entry.name, source), 'utf8');
      const js = stripTypeScriptTypes(original, { mode: 'strip' });
      await writeFile(new URL(entry.name.replace(/\.ts$/, '.js'), target), js);
    }
  }
}

await build(new URL('src/', root), new URL('src/', output));
for (const asset of ['index.html', 'style.css']) {
  await cp(new URL(asset, root), new URL(asset, output));
}
console.log('StrataSketch built into dist/');
