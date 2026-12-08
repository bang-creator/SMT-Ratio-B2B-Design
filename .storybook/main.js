export default {
  stories: ['../vanilla/**/*.stories.js', '../stories/**/*.stories.js'],
  staticDirs: [{ from: '../assets', to: '/assets' }],
  addons: [],
  framework: { name: '@storybook/html-vite', options: {} },
};
