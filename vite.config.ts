import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: path.resolve(import.meta.dirname, 'src/index.ts'),
        'core/index': path.resolve(import.meta.dirname, 'src/core/index.ts'),
        'icons/ds-icon': path.resolve(import.meta.dirname, 'src/icons/ds-icon.ts'),
        'primitives/ds-popover': path.resolve(import.meta.dirname, 'src/primitives/ds-popover.ts'),
        'primitives/ds-listbox': path.resolve(import.meta.dirname, 'src/primitives/ds-listbox.ts'),
        'components/button/ds-button': path.resolve(import.meta.dirname, 'src/components/button/ds-button.ts'),
        'components/input/ds-input': path.resolve(import.meta.dirname, 'src/components/input/ds-input.ts'),
        'components/textarea/ds-textarea': path.resolve(import.meta.dirname, 'src/components/textarea/ds-textarea.ts'),
        'components/checkbox/ds-checkbox': path.resolve(import.meta.dirname, 'src/components/checkbox/ds-checkbox.ts'),
        'components/radio/ds-radio': path.resolve(import.meta.dirname, 'src/components/radio/ds-radio.ts'),
        'components/switch/ds-switch': path.resolve(import.meta.dirname, 'src/components/switch/ds-switch.ts'),
        'components/select/ds-select': path.resolve(import.meta.dirname, 'src/components/select/ds-select.ts'),
        'components/dialog/ds-dialog': path.resolve(import.meta.dirname, 'src/components/dialog/ds-dialog.ts'),
        'components/menu/ds-menu': path.resolve(import.meta.dirname, 'src/components/menu/ds-menu.ts'),
        'components/tooltip/ds-tooltip': path.resolve(import.meta.dirname, 'src/components/tooltip/ds-tooltip.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      external: ['lit', /^lit\//, '@floating-ui/dom'],
    },
  },
});
