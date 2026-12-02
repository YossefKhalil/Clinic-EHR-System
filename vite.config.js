import { defineConfig, transformWithEsbuild } from 'vite';
import legacy from '@vitejs/plugin-legacy';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

// import-core lives inside supabase/functions/_shared so Edge Functions can
// import it with a relative path; the browser reaches it through this alias
// (spec 14.2: one implementation, two runtimes).
const importCore = fileURLToPath(new URL('./supabase/functions/_shared/import-core', import.meta.url));
// The per-chunk extractor. The Edge Function imports it relatively; the
// browser runs the same file when the local engine does the extraction.
const importExtract = fileURLToPath(new URL('./supabase/functions/import-extract', import.meta.url));
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const modelsDir = path.join(repoRoot, 'models');

// The M0 spike needs a cross-origin-isolated document to prove the
// SharedArrayBuffer/pthreads path. Keep the headers scoped to /m0 so the
// normal app's Cloudinary images and other cross-origin embeds are not
// affected while the feasibility test is running.
function m0IsolationMiddleware() {
  return (req, res, next) => {
    if (!req.url || !req.url.startsWith('/m0')) return next();
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  };
}

// Serve the local model files with Range support, so a big GGUF can be read
// in parts. The files are never committed; a clinic copies them to the PC
// that runs the import.
function modelMiddleware() {
  return (req, res, next) => {
    if (!req.url || !req.url.startsWith('/models/')) return next();
    const relative = decodeURIComponent(req.url.replace(/^\/models\//, '').split('?')[0]);
    // A path that walks out of the models folder is refused.
    if (relative.includes('..') || relative.includes('\0')) return next();
    const filePath = path.join(modelsDir, relative);
    if (!filePath.startsWith(modelsDir + path.sep)) return next();
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return next();

    const total = fs.statSync(filePath).size;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', relative.endsWith('.json') ? 'application/json' : 'application/octet-stream');

    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? parseInt(match[2], 10) : total - 1;
        if (start >= total || end >= total || start > end) {
          res.status = 416;
          res.setHeader('Content-Range', `bytes */${total}`);
          res.end();
          return;
        }
        res.status = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
    res.setHeader('Content-Length', String(total));
    fs.createReadStream(filePath).pipe(res);
  };
}

export default defineConfig({
  resolve: {
    alias: {
      '@import-core': importCore,
      '@import-extract': importExtract,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Ship syntax older mobile WebViews can parse. `es2022` produced class
    // fields / `?.` / `??` that a stock Android WebView (and some in-app
    // browsers) reject with a SyntaxError, which left the whole app behind
    // `x-cloak` and showed a blank page. `es2019` is Chrome 73 / Android 10.
    target: 'es2019',
    // The model runtimes are large and are loaded on demand.
    chunkSizeWarningLimit: 4096,
    rollupOptions: {
      external: [],
    },
  },
  server: {
    port: 3000,
    open: false,
    // The model runs on worker threads, which need SharedArrayBuffer. That
    // needs the page to be cross-origin isolated. `credentialless` keeps
    // cross-origin images (Cloudinary) loading without a CORP header.
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
    watch: {
      // Large wasm/model artifacts are copied in by the M0 build and by the
      // model junction; watching them causes EBUSY on Windows and restarts the
      // dev server for no reason.
      ignored: ['**/m0/custom*/**', '**/models/**', '**/public/wllama/**'],
    },
    fs: {
      // The dev server must serve the shared folder outside src/.
      allow: [fileURLToPath(new URL('.', import.meta.url))],
    },
  },
  preview: {
    port: 3000,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  plugins: [
    // Lower `?.` / `??` before anything else runs. plugin-legacy re-transpiles
    // with Babel, whose optional-chaining transform crashes on this bundle
    // ("Cannot read properties of null (reading 'declarations')"). Removing the
    // syntax up front keeps that transform out of the pipeline; Babel then
    // handles async/await and classes for the old targets.
    {
      name: 'lower-modern-syntax-early',
      enforce: 'pre',
      apply: 'build',
      async transform(code, id) {
        if (!/\.(m?js)$/.test(id) || id.includes('/.vite/')) return null;
        if (!code.includes('?.') && !code.includes('??')) return null;
        // Keep `import.meta` intact: Vite replaces `import.meta.env.*` later,
        // and esbuild would otherwise shim import.meta away and break that.
        return transformWithEsbuild(code, id, {
          target: 'es2017',
          loader: 'js',
          supported: { 'import-meta': true },
        });
      },
    },
    // A `nomodule` legacy bundle for Android WebViews that have no ES-module
    // support at all (Android 6/7 ship Chrome ~44-55, where a
    // `<script type="module">` is simply ignored -- and the whole app sits
    // behind `x-cloak`, so ignoring it means a blank page). Modern browsers
    // keep the fast module build; these targets get a transpiled, polyfilled
    // copy that runs as a classic script.
    legacy({
      targets: ['Android >= 6', 'Chrome >= 49', 'iOS >= 12', 'Firefox >= 60', 'Edge >= 18'],
    }),
    {
      name: 'local-model-middleware',
      configureServer(server) {
        server.middlewares.use(m0IsolationMiddleware());
        server.middlewares.use(modelMiddleware());
      },
      configurePreviewServer(server) {
        server.middlewares.use(m0IsolationMiddleware());
        server.middlewares.use(modelMiddleware());
      },
    },
  ],
  optimizeDeps: {
    // The model runtimes ship their own wasm and must not be pre-bundled.
    exclude: ['@wllama/wllama', '@wllama/wllama-compat'],
  },
});
