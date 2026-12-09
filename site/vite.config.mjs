import { readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createCatalog } from '../catalog/engine.mjs';
import { sourcePaths } from '../catalog/compose.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const product = realpathSync(resolve(root, '..'));
const manifestPath = resolve(product, 'catalog/catalog.json');
const id = '\0virtual:starter-sources';

export default defineConfig({
  root,
  base: './',
  esbuild: { jsx: 'automatic' },
  build: { outDir: resolve(root, '../site-dist'), emptyOutDir: true },
  plugins: [{
    name: 'production-site-metadata',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
        injectTo: 'head-prepend',
      }];
    },
    generateBundle() {
      const licenses = ['react', 'react-dom', 'scheduler', 'zod'].map((name) => [name, `node_modules/${name}/LICENSE`]);
      licenses.push(['vite', 'node_modules/vite/LICENSE.md'], ['fflate', 'site/node_modules/fflate/LICENSE'],
        ['base64-js', 'site/node_modules/base64-js/LICENSE'], ['js-tiktoken', 'site/licenses/js-tiktoken.txt']);
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: licenses.map(([name, file]) =>
        `${name}\n${'='.repeat(name.length)}\n${readFileSync(resolve(product, file), 'utf8').trim()}`).join('\n\n') + '\n' });
    },
  }, {
    name: 'starter-sources',
    resolveId(name) { if (name === 'virtual:starter-sources') return id; },
    load(name) {
      if (name !== id) return;
      this.addWatchFile(manifestPath);
      const catalog = createCatalog(JSON.parse(readFileSync(manifestPath, 'utf8')));
      const sources = Object.fromEntries(sourcePaths(catalog).map((path) => {
        const filename = realpathSync(resolve(product, path));
        const fromProduct = relative(product, filename);
        if (isAbsolute(fromProduct) || fromProduct.startsWith('..')) throw new Error(`Source file is outside the product: ${path}`);
        this.addWatchFile(filename);
        return [path, readFileSync(filename, 'utf8')];
      }));
      return `export default ${JSON.stringify(sources)};`;
    },
  }],
});
