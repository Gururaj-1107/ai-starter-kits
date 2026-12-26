import {deflateRawSync} from 'node:zlib';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createCatalog } from '../catalog/engine.mjs';
import { workflows, excerpt } from './play/workflows.ts';
import { composeProject, sourcePaths, featurePaths } from '../catalog/compose.mjs';
import { qualityScore } from '../community/quality.mjs';
import { checkQualityCoverage } from '../community/quality-catalog.mjs';
import {packCatalog,unpackCatalog} from './catalog-pack.mjs';
import { demoPlugin } from './play/plugin.mjs';
import { pages } from './routes.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const product = realpathSync(resolve(root, '..'));
const manifestPath = resolve(product, 'catalog/catalog.json');
const sourceIndex = 'virtual:starter-sources';
const packPrefix = 'virtual:starter-pack/';
const operationsStyles = new Set(['grocery', 'retail', 'employees', 'ops']);

const scopePreviewStyles = {
  postcssPlugin: 'starter-preview-styles',
  Once(styles) {
    const file = styles.source.input.file;
    if (!file) return;
    const [directory, name] = relative(product, file).split(sep);
    let scope;
    if (directory === 'site' && name === 'play') scope = ':root[data-live-demo]';
    else if (directory === 'ops' && ['queue.css','workbench.css'].includes(name)) scope = ':root[data-workspace-demo]';
    else if (directory === 'ops' && name === 'style.css') scope = ':root:is([data-workspace-demo],[data-live-demo="retail"],[data-live-demo="grocery"],[data-live-demo="employees"])';
    else if (['events','approvals','plant-care','supplier-quotes'].includes(directory)) scope = ':root[data-live-demo="' + directory + '"]';
    else if (directory === 'chat' || (directory === 'site' && name === 'chat-demo.css')) scope = ':root[data-live-demo="chat"]';
    else if (operationsStyles.has(directory) || (directory === 'site' && name === 'demo-shell.css')) scope = ':root:is([data-live-demo="retail"],[data-live-demo="grocery"],[data-live-demo="employees"])';
    else if (directory === 'site' && !['fonts.css', 'navigation.css'].includes(name)) scope = ':root:not([data-live-demo])';
    if (!scope) return;

    // The site and the demo workspaces share a document but use different global styles.
    const prefix = `:where(${scope})`;
    const rootSelector = /^(?::root|html)(?![\w-])/;
    styles.walkRules((rule) => {
      if (rule.parent?.type === 'atrule' && rule.parent.name.endsWith('keyframes')) return;
      rule.selectors = rule.selectors.map((selector) => rootSelector.test(selector)
        ? selector.replace(rootSelector, prefix) : `${prefix} ${selector}`);
    });
  },
};

