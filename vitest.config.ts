import viteReact from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

// Kept apart from vite.config.ts: the Start and Nitro plugins load a second copy of React,
// which breaks hooks in component tests, and keep the process alive after the run.
export default defineConfig({
  plugins: [
    tsconfigPaths({ projects: ['./tsconfig.json'] }),
    viteReact({ babel: { plugins: ['babel-plugin-react-compiler'] } }),
  ],
})
