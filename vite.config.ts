import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({command, mode}) => {
  const isProdBuild = command === 'build' && mode === 'production';
  const enableDevTools = command === 'serve';
  return {
    define: {
      __ENABLE_DEV_TOOLS__: JSON.stringify(enableDevTools),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isProdBuild
        ? [
            {
              name: 'strip-dev-asset-calibrator',
              apply: 'build' as const,
              enforce: 'pre' as const,
              resolveId(id: string) {
                if (id.endsWith('/AssetCalibrator') || id.endsWith('/AssetCalibrator.tsx')) {
                  return '\0empty-dev-calibrator';
                }
                return null;
              },
              load(id: string) {
                if (id === '\0empty-dev-calibrator') {
                  return 'export default function() { return null; }';
                }
                return null;
              },
            },
          ]
        : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      minify: 'oxc',
      cssMinify: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {name: 'pixi', test: /node_modules[\\/]pixi\.js[\\/]/},
              {name: 'firebase', test: /node_modules[\\/](firebase|@firebase)[\\/]/},
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
