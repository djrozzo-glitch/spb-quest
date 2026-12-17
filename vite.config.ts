import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  root: mode === 'sikeyrosa' ? 'src/sikeyrosa' : 'src',
  base: './',
  build: {
    rollupOptions: mode === 'sikeyrosa' ? {
      output: {
        assetFileNames: asset => asset.names[0]?.endsWith('.mp3')
          ? 'music/[name][extname]' : 'assets/[name]-[hash][extname]',
      },
    } : undefined,
    outDir: mode === 'sikeyrosa' ? '../../dist/sikeyrosa' : '../dist',
    emptyOutDir: true,
  },
}))
