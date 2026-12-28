import { avatarSrc } from '../../shared/avatar.js';
import { ICON_NOTIFICATIONS } from '../../data/icons.js';

const NOTIFICATION_FIXTURES = [
  { actor: 'Minh Tran', verb: 'assigned you to', caseId: 'CASE-2026-0147', time: '4 min ago', unread: true },
  { actor: 'Lan Pham', verb: 'assigned you to', caseId: 'CASE-2026-0142', time: '18 min ago', unread: true },
  { actor: 'Quang Le', verb: 'removed you from', caseId: 'CASE-2026-0138', time: '1 hour ago', unread: true },
  { actor: 'An Nguyen', verb: 'assigned you to', caseId: 'CASE-2026-0135', time: '3 hours ago', unread: false },
  { actor: 'Mai Vo', verb: 'assigned you to', caseId: 'CASE-2026-0129', time: 'Yesterday', unread: false },
];

function renderNotificationEvent(notification) {
  const item = document.createElement('li');
  item.className = 'ux-notifications__event';
  if (notification.unread) item.classList.add('is-unread');
  item.dataset.read = String(!notification.unread);
  item.dataset.notificationId = notification.id || notification.caseId;

  const avatar = document.createElement('img');
  avatar.className = 'ds-avatar';
  avatar.alt = '';
  avatar.src = avatarSrc(notification.actor);


  const message = document.createElement('p');
  message.className = 'ux-notifications__message';
  const actor = document.createElement('strong');
  actor.textContent = notification.actor;
  const caseId = document.createElement('span');
  caseId.className = 'ux-notifications__case-id';
  caseId.textContent = notification.caseId;
  message.append(actor, ' ', notification.verb, ' ', caseId);

  const time = document.createElement('time');
  time.textContent = notification.time;

  const statusDot = document.createElement('button');
  statusDot.type = 'button';
  statusDot.className = 'ux-notifications__status-dot';
  statusDot.dataset.notificationToggle = item.dataset.notificationId;
  const nextLabel = notification.unread ? 'Mark as read' : 'Mark as unread';
  statusDot.setAttribute('aria-label', nextLabel + ', ' + notification.caseId);
  statusDot.title = nextLabel;

  item.append(avatar, message, time, statusDot);
  return item;
}

let publishNotification;

export function notifyUnassigned(caseId) {
  publishNotification?.({
    id: crypto.randomUUID(), actor: 'Quang Le', verb: 'removed you from',
    caseId, time: 'Just now', unread: true,
  });
}

export function notifyAnalysisReady(caseId, draft, step) {
  publishNotification?.({
    id: crypto.randomUUID(), actor: 'AI', verb: `finished Step ${step} on ${draft} for`,
    caseId, time: 'Just now', unread: true,
  });
}

