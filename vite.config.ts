import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { VantResolver } from '@vant/auto-import-resolver'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import pxtorem from 'postcss-pxtorem'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxy = env.VITE_APP_PROXY_TARGET
    ? {
        '/act': {
          target: env.VITE_APP_PROXY_TARGET,
          changeOrigin: true,
        },
      }
    : undefined

  return {
    base: env.VITE_APP_PUBLIC_PATH || './',
    plugins: [
      vue(),
      AutoImport({
        dts: false,
        resolvers: [VantResolver({ importStyle: false })],
      }),
      Components({
        dts: false,
        resolvers: [VantResolver({ importStyle: false })],
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    css: {
      postcss: {
        plugins: [
          pxtorem({
            rootValue: 37.5,
            propList: ['*'],
            minPixelValue: 2,
          }),
        ],
      },
    },
    server: {
      host: '0.0.0.0',
      port: 8090,
      open: true,
      proxy,
    },
  }
})
