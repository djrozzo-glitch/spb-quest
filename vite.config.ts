import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  root: mode === 'sikeyrosa' ? 'src/sikeyrosa' : 'src',
  base: './',
  build: {
    outDir: mode === 'sikeyrosa' ? '../../dist/sikeyrosa' : '../dist',
    emptyOutDir: true,
  },
}))
