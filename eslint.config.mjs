import { defineConfig } from 'eslint/config'
import { tanstackConfig } from '@tanstack/eslint-config'

export default defineConfig([
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', '.output/**', '.tanstack/**'],
  },
  ...tanstackConfig,
])
