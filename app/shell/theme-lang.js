import { avatarSrc } from '../shared/avatar.js';
export function initThemeAndLang(SMT_RATIO_APP) {
  const THEME_STORAGE_KEY = 'smt-theme-pref';
  const urlParams = new URLSearchParams(window.location.search);
  const themeParam = urlParams.get('theme');
  const osDarkMedia = window.matchMedia?.('(prefers-color-scheme: dark)');

  const getStoredThemePref = () => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'system' || saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage restriction
    }
    return 'dark';
  };

  const resolveEffectiveTheme = (pref) => (
    pref === 'system' ? (osDarkMedia?.matches ? 'dark' : 'light') : (pref === 'light' ? 'light' : 'dark')
  );

  const THEME_NAMES = {
    system: 'System',
    light: 'Light mode',
    dark: 'Dark mode'
  };

  const themeMenu = document.querySelector('[data-ux-theme-menu]');
  const themeTrigger = document.querySelector('[data-ux-theme-trigger]');
  const themeLabelEl = document.querySelector('[data-ux-theme-label]');
  let themePref = (themeParam === 'light' || themeParam === 'dark' || themeParam === 'system')
    ? themeParam
    : getStoredThemePref();

  const applyThemePreference = (nextPref, persist = true) => {
    themePref = (nextPref === 'light' || nextPref === 'dark' || nextPref === 'system') ? nextPref : 'dark';
    const resolved = resolveEffectiveTheme(themePref);
    document.documentElement.dataset.theme = resolved;
    SMT_RATIO_APP.theme = resolved;
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, themePref);
      } catch {
        // Ignore storage restriction
      }
    }
    const themeName = THEME_NAMES[themePref] || 'Dark mode';
    if (themeLabelEl) themeLabelEl.textContent = themeName;
    if (themeTrigger) {
      themeTrigger.setAttribute('aria-label', `Theme: ${themeName}`);
      themeTrigger.querySelectorAll('[data-theme-icon]').forEach((iconEl) => {
        iconEl.hidden = iconEl.dataset.themeIcon !== themePref;
      });
    }
    themeMenu?.querySelectorAll('ds-menu-item[value]').forEach((item) => {
      item.checked = item.value === themePref;
    });
  };

  applyThemePreference(themePref, false);

  osDarkMedia?.addEventListener('change', () => {
    if (themePref === 'system') applyThemePreference('system', false);
  });

  themeMenu?.addEventListener('ds-select', (event) => {
    if (event.detail?.value) applyThemePreference(event.detail.value);
  });

  const motionParam = urlParams.get('motion');
  if (motionParam === 'reduce' || motionParam === 'reduced') {
    document.documentElement.dataset.reducedMotion = 'true';
  }

  window.SMT_RATIO_APP = SMT_RATIO_APP;

  const LANGUAGE_NAMES = {
    ko: '한국어',
    en: 'English',
    vi: 'Tiếng Việt'
  };

  const languageMenu = document.querySelector('[data-ds-language-menu]');
  const languageLabel = languageMenu?.querySelector('[data-ds-language-label]');
  const languageTrigger = languageMenu?.querySelector('[data-ds-language-trigger]');

  languageMenu?.addEventListener('ds-select', (event) => {
    const value = event.detail?.value;
    const nextLabel = LANGUAGE_NAMES[value];
    if (!nextLabel || !languageLabel) return;
    languageLabel.textContent = nextLabel;
    languageTrigger?.setAttribute('aria-label', `Language: ${nextLabel}`);
    languageMenu?.querySelectorAll('ds-menu-item[value]').forEach((item) => {
      item.checked = item.value === value;
    });
    SMT_RATIO_APP.language = value;
    document.documentElement.lang = value;
  });

  const accountMenu = document.querySelector('[data-ux-account-menu]');
  accountMenu?.querySelectorAll('img.ds-avatar').forEach((avatar) => {
    avatar.src = avatarSrc(accountMenu.querySelector('.ds-sidebar__account-title').textContent);
  });
  accountMenu?.addEventListener('ds-select', (event) => {
    if (event.detail?.value === 'logout') {
      window.location.assign('./login.html');
    }
  });
}
