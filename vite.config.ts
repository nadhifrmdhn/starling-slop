import { fileURLToPath, URL } from 'node:url';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function cloudflareAnalyticsPlugin(token: string, isBuild: boolean): Plugin {
  return {
    name: 'starling-cf-web-analytics',
    transformIndexHtml(html) {
      if (!isBuild || !token) {
        return html;
      }
      const beaconConfig = JSON.stringify({ token });
      return {
        html,
        tags: [
          {
            tag: 'script',
            attrs: {
              defer: true,
              src: 'https://static.cloudflareinsights.com/beacon.min.js',
              'data-cf-beacon': beaconConfig,
            },
            injectTo: 'body',
          },
        ],
      };
    },
  };
}

const fromRoot = (relativePath: string): string =>
  fileURLToPath(new URL(relativePath, import.meta.url));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cfToken = (env.VITE_CF_ANALYTICS_TOKEN ?? '').trim();

  return {
    plugins: [
      react(),
      tailwindcss(),
      cloudflareAnalyticsPlugin(cfToken, command === 'build'),
    ],
    resolve: {
      alias: {
        '@contracts': fromRoot('./src/contracts'),
        '@data': fromRoot('./src/data'),
        '@sim': fromRoot('./src/sim'),
        '@runtime': fromRoot('./src/runtime'),
        '@render': fromRoot('./src/render'),
        '@ui': fromRoot('./src/ui'),
      },
    },
    build: {
      target: 'es2022',
      sourcemap: false,
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
