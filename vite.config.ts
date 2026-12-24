import { existsSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Replaces the favicon's file path in index.html with a data URI, so no separate icon file is needed.
function inlineFavicon(): Plugin {
  const src = '/src/assets/icon.png'
  return {
    name: 'inline-favicon',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!existsSync('.' + src)) {
          console.warn('No ' + src.slice(1) + ' found, building without a favicon.')
          return html.replace(/\s*<link rel="icon"[^>]*>/, '')
        }
        const data = readFileSync('.' + src).toString('base64')
        return html.replace('href="' + src + '"', 'href="data:image/png;base64,' + data + '"')
      },
    },
  }
}

// Copies the license files into dist/ so they travel with the built app.
function shipLicenses(): Plugin {
  return {
    name: 'ship-licenses',
    generateBundle() {
      for (const fileName of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName, 'utf8') })
      }
    },
  }
}

// Builds dist/index.html with all JS, CSS and the icon inlined, so it runs from file:// with no server.
export default defineConfig({
  base: './',
  plugins: [react(), inlineFavicon(), viteSingleFile(), shipLicenses()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 100_000,
  },
})
