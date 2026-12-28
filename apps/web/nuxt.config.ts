import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: false,
  devtools: { enabled: false },

  alias: {
    '@nc/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    '@nc/sdk': fileURLToPath(new URL('../../packages/sdk/src/index.ts', import.meta.url)),
    '@nc/formula-engine': fileURLToPath(
      new URL('../../packages/formula-engine/src/index.ts', import.meta.url),
    ),
  },

  app: {
    head: {
      title: 'RoyTable',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '64x64', href: '/logo-64.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      ],
    },
  },

  modules: ['@pinia/nuxt', '@unocss/nuxt', '@nuxtjs/i18n'],

  css: [
    '@fontsource/inter/400.css',
    '@fontsource/inter/500.css',
    '@fontsource/inter/600.css',
    'ant-design-vue/dist/reset.css',
    'splitpanes/dist/splitpanes.css',
    '~/assets/styles/tokens.css',
    '~/assets/styles/main.css',
  ],

  i18n: {
    restructureDir: 'i18n',
    langDir: '.',
    strategy: 'no_prefix',
    defaultLocale: 'en',
    lazy: false,
    locales: [
      { code: 'en', name: 'English', file: 'en.json' },
      { code: 'vi', name: 'Tiếng Việt', file: 'vi.json' },
    ],
    detectBrowserLanguage: false,
    bundle: {
      optimizeTranslationDirective: false,
    },
  },

  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:8080',
      appName: process.env.NUXT_PUBLIC_APP_NAME || 'RoyTable',
    },
  },

  nitro: {
    devProxy: {
      '/api': {
        target: `${process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:8080'}/api`,
        changeOrigin: true,
      },
      '/swagger': {
        target: `${process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:8080'}/swagger`,
        changeOrigin: true,
      },
    },
  },

  vite: {
    optimizeDeps: {
      include: ['ant-design-vue', 'splitpanes', 'lucide-vue-next'],
    },
  },
});
