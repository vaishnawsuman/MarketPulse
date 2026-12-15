import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

export default mergeConfig(viteConfig, defineConfig({
  test: {
    include: ['frontend/src/**/*.test.{js,jsx}'],
    clearMocks: true,
  },
}));
