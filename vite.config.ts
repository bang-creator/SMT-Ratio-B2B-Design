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
        'components/tabs/ds-tabs': path.resolve(import.meta.dirname, 'src/components/tabs/ds-tabs.ts'),
        'components/segmented/ds-segmented': path.resolve(import.meta.dirname, 'src/components/segmented/ds-segmented.ts'),
        'components/badge/ds-badge': path.resolve(import.meta.dirname, 'src/components/badge/ds-badge.ts'),
        'components/callout/ds-callout': path.resolve(import.meta.dirname, 'src/components/callout/ds-callout.ts'),
        'components/toast/ds-toast': path.resolve(import.meta.dirname, 'src/components/toast/ds-toast.ts'),
        'components/progress/ds-progress': path.resolve(import.meta.dirname, 'src/components/progress/ds-progress.ts'),
        'components/pagination/ds-pagination': path.resolve(import.meta.dirname, 'src/components/pagination/ds-pagination.ts'),
        'components/date-picker/ds-date-picker': path.resolve(import.meta.dirname, 'src/components/date-picker/ds-date-picker.ts'),
        'components/file-uploader/ds-file-uploader': path.resolve(import.meta.dirname, 'src/components/file-uploader/ds-file-uploader.ts'),
        'components/list/ds-list': path.resolve(import.meta.dirname, 'src/components/list/ds-list.ts'),
        'components/ai/ds-ai-status': path.resolve(import.meta.dirname, 'src/components/ai/ds-ai-status.ts'),
        'components/stepper/ds-stepper': path.resolve(import.meta.dirname, 'src/components/stepper/ds-stepper.ts'),
        'components/command-palette/ds-command-palette': path.resolve(
          import.meta.dirname,
          'src/components/command-palette/ds-command-palette.ts',
        ),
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