export function initNotifications() {
  const profile = document.querySelector('.ux-sidebar-profile');
  if (!profile || profile.querySelector('[data-notifications-root]')) return;

  const state = {
    filter: 'all',
    notifications: NOTIFICATION_FIXTURES.map((notification) => ({ ...notification })),
  };

  const popover = document.createElement('ds-popover');
  popover.className = 'ux-notifications-popover';
  popover.dataset.notificationsRoot = '';
  popover.setAttribute('placement', 'top-start');

  const trigger = document.createElement('button');
  trigger.slot = 'trigger';
  trigger.type = 'button';
  trigger.className = 'ux-notifications__bell';
  trigger.dataset.notificationsTrigger = '';
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'notifications-panel');

  trigger.innerHTML = ICON_NOTIFICATIONS;

  const count = document.createElement('span');
  count.className = 'ux-notifications__count';
  count.setAttribute('aria-hidden', 'true');

  trigger.append(count);

  const panel = document.createElement('section');
  panel.id = 'notifications-panel';
  panel.dataset.notificationsPanel = '';
  panel.className = 'ux-notifications__panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'notifications-title');

  const header = document.createElement('div');
  header.className = 'ux-notifications__header';
  const heading = document.createElement('h2');
  heading.id = 'notifications-title';
  heading.textContent = 'Notifications';
  const unreadBadge = document.createElement('ds-badge');
  unreadBadge.setAttribute('pill', '');
  unreadBadge.setAttribute('tone', 'neutral');
  heading.append(unreadBadge);
  const markAll = document.createElement('ds-button');
  markAll.dataset.notificationsMarkAll = '';
  markAll.setAttribute('variant', 'ghost');
  markAll.textContent = 'Mark all as read';
  header.append(heading);

  const filters = document.createElement('ds-segmented');
  filters.className = 'ux-notifications__filters';
  filters.setAttribute('size', 'sm');
  filters.setAttribute('aria-label', 'Notification filter');
  ['all', 'unread'].forEach((filterName) => {
    const filter = document.createElement('button');
    filter.value = filterName;
    filter.textContent = filterName === 'all' ? 'All' : 'Unread';
    filters.append(filter);
  });

  const list = document.createElement('ul');
  list.id = 'notifications-list';
  list.className = 'ux-notifications__list ds-scrollbar';
  list.setAttribute('aria-live', 'polite');

  function getUnreadCount() {
    return state.notifications.filter((notification) => notification.unread).length;
  }

  function updateTrigger(unreadCount) {
    count.hidden = unreadCount === 0;
    trigger.setAttribute(
      'aria-label',
      unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications, no unread notifications',
    );
  }

  function renderList() {
    list.replaceChildren();
    const visibleNotifications = state.notifications.filter(
      (notification) => state.filter === 'all' || notification.unread,
    );

    if (visibleNotifications.length === 0 && state.filter === 'unread') {
      const emptyState = document.createElement('li');
      emptyState.className = 'ux-notifications__empty';
      emptyState.textContent = 'All caught up';
      const viewAll = document.createElement('ds-button');
      viewAll.textContent = 'View all notifications';
      viewAll.addEventListener('click', () => {
        state.filter = 'all';
        render();
        list.querySelector('button')?.focus();
      });
      emptyState.append(viewAll);
      list.append(emptyState);
      return;
    }

    visibleNotifications.forEach((notification) => list.append(renderNotificationEvent(notification)));
  }

  function render() {
    const unreadCount = getUnreadCount();
    updateTrigger(unreadCount);
    unreadBadge.hidden = unreadCount === 0;
    unreadBadge.textContent = String(unreadCount);
    unreadBadge.setAttribute('aria-label', unreadCount + ' unread');
    filters.value = state.filter;
    markAll.hidden = unreadCount === 0;
    renderList();
  }

  const toolbar = document.createElement('div');
  toolbar.className = 'ux-notifications__toolbar';
  toolbar.append(filters, markAll);
  panel.append(header, toolbar, list);
  popover.append(trigger, panel);
  profile.append(popover);
  publishNotification = (item) => {
    state.notifications.unshift(item);
    render();
  };

  filters.addEventListener('ds-change', (event) => {
    state.filter = event.detail?.value || filters.value || 'all';
    renderList();
  });

  list.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-notification-toggle]');
    if (!toggle) return;
    const notification = state.notifications.find(
      (item) => (item.id || item.caseId) === toggle.dataset.notificationToggle,
    );
    if (!notification) return;
    const index = [...list.children].indexOf(toggle.closest('li'));
    notification.unread = !notification.unread;
    render();
    const next = list.children[index] || list.lastElementChild;
    next?.querySelector('button, ds-button')?.focus();
  });

  markAll.addEventListener('click', () => {
    state.notifications.forEach((notification) => { notification.unread = false; });
    render();
  });

  trigger.addEventListener('click', () => popover.toggle());
  popover.addEventListener('ds-open', () => trigger.setAttribute('aria-expanded', 'true'));
  popover.addEventListener('ds-close', () => trigger.setAttribute('aria-expanded', 'false'));

  render();
}
