import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Icons for the installable app, generated from public/favicon.svg: `npm run pwa:icons`
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#16181B' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#16181B' } },
  },
  images: ['public/favicon.svg'],
})
