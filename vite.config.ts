/// <reference types="vitest/config" />
import type { Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import Vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'
import Pages from 'vite-plugin-pages'
import { siteOrigin } from './scripts/site.ts'

function siteMetadata(): Plugin {
  let origin = ''
  return {
    name: 'proto-site',
    configResolved({ command, env }) {
      if (command === 'build' && env.VITE_SITE_ORIGIN)
        origin = siteOrigin(env.VITE_SITE_ORIGIN)
    },
    transformIndexHtml(source) {
      // Chrome 在 Hash 切步时会再次取图标。内嵌同一份小图，离线回放无需请求。
      const icon = readFileSync(new URL('./public/favicon.png', import.meta.url), 'base64')
      const html = source.replace('href="/favicon.png"', `href="data:image/png;base64,${icon}"`)
      if (!origin)
        return { html, tags: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex,nofollow' } }] }

      return { html, tags: [
        { tag: 'link', attrs: { rel: 'canonical', href: `${origin}/` } },
        { tag: 'meta', attrs: { property: 'og:url', content: `${origin}/` } },
        { tag: 'meta', attrs: { property: 'og:image', content: `${origin}/og-proto.png` } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'p1 经 Person.prototype 在 Object.prototype 命中 toString' } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: `${origin}/og-proto.png` } },
      ] }
    },
  }
}

export default defineConfig({
  build: { license: { fileName: 'third-party.txt' } },
  worker: { format: 'es' },
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    siteMetadata(),
    Vue(),
    UnoCSS(),
    Pages({ dirs: 'src/pages' }),
    AutoImport({
      imports: ['vue', 'vue-router', '@vueuse/core'],
      dts: 'src/auto-imports.d.ts',
    }),
    Components({ dirs: ['src/components'], dts: 'src/components.d.ts' }),
  ],
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts'],
  },
})
