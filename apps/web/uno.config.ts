import { defineConfig, presetUno } from 'unocss';

export default defineConfig({
  presets: [presetUno()],
  theme: {
    colors: {
      primary: '#3366FF',
      accent: '#EC4899',
      'nc-canvas': 'var(--nc-bg-canvas)',
      'nc-elevated': 'var(--nc-bg-elevated)',
      'nc-grid-header': 'var(--nc-grid-header-bg)',
      'nc-grid-footer': 'var(--nc-grid-footer-bg)',
      'nc-grid-line': 'var(--nc-grid-line)',
      'nc-sidebar-active': 'var(--nc-sidebar-active-bg)',
      'nc-rail-active': 'var(--nc-minirail-active-bg)',
    },
    fontFamily: {
      sans: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', Arial, sans-serif",
    },
  },
});
