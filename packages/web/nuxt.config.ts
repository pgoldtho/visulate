import { defineNuxtConfig } from 'nuxt/config'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-11-29',

  devtools: { enabled: true },

  experimental: {
    appManifest: false,
  },

  components: [
    {
      path: '~/components',
      extensions: ['.vue'],
    },
  ],

  devServer: {
    port: parseInt(process.env.PORT || '3003', 10),
    host: process.env.HOST || '0.0.0.0',
  },

  modules: [
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
  ],

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    // Private keys (server-side only)
    apiBackendUrl: process.env.BACKEND_API_URL || process.env.API_URL || 'http://localhost:4004',
    // Public keys exposed to the client
    public: {
      appName: 'Visulate Property Management',
      apiBaseUrl: process.env.API_BASE_URL || '/api',
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  nitro: {
    routeRules: {
      '/api/**': { cors: true },
    },
  },

  app: {
    head: {
      title: 'Visulate Property Management',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Modern Property Management & Accounting Platform' },
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
      ],
    },
  },
})
