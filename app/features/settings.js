import { avatarSrc } from '../shared/avatar.js';
import { ICON_BOLT, ICON_TOUCH_APP } from '../data/icons.js';

function bindModePreview(card) {
  const preview = card.querySelector('ds-stepper');
  const restingStep = preview.getAttribute('active');
  const auto = card.querySelector('ds-radio').getAttribute('value') === 'auto';
  preview.steps = [1, 2, 3, 4].map((step) => ({ id: String(step), label: '' }));
  const marker = document.createElement('span');
  marker.className = 'ux-mode-marker';
  marker.innerHTML = auto ? ICON_BOLT : ICON_TOUCH_APP;
  preview.after(marker);

  const icon = marker.firstElementChild;
  const timers = [];
  let gesture;
  const pause = 900;
  const later = (fn, delay) => timers.push(window.setTimeout(fn, delay));
  const clearTimers = () => timers.splice(0).forEach((id) => window.clearTimeout(id));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.dataset.reducedMotion === 'true';

  function repeatAfterGesture() {
    gesture.onfinish = () => later(startCycle, pause);
  }

  function startCycle() {
    clearTimers();
    if (!card.matches(':hover') || reducedMotion()) {
      resetPreview();
      return;
    }
    // Keep the rail mounted and transition directly from the current position.
    preview.instant = false;
    marker.classList.remove('is-running');
    preview.active = '1';
    later(auto ? playAuto : playStandard, 400);
  }

  function playStandard() {
    for (let i = 0; i < 3; i++) {
      later(() => {
        gesture = icon.animate([
          { transform: 'none' },
          { transform: 'scale(.9) rotate(-5deg)', offset: .22 },
          { transform: 'translateY(-5px) rotate(7deg)', offset: .55 },
          { transform: 'translateY(1px) scale(.98)', offset: .85 },
          { transform: 'none' },
        ], { duration: 580, easing: 'ease-in-out' });
        if (i === 2) repeatAfterGesture();
        later(() => { preview.active = String(i + 2); }, 150);
      }, i * 810);
    }
  }

  function playAuto() {
    // One continuous glide. The rail fills just ahead of the bolt.
    marker.classList.add('is-running');
    gesture = icon.animate([
      { transform: 'none' },
      { transform: 'translateX(-3px) rotate(-12deg)', offset: .12 },
      { transform: 'rotate(12deg) scale(1.08)', offset: .48 },
      { transform: 'translateX(2px) rotate(4deg)', offset: .87 },
      { transform: 'none' },
    ], { duration: 1120, easing: 'ease-in-out' });
    repeatAfterGesture();
    [225, 465, 700].forEach((delay, i) => {
      later(() => { preview.active = String(i + 2); }, delay);
    });
  }

  function resetPreview() {
    clearTimers();
    // Let the gesture settle naturally while the rail returns from its current position.
    if (gesture) gesture.onfinish = null;
    marker.classList.remove('is-running');
    preview.instant = reducedMotion();
    preview.active = restingStep;
  }
  card.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch' || reducedMotion()) return;
    later(startCycle, 110);
  });
  card.addEventListener('pointerleave', resetPreview);
  card.addEventListener('pointercancel', resetPreview);
}

export function mountSettings(settings, ctx, sidebarEl) {
  const { store } = ctx;
  settings.querySelector('ds-tabs').addEventListener('ds-change', ({ detail }) => {
    settings.querySelectorAll('[data-settings-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.settingsPanel !== detail.value;
    });
  });
  const fullName = settings.querySelector('[data-profile="name"]');
  const saveProfile = settings.querySelector('[data-profile-save]');
  const syncProfile = () => {
    const name = fullName.value.trim();
    saveProfile.disabled = !name || name === ctx.fn.getCurrentAccount().name;
  };
  fullName.addEventListener('ds-input', syncProfile);
  saveProfile.addEventListener('click', () => {
    const name = fullName.value.trim();
    if (!name || saveProfile.disabled) return;
    ctx.fn.setCurrentAccountName(name);
    fullName.value = name;
    const menu = sidebarEl.querySelector('[data-ux-account-menu]');
    menu.querySelectorAll('.ds-sidebar__account-title, .ux-account-menu__name').forEach((el) => {
      el.textContent = name;
    });
    menu.querySelectorAll('img.ds-avatar').forEach((avatar) => { avatar.src = avatarSrc(name); });
    menu.querySelector('[data-ux-account-trigger]').setAttribute('aria-label', `${name}, ${ctx.fn.getCurrentAccount().role}`);
    syncProfile();
    ctx.showUxToast('Name saved');
  });

  const modes = settings.querySelector('ds-radio-group');
  const actions = settings.querySelectorAll('[data-mode-actions] ds-button');
  modes.querySelectorAll('.ux-mode-option').forEach(bindModePreview);

  const defaultMode = () => store.defaultMode ?? 'standard';
  const syncMode = () => {
    actions.forEach((button) => { button.disabled = modes.value === defaultMode(); });
  };
  const resetMode = () => {
    modes.value = defaultMode();
    syncMode();
  };
  modes.addEventListener('ds-change', syncMode);
  modes.addEventListener('click', (event) => {
    const radio = event.target.closest('.ux-mode-option')?.querySelector('ds-radio');
    if (!radio || radio.disabled) return;
    modes.value = radio.value;
    radio.focus();
    syncMode();
  });
  settings.querySelector('[data-mode-cancel]').addEventListener('click', resetMode);
  settings.querySelector('[data-mode-save]').addEventListener('click', () => {
    store.defaultMode = modes.value;
    syncMode();
    ctx.showUxToast('Default mode saved');
  });

  function refresh() {
    const account = ctx.fn.getCurrentAccount();
    settings.querySelectorAll('[data-profile]').forEach((field) => {
      field.value = String(account[field.dataset.profile]);
    });
    syncProfile();
    resetMode();
  }

  return { refresh };
}
