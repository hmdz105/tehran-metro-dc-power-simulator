#!/usr/bin/env node
// Zero-dependency offline bundler: builds a single standalone HTML file
// into dist/tehran-metro-dc-simulator-offline.html that works directly via file://
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'tehran-metro-dc-simulator-offline.html');

async function inlineCss(entryPath) {
  const raw = await fs.readFile(entryPath, 'utf8');
  const dir = path.dirname(entryPath);
  const lines = raw.split('\n');
  const out = [];
  for (const line of lines) {
    const m = line.match(/^\s*@import\s+url\(["'](.+?)["']\);\s*$/);
    if (m) {
      const target = path.resolve(dir, m[1]);
      out.push(await inlineCss(target));
    } else {
      out.push(line);
    }
  }
  return out.join('\n');
}

async function collectJsModules(entryPath, visited = new Set(), ordered = []) {
  const abs = path.resolve(entryPath);
  if (visited.has(abs)) return ordered;
  visited.add(abs);

  const raw = await fs.readFile(abs, 'utf8');
  const dir = path.dirname(abs);

  // Match static ES imports (single-line or multi-line)
  const importRegex = /^import\s+[\s\S]*?from\s+['"](\.[^'"]+)['"];?\s*$/gm;
  let match;
  while ((match = importRegex.exec(raw)) !== null) {
    const depPath = path.resolve(dir, match[1]);
    await collectJsModules(depPath, visited, ordered);
  }

  ordered.push({ abs, rel: path.relative(ROOT, abs), raw });
  return ordered;
}

function stripModuleSyntax(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(?=(?:const|let|var|function|class)\b)/gm, '');
}

async function build() {
  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const css = await inlineCss(path.join(ROOT, 'styles', 'main.css'));
  const modules = await collectJsModules(path.join(ROOT, 'src', 'main.js'));

  const bundledJs = [
    '(function () {',
    "  'use strict';",
    ...modules.map(m => `\n  // ---- ${m.rel} ----\n${stripModuleSyntax(m.raw).trim()}\n`),
    '})();'
  ].join('\n');

  const standalone = html
    .replace(
      /<link\s+rel="stylesheet"\s+href="\.\/styles\/main\.css"\s*\/>/,
      `<style>\n${css}\n  </style>`
    )
    .replace(
      /<script\s+type="module"\s+src="\.\/src\/main\.js"><\/script>/,
      `<script>\n${bundledJs}\n  </script>`
    );

  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.writeFile(OUT_FILE, standalone, 'utf8');
  const stat = await fs.stat(OUT_FILE);
  console.log(`Built offline bundle: ${path.relative(ROOT, OUT_FILE)} (${(stat.size / 1024).toFixed(1)} KB, ${modules.length} JS modules)`);
}

build().catch(err => {
  console.error(err);
  process.exit(1);
});
