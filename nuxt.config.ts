import tailwindcss from '@tailwindcss/vite';
import type { DefineNuxtConfig, NuxtConfig } from 'nuxt/config';
import pkg from './package.json';

// https://nuxt.com/docs/api/configuration/nuxt-config

const appHeaderConfig: NonNullable<NuxtConfig['app']>['head'] = {
  htmlAttrs: {
    lang: 'en',
  },
  meta: [
    {
      name: 'viewport',
      content:
        'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover',
    },
    { name: 'theme-color', content: '#FAFAFA' },
    // Apple PWA
    { name: 'apple-mobile-web-app-capable', content: 'no' },
    { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
    { name: 'apple-mobile-web-app-title', content: 'OrcaQ' },
  ],

  link: [{ rel: 'manifest', href: '/manifest.json' }],
};

const shadcnConfig: Parameters<DefineNuxtConfig>[number]['shadcn'] = {
  /**
   * Prefix for all the imported component
   */
  prefix: '',
  /**
   * Directory that the component lives in.
   * @default "./components/ui"
   */
  componentDir: './components/ui',
};

const devWatchIgnored = [
  '**/.git/**',
  '**/node_modules/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/.data/**',
  '**/.sqlite3/**',
  '**/.cache/**',
  '**/.vite/**',
  '**/dist/**',
  '**/coverage/**',
  '**/playwright-report/**',
  '**/test-results/**',
  '**/storybook-static/**',
  '**/npx-package/.output/**',
  '**/orcaq-mcp/dist/**',
  '**/.claude/**',
  '**/.claude',
  '**/.scratch/**',
  '**/.superpowers/**',
  '**/docs/**',
  '**/build/**',
  '**/SAC/**',
];

const componentDirs = [
  {
    path: '~/components',
    pathPrefix: false,
    extensions: ['vue'],
  },
];

const devWatchOptions = {
  ignored: devWatchIgnored,
};

const sqlite3ConnectionsEnabled =
  process.env.NUXT_PUBLIC_SQLITE3_CONNECTIONS_ENABLED !== 'false' &&
  process.env.NUXT_PUBLIC_SQLITE3_CONNECTIONS_ENABLED !== '0';

export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',

  ssr: false,
  telemetry: false,

  devServer: {
    host: '0.0.0.0',
    port: 3000,
  },

  runtimeConfig: {
    public: {
      amplitudeApiKey: process.env.NUXT_AMPLITUDE_API_KEY,
      ggFormLink: process.env.NUXT_GG_FORM_LINK,
      githubLink:
        process.env.NUXT_GITHUB_LINK ?? 'https://github.com/cin12211/orca-q',
      isDev: process.env.NODE_ENV !== 'production',
      sqlite3ConnectionsEnabled,
      version: pkg.version,
      showDownloadBanner:
        process.env.NUXT_PUBLIC_SHOW_DOWNLOAD_BANNER === 'true',
      downloadLink:
        process.env.NUXT_PUBLIC_DOWNLOAD_LINK ??
        'https://github.com/cin12211/orca-q/releases',
      discordLink: process.env.NUXT_DISCORD_LINK ?? 'https://discord.gg/orcaq',
      donateLink: process.env.NUXT_DONATE_LINK ?? 'https://ko-fi.com/ynnic',
    },
  },

  devtools: {
    enabled: true,

    timeline: {
      enabled: true,
    },
  },
  modules: [
    // '@nuxt/test-utils/module',
    'shadcn-nuxt',
    '@nuxt/icon',
    '@nuxtjs/color-mode',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    'nuxt-typed-router',
    '@formkit/auto-animate',
    // '@nuxtjs/storybook',
    // 'nuxt-mcp-dev',
    (_options, nuxt) => {
      nuxt.options.ignore.push(...devWatchIgnored);
    },
  ],
  nitro: {
    watchOptions: devWatchOptions,
    externals: {
      traceOptions: {
        // @mastra/core looks up CLIs under node_modules/.bin at runtime, so
        // the tracer would copy every bin target (Electron, Playwright...)
        // into the server output. None of them is needed there.
        ignore: (path: string) => path.includes('node_modules/.bin/'),
      },
    },
  },
  css: ['~/assets/css/tailwind.css', 'vue-json-pretty/lib/styles.css'],
  colorMode: {
    preference: 'light',
    fallback: 'light',
    classSuffix: '',
    globalName: '__NUXT_COLOR_MODE__',
    componentName: 'ColorScheme',
    storage: 'localStorage',
    storageKey: 'nuxt-color-mode',
  },
  vite: {
    clearScreen: false,
    envPrefix: ['VITE_'],
    plugins: [tailwindcss()],
    server: {
      strictPort: true,
      watch: devWatchOptions,
    },
  },
  shadcn: shadcnConfig,
  icon: {
    serverBundle: 'local',
    // ssr is off, so any icon missing from the client bundle is fetched from
    // the Iconify CDN. Scan .ts/.js too so icons named in constants are bundled.
    clientBundle: {
      scan: {
        globInclude: ['**/*.{vue,jsx,tsx,ts,js,md,mdc,mdx,yml,yaml}'],
      },
      includeCustomCollections: true,
    },
    provider: 'iconify',
    customCollections: [
      {
        prefix: 'icons',
        dir: './assets/icons',
      },
    ],
  },
  imports: {
    autoImport: true,
    dirs: ['core/composables'],
  },
  components: {
    dirs: componentDirs,
  },
  piniaPluginPersistedstate: {
    storage: 'localStorage',
  },
  app: {
    head: appHeaderConfig,
  },
  watch: ['app.vue', 'nuxt.config.ts'],
  watchers: {
    chokidar: devWatchOptions,
  },
  ignore: ['**/docs/**', '**/.sqlite3/**', '**/.claude/**'],
  spaLoadingTemplate: true,
});
