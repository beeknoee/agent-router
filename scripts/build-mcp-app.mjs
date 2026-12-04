import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PLUGIN_DIR = join(ROOT, 'plugins', 'codex-router')

async function main() {
  // 1. Bundle app-backend.mjs for plugins/codex-router/bin/app-backend.mjs (Node 18+ ESM, zero external deps)
  await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'mcp-app-backend.mjs')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    outfile: join(PLUGIN_DIR, 'bin', 'app-backend.mjs'),
  })

  // 2. Load renderPanelHtml from bundled webview module in memory
  const webviewBuild = await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'webview.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  })
  const webviewDataUrl = 'data:text/javascript;base64,' + Buffer.from(webviewBuild.outputFiles[0].text, 'utf8').toString('base64')
  const { renderPanelHtml } = await import(webviewDataUrl)

  // 3. Bundle mcp-app-client.ts (with @modelcontextprotocol/ext-apps) into a single browser IIFE
  const clientBuild = await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'mcp-app-client.ts')],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    minify: true,
    write: false,
  })
  const clientJs = clientBuild.outputFiles[0].text

  // 4. Inline SVG logos as base64 data URIs
  const toSvgDataUri = (rel) =>
    'data:image/svg+xml;base64,' + readFileSync(join(ROOT, rel)).toString('base64')
  const codexLogo = toSvgDataUri(join('media', 'codex-logo.svg'))
  const agyLogo = toSvgDataUri(join('media', 'antigravity-logo.svg'))

  const mountScript =
    `window.createPanel = createPanel;\n` +
    `window.__CODEX_LOGO__ = ${JSON.stringify(codexLogo)};\n` +
    `window.__AGY_LOGO__ = ${JSON.stringify(agyLogo)};\n` +
    clientJs

  const html = renderPanelHtml(mountScript)
  const outHtml = join(PLUGIN_DIR, 'app', 'panel.html')
  mkdirSync(dirname(outHtml), { recursive: true })
  writeFileSync(outHtml, html, 'utf8')
  console.log(`Built MCP App: ${outHtml} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