export default defineConfig({
  root,
  // Preserve the PDF worker's ?url import during development.
  optimizeDeps: { exclude: ['pdfjs-dist', '@electric-sql/pglite'] },
  resolve: { alias: { 'pdfjs-dist': resolve(root, 'node_modules/pdfjs-dist') } },
  base: './',
  css: { postcss: { plugins: [scopePreviewStyles] } },
  esbuild: { jsx: 'automatic' },
  build: {
    outDir: resolve(root, '../site-dist'),
    emptyOutDir: true,
    rolldownOptions: {
      input: ['index.html', 'grocery-demo.html', 'retail-demo.html', 'employees-demo.html', 'chat-demo.html'].map((file) => resolve(root, file)),
    },
  },
  worker: { format: 'es', plugins: () => [demoPlugin()] },
  plugins: [demoPlugin(), {
    name:'compact-manifest',
    resolveId(id){if(id==='virtual:catalog')return '\0virtual:catalog';},
    load(id){
      if(id!=='\0virtual:catalog')return;
      this.addWatchFile(manifestPath);
      const packed=packCatalog(JSON.parse(readFileSync(manifestPath,'utf8')));
      const payload=deflateRawSync(JSON.stringify(packed),{level:9}).toString('base64');
      return `import {inflateSync} from 'fflate';
        const bytes=Uint8Array.from(atob('${payload}'), c=>c.charCodeAt(0));
        export default (${unpackCatalog.toString()})(JSON.parse(new TextDecoder().decode(inflateSync(bytes))));`;
    },
  }, {
    name: 'production-site-metadata',
    apply: 'build',
    async buildStart() { await checkQualityCoverage(); },
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; img-src 'self' blob: data: https://raw.githubusercontent.com; object-src 'none'; base-uri 'self'; form-action 'self'" },
        injectTo: 'head-prepend',
      }];
    },
    generateBundle() {
      const licenses = ['react', 'react-dom', 'scheduler', 'zod'].map((name) => [name, `node_modules/${name}/LICENSE`]);
      for(const name of ['python','java','go','lr','common','highlight'])licenses.push(['@lezer/'+name,'site/node_modules/@lezer/'+name+'/LICENSE']);
      licenses.push(['PGlite','site/node_modules/@electric-sql/pglite/LICENSE'], ['sql.js','site/node_modules/sql.js/LICENSE'],
        ['PDF.js','site/node_modules/pdfjs-dist/LICENSE'], ['@babel/parser','site/node_modules/@babel/parser/LICENSE'], ['vite', 'node_modules/vite/LICENSE.md'], ['fflate', 'site/node_modules/fflate/LICENSE'],
        ['base64-js', 'site/node_modules/base64-js/LICENSE'], ['js-tiktoken', 'site/licenses/js-tiktoken.txt'],
        ['Bricolage Grotesque', 'site/public/fonts/bricolage-grotesque-OFL.txt'],
        ['Geist', 'site/public/fonts/geist-OFL.txt'], ['IBM Plex Mono', 'site/public/fonts/ibm-plex-mono-OFL.txt']);
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: licenses.map(([name, file]) =>
        `${name}\n${'='.repeat(name.length)}\n${readFileSync(resolve(product, file), 'utf8').trim()}`).join('\n\n') + '\n' });
    },
  }, {
    name: 'starter-route-shells',
    apply: 'build',
    enforce: 'post',
    generateBundle: { order: 'post', handler(_options, bundle) {
      const source = bundle['index.html'].source.replace(/\b(src|href)="\.\//g, '$1="../');
      for (const page of pages) this.emitFile({ type: 'asset', fileName: `${page}/index.html`, source });
    } },
  }, {
    name: 'quality-summaries',
    resolveId(id) { if (id === 'virtual:quality-summaries') return '\0' + id; },
    load(id) {
      if (id !== '\0virtual:quality-summaries') return;
      const path = resolve(product, 'catalog/quality-scorecards.json');
      this.addWatchFile(path);
      const cards = JSON.parse(readFileSync(path, 'utf8'));
      const starters = Object.fromEntries(Object.entries(cards.starters).map(([key, {version, report}]) =>
        [key, { version, testedConfiguration: report.testedConfiguration, score: qualityScore(report) }]));
      const curated = Object.fromEntries(Object.entries(cards.curated).map(([key, {report}]) => [key, qualityScore(report)]));
      return 'export default ' + JSON.stringify({ starters, curated });
    },
  }, {
    name: 'starter-sources',
    resolveId(name) { if (name === sourceIndex || name.startsWith(packPrefix)) return `\0${name}`; },
    load(name) {
      if (name !== `\0${sourceIndex}` && !name.startsWith(`\0${packPrefix}`)) return;
      this.addWatchFile(manifestPath);
      const catalog = createCatalog(JSON.parse(readFileSync(manifestPath, 'utf8')));
      if (name === `\0${sourceIndex}`) {
        const entries = [...catalog.templates,...catalog.features.map(f=>({id:"feature-"+f.id}))].map(({ id }) => `${JSON.stringify(id)}: () => import(${JSON.stringify(packPrefix + id)})`);
        return `export default {${entries.join(',')}};`;
      }
      const templateId = name.slice(packPrefix.length + 1);
      const feature=catalog.features.find(f=>"feature-"+f.id===templateId);
      const paths=feature?featurePaths(feature):sourcePaths(catalog,templateId,false);
      const sources = Object.fromEntries(paths.map((path) => {
        const filename = realpathSync(resolve(product, path));
        const fromProduct = relative(product, filename);
        if (isAbsolute(fromProduct) || fromProduct.startsWith('..')) throw new Error(`Source file is outside the product: ${path}`);
        this.addWatchFile(filename);
        return [path, readFileSync(filename, 'utf8')];
      }));
      const lessons = Object.values(workflows).filter(w => w.starter === templateId);
      if (lessons.length) {
        const configuration = catalog.templates.find(t => t.id === templateId).defaultConfiguration;
        const files = Object.fromEntries(composeProject(catalog, sources, configuration));
        for (const lesson of lessons) {
          for (const {source} of [lesson.frontend, lesson.backend, lesson.database]) {
            const fromZip = excerpt(files, source);
            const preview = excerpt(sources, source);
            if (fromZip.code !== preview.code || fromZip.start !== preview.start)
              throw new Error('Inspector differs from ' + configuration + ' in ' + source.file);
          }
        }
      }
      return `export default ${JSON.stringify(sources)};`;
    },
  }],
});
