export function registerStep3Kanban(ctx) {
  const KB_STATUSES = ['negotiating', 'agreed', 'excluded'];

  const KB_STATUS_LABELS = {
    negotiating: 'Pending',
    agreed: 'Applied',
    excluded: 'Excluded',
  };

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.dataset.reducedMotion === 'true';

  const moveNodeAtomically = (targetCol, cardEl, refNode) => {
    if ('moveBefore' in Element.prototype) {
      try {
        targetCol.moveBefore(cardEl, refNode || null);
        return;
      } catch (_) {}
    }
    if (refNode) refNode.before(cardEl);
    else targetCol.append(cardEl);
  };

  let activeVt = null;

  const runWithViewTransition = (fn) => {
    if (typeof document.startViewTransition === 'function' && !prefersReducedMotion()) {
      try {
        activeVt?.skipTransition?.();
        const vt = document.startViewTransition(() => fn());
        activeVt = vt;
        vt?.ready?.catch(() => {});
        vt?.finished?.catch(() => {}).finally(() => {
          if (activeVt === vt) activeVt = null;
        });
        return;
      } catch (_) {
        activeVt = null;
      }
    }
    fn();
  };

  const wireKanbanBoard = (boardEl, { disabled = false, canMove, onMove, getLabel, statusLabels = KB_STATUS_LABELS } = {}) => {
    if (!boardEl || disabled) return;

    const liveEl = boardEl.querySelector('[data-ux-kb-live]');
    const cardTokens = new WeakMap();
    const bumpCardToken = (el) => {
      const next = (cardTokens.get(el) || 0) + 1;
      cardTokens.set(el, next);
      return next;
    };

    let liveTimer = null;
    const announce = (msg) => {
      if (!liveEl || !msg) return;
      clearTimeout(liveTimer);
      liveEl.textContent = '';
      liveTimer = setTimeout(() => {
        if (boardEl.isConnected) liveEl.textContent = msg;
      }, 350);
    };

    const findScrollContainer = () => {
      let cur = boardEl.parentElement;
      while (cur) {
        const oy = getComputedStyle(cur).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) return cur;
        cur = cur.parentElement;
      }
      return boardEl.closest('.ds-detail-workspace--primary, .ux-view-scroll');
    };

    const animateFlip = (snapshots, movedCard, fromRect, keepLiftedScale = false) => {
      if (prefersReducedMotion()) return;
      boardEl.querySelectorAll('.ux-mcard').forEach((el) => {
        el.getAnimations().forEach((a) => a.finish());
      });

      snapshots.forEach((prevRect, el) => {
        if (el === movedCard || !el.isConnected) return;
        const curRect = el.getBoundingClientRect();
        const dx = prevRect.left - curRect.left;
        const dy = prevRect.top - curRect.top;
        if (Math.hypot(dx, dy) < 0.5) return;
        el.animate(
          [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
          { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      });

      if (movedCard && fromRect && movedCard.isConnected) {
        const toRect = movedCard.getBoundingClientRect();
        const dx = fromRect.left - toRect.left;
        const dy = fromRect.top - toRect.top;
        if (Math.hypot(dx, dy) < 0.5 && keepLiftedScale) return;
        const token = bumpCardToken(movedCard);
        movedCard.dataset.settling = 'true';
        const keyframes = keepLiftedScale
          ? [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }]
          : [{ translate: `${dx}px ${dy}px`, scale: '1.02', rotate: '1.5deg' }, { translate: '0px 0px', scale: '1', rotate: '0deg' }];
        const anim = movedCard.animate(keyframes, {
          duration: 200,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        });
        anim.finished
          .catch(() => {})
          .finally(() => {
            if (cardTokens.get(movedCard) === token) {
              delete movedCard.dataset.settling;
            }
          });
      }
    };

    const getNextMcard = (node) => {
      let cur = node?.nextElementSibling || null;
      while (cur) {
        if (cur.classList?.contains('ux-mcard')) return cur;
        cur = cur.nextElementSibling;
      }
      return null;
    };

    const insertIntoCol = (col, node, refMcard) => {
      if (!col || !node) return;
      if (refMcard && refMcard.parentElement === col) {
        col.insertBefore(node, refMcard);
        return;
      }
      const emptyEl = col.querySelector(':scope > .ux-kb-empty');
      col.insertBefore(node, emptyEl || null);
    };

    const createPlaceholder = (heightPx, status) => {
      const ph = document.createElement('div');
      ph.className = 'ux-kb-placeholder';
      ph.setAttribute('aria-hidden', 'true');
      ph.dataset.status = status || 'negotiating';
      ph.style.setProperty('--ph-h', `${Math.max(64, Math.round(heightPx))}px`);
      ph.innerHTML = `
        <div class="ux-kb-placeholder__inner">
          <div class="ux-kb-placeholder__row">
            <span class="ux-kb-placeholder__dot"></span>
            <span class="ux-kb-placeholder__bar ux-kb-placeholder__bar--xs"></span>
            <span class="ux-kb-placeholder__bar ux-kb-placeholder__bar--xxs"></span>
          </div>
          <span class="ux-kb-placeholder__bar ux-kb-placeholder__bar--lg"></span>
          <span class="ux-kb-placeholder__bar ux-kb-placeholder__bar--sm"></span>
        </div>
      `;
      return ph;
    };

    const clearDropCols = () => {
      boardEl.querySelectorAll('.ux-kb-col[data-drop-target="true"]').forEach((col) => {
        delete col.dataset.dropTarget;
      });
    };

    const resolveDropTarget = (laneEl, nature, clientX, clientY) => {
      const scopeEl = laneEl || boardEl;
      const laneCols = Array.from(scopeEl.querySelectorAll('.ux-kb-col'));
      if (!laneCols.length) return null;

      let targetCol = document.elementFromPoint(clientX, clientY)?.closest('.ux-kb-col');
      if (targetCol && !scopeEl.contains(targetCol)) targetCol = null;
      if (!targetCol) {
        const laneRect = scopeEl.getBoundingClientRect();
        if (laneRect && clientY >= laneRect.top - 56 && clientY <= laneRect.bottom + 56) {
          let bestDist = Infinity;
          laneCols.forEach((col) => {
            const r = col.getBoundingClientRect();
            if (clientX >= r.left - 12 && clientX <= r.right + 12) {
              const dist = Math.abs(clientX - (r.left + r.right) / 2);
              if (dist < bestDist) {
                bestDist = dist;
                targetCol = col;
              }
            }
          });
        }
      }

      if (!targetCol) return null;

      const siblings = Array.from(targetCol.querySelectorAll('.ux-mcard'));
      let refNode = null;
      for (const sib of siblings) {
        const r = sib.getBoundingClientRect();
        if (clientY < r.top + r.height / 2) {
          refNode = sib;
          break;
        }
      }

      return { col: targetCol, refNode };
    };

    const movePlaceholder = (state, target) => {
      if (!state || !target || !state.placeholderEl) return;
      const ph = state.placeholderEl;
      const curCol = ph.closest('.ux-kb-col');
      const curNext = getNextMcard(ph);
      if (curCol === target.col && curNext === target.refNode) return;

      const snapshots = new Map();
      state.laneEl.querySelectorAll('.ux-mcard').forEach((el) => {
        snapshots.set(el, el.getBoundingClientRect());
      });

      boardEl.querySelectorAll('.ux-kb-col[data-drop-target="true"]').forEach((col) => {
        if (col !== target.col) delete col.dataset.dropTarget;
      });
      target.col.dataset.dropTarget = 'true';
      ph.dataset.status = target.col.dataset.status || 'negotiating';

      insertIntoCol(target.col, ph, target.refNode);

      if (curCol !== target.col && !prefersReducedMotion()) {
        ph.getAnimations().forEach((a) => a.cancel());
        ph.animate(
          [
            { opacity: 0, transform: 'scale(0.96)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }

      animateFlip(snapshots, null, null, false);
    };

    // Keyboard Grab-Move-Drop State
    let kbdState = null;
    let isProgrammaticMove = false;

    const resetKbdUi = (state) => {
      if (!state) return;
      delete state.cardEl.dataset.kbdGrabbed;
      delete boardEl.dataset.dragSide;
    };

    const commitKbdGrab = () => {
      if (!kbdState) return;
      const curCol = kbdState.cardEl.closest('.ux-kb-col');
      const statusLabel = statusLabels[curCol?.dataset.status || 'negotiating'];
      const title = getLabel?.(kbdState.cardEl) || 'Adjustment';
      resetKbdUi(kbdState);
      announce(`Dropped ${title} in ${statusLabel}.`);
      kbdState = null;
    };

    // Pointer Drag State
    let pending = null;
    let activeDrag = null;

    const endPending = () => {
      if (!pending) return;
      document.removeEventListener('pointermove', onPendingMove);
      document.removeEventListener('pointerup', onPendingUp);
      document.removeEventListener('pointercancel', onPendingUp);
      window.removeEventListener('blur', endPending);
      pending = null;
    };

    const finishDrag = (commit, cancelReason = '') => {
      const state = activeDrag;
      if (!state || state.settled) return;
      state.settled = true;
      activeDrag = null;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      if (state.moveRafId) {
        cancelAnimationFrame(state.moveRafId);
        state.moveRafId = 0;
      }

      document.removeEventListener('pointermove', onActiveMove);
      document.removeEventListener('pointerup', onActiveUp);
      document.removeEventListener('pointercancel', onActiveCancel);
      document.removeEventListener('keydown', onActiveKeyDown, true);
      window.removeEventListener('blur', cancelDrag);
      state.captureEl.removeEventListener('lostpointercapture', onLostCapture);

      try {
        if (state.captureEl.hasPointerCapture?.(state.pointerId)) {
          state.captureEl.releasePointerCapture(state.pointerId);
        }
      } catch (_) {}

      const { cardEl, placeholderEl, originCol, originNextSibling, laneEl, scrollEl, startScrollTop } = state;
      const releasedRect = cardEl.getBoundingClientRect();
      const phCol = placeholderEl?.closest('.ux-kb-col') || null;
      const targetCol = commit && phCol ? phCol : originCol;

      const laneCards = laneEl ? Array.from(laneEl.querySelectorAll('.ux-mcard')) : [];
      const snapshots = new Map();
      laneCards.forEach((el) => {
        if (el !== cardEl) snapshots.set(el, el.getBoundingClientRect());
      });

      document.documentElement.classList.remove('ux-kb-dragging');
      delete boardEl.dataset.dragging;
      delete boardEl.dataset.dragSide;
      clearDropCols();
      delete cardEl.dataset.dragging;
      cardEl.style.position = '';
      cardEl.style.left = '';
      cardEl.style.top = '';
      cardEl.style.width = '';
      cardEl.style.margin = '';
      cardEl.style.zIndex = '';
      cardEl.style.translate = '';
      cardEl.style.touchAction = '';
      if (laneEl) delete laneEl.dataset.activeLane;

      if (commit && phCol && placeholderEl?.isConnected) {
        const statusChanged = targetCol !== originCol;
        if (statusChanged && canMove?.({
          factorId: cardEl.dataset.uxFactor,
          targetStatus: targetCol.dataset.status,
          fromStatus: originCol.dataset.status,
          targetCol,
          cardEl,
        }) === false) {
          placeholderEl.remove();
          insertIntoCol(originCol, cardEl, originNextSibling);
          if (scrollEl && scrollEl.scrollTop !== startScrollTop) {
            cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
          animateFlip(snapshots, cardEl, releasedRect, false);
          return;
        }
        targetCol.insertBefore(cardEl, placeholderEl);
        placeholderEl.remove();
        const moved = statusChanged || getNextMcard(cardEl) !== originNextSibling;
        if (moved) {
          onMove?.({
            factorId: cardEl.dataset.uxFactor,
            targetStatus: targetCol.dataset.status,
            targetCol,
            cardEl,
            statusChanged,
          });
          cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const colCards = Array.from(targetCol.querySelectorAll('.ux-mcard'));
          const pos = colCards.indexOf(cardEl) + 1;
          const label = getLabel?.(cardEl) || 'Adjustment';
          announce(`Moved ${label} to ${statusLabels[targetCol.dataset.status]}, position ${pos} of ${colCards.length}.`);
        }
        animateFlip(snapshots, cardEl, releasedRect, false);
      } else {
        placeholderEl?.remove();
        insertIntoCol(originCol, cardEl, originNextSibling);
        if (scrollEl && scrollEl.scrollTop !== startScrollTop) {
          cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        animateFlip(snapshots, cardEl, releasedRect, false);
        if (cancelReason === 'escape') {
          announce(`Cancelled moving ${getLabel?.(cardEl) || 'Adjustment'}.`);
        }
      }
    };

    function onActiveMove(ev) {
      const state = activeDrag;
      if (!state || ev.pointerId !== state.pointerId) return;
      if (!boardEl.isConnected) {
        finishDrag(false);
        return;
      }
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
      state.cardEl.style.translate = `${ev.clientX - state.startX}px ${ev.clientY - state.startY}px`;
      if (!state.moveRafId) {
        state.moveRafId = requestAnimationFrame(() => {
          state.moveRafId = 0;
          if (!activeDrag || activeDrag !== state || state.settled || !boardEl.isConnected) return;
          const target = resolveDropTarget(state.laneEl, state.nature, state.lastX, state.lastY);
          if (target) movePlaceholder(state, target);
        });
      }
    }

    function onActiveUp(ev) {
      if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
      if (activeDrag.moveRafId) {
        cancelAnimationFrame(activeDrag.moveRafId);
        activeDrag.moveRafId = 0;
      }
      activeDrag.lastX = ev.clientX;
      activeDrag.lastY = ev.clientY;
      const target = resolveDropTarget(activeDrag.laneEl, activeDrag.nature, ev.clientX, ev.clientY);
      if (target) movePlaceholder(activeDrag, target);
      finishDrag(true);
    }

    function cancelDrag() {
      finishDrag(false);
    }

    function onActiveCancel(ev) {
      if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
      finishDrag(false);
    }

    function onActiveKeyDown(ev) {
      if (!activeDrag || ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      finishDrag(false, 'escape');
    }

    function onLostCapture(ev) {
      if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
      finishDrag(false);
    }

    const startActiveDrag = (cfg, ev) => {
      if (kbdState) commitKbdGrab();
      const { cardEl, pointerId, startX, startY } = cfg;
      const originCol = cardEl.closest('.ux-kb-col');
      const laneEl = cardEl.closest('.ux-kb-lane');
      if (!originCol || !laneEl) return;

      const nextSib = getNextMcard(cardEl);
      const scrollEl = findScrollContainer();
      const cardRect = cardEl.getBoundingClientRect();
      const nature = cardEl.dataset.nature;

      bumpCardToken(cardEl);
      cardEl.getAnimations().forEach((a) => a.finish());
      delete cardEl.dataset.settling;

      const placeholderEl = createPlaceholder(cardRect.height, originCol.dataset.status || 'negotiating');
      originCol.insertBefore(placeholderEl, cardEl);

      cardEl.dataset.dragging = 'true';
      cardEl.style.position = 'fixed';
      cardEl.style.left = `${cardRect.left}px`;
      cardEl.style.top = `${cardRect.top}px`;
      cardEl.style.width = `${cardRect.width}px`;
      cardEl.style.margin = '0';
      cardEl.style.zIndex = '60';
      cardEl.style.touchAction = 'none';
      cardEl.style.translate = `${ev.clientX - startX}px ${ev.clientY - startY}px`;
      document.body.appendChild(cardEl);

      const captureEl = boardEl;
      activeDrag = {
        pointerId,
        cardEl,
        placeholderEl,
        captureEl,
        originCol,
        originNextSibling: nextSib,
        laneEl,
        nature,
        scrollEl,
        startScrollTop: scrollEl ? scrollEl.scrollTop : 0,
        startX,
        startY,
        lastX: ev.clientX,
        lastY: ev.clientY,
        cardHeight: Math.max(64, cardRect.height),
        lastFrameTs: performance.now(),
        rafId: 0,
        moveRafId: 0,
        settled: false,
      };

      try {
        captureEl.setPointerCapture?.(pointerId);
      } catch (_) {}

      document.documentElement.classList.add('ux-kb-dragging');
      boardEl.dataset.dragging = 'true';
      boardEl.dataset.dragSide = cardEl.dataset.side || 'counterparty';
      laneEl.dataset.activeLane = 'true';
      originCol.dataset.dropTarget = 'true';

      const initialTarget = resolveDropTarget(laneEl, nature, ev.clientX, ev.clientY);
      movePlaceholder(activeDrag, initialTarget);

      document.addEventListener('pointermove', onActiveMove);
      document.addEventListener('pointerup', onActiveUp);
      document.addEventListener('pointercancel', onActiveCancel);
      document.addEventListener('keydown', onActiveKeyDown, true);
      window.addEventListener('blur', cancelDrag);
      captureEl.addEventListener('lostpointercapture', onLostCapture);

      const tickScroll = (now) => {
        const st = activeDrag;
        if (!st || st.settled) return;
        if (!boardEl.isConnected) return cancelDrag();
        const dt = Math.min(48, Math.max(0, now - st.lastFrameTs)) / 1000;
        st.lastFrameTs = now;
        if (st.scrollEl && dt > 0) {
          const sRect = st.scrollEl.getBoundingClientRect();
          const zone = Math.min(st.cardHeight, sRect.height / 3);
          let velocity = 0;
          if (st.lastY < sRect.top + zone) {
            const ratio = Math.min(1.5, Math.max(0, (sRect.top + zone - st.lastY) / Math.max(1, zone)));
            velocity = -520 * ratio;
          } else if (st.lastY > sRect.bottom - zone) {
            const ratio = Math.min(1.5, Math.max(0, (st.lastY - (sRect.bottom - zone)) / Math.max(1, zone)));
            velocity = 520 * ratio;
          }
          if (velocity !== 0) {
            const prevTop = st.scrollEl.scrollTop;
            st.scrollEl.scrollTop += velocity * dt;
            if (st.scrollEl.scrollTop !== prevTop) {
              const target = resolveDropTarget(st.laneEl, st.nature, st.lastX, st.lastY);
              movePlaceholder(st, target);
            }
          }
        }
        st.rafId = requestAnimationFrame(tickScroll);
      };
      activeDrag.rafId = requestAnimationFrame(tickScroll);
    };

    function onPendingMove(ev) {
      if (!pending || ev.pointerId !== pending.pointerId) return;
      if (Math.hypot(ev.clientX - pending.startX, ev.clientY - pending.startY) >= pending.threshold) {
        const cfg = pending;
        endPending();
        startActiveDrag(cfg, ev);
      }
    }

    function onPendingUp(ev) {
      if (!pending || ev.pointerId !== pending.pointerId) return;
      endPending();
    }

    boardEl.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || activeDrag || pending) return;
      if (ev.target.closest('button, ds-button, input, textarea, select, ds-input, ds-textarea, ds-select, ds-checkbox, ds-radio, a, summary, [contenteditable]')) return;
      const cardEl = ev.target.closest('.ux-mcard');
      if (!cardEl || cardEl.hasAttribute('data-peer-focus') || !boardEl.contains(cardEl)) return;

      pending = {
        cardEl,
        handleEl: null,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        threshold: 5,
      };
      document.addEventListener('pointermove', onPendingMove);
      document.addEventListener('pointerup', onPendingUp);
      document.addEventListener('pointercancel', onPendingUp);
      window.addEventListener('blur', endPending);
    });

    boardEl.addEventListener('focusin', (ev) => {
      const cardEl = ev.target.closest('.ux-mcard');
      if (!cardEl || activeDrag || isProgrammaticMove) return;
      if (ev.target.matches(':focus-visible') && !cardEl.getAnimations().length) {
        cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });

    boardEl.addEventListener('focusout', (ev) => {
      if (!isProgrammaticMove && kbdState && ev.target === kbdState.handle) {
        commitKbdGrab();
      }
    });

    boardEl.addEventListener('keydown', (ev) => {
      const cardEl = ev.target.classList?.contains('ux-mcard') ? ev.target : null;
      if (!cardEl || cardEl.hasAttribute('data-peer-focus') || !boardEl.contains(cardEl) || activeDrag) return;
      const handle = cardEl;
      const title = getLabel?.(cardEl) || 'Adjustment';

      if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        if (kbdState && kbdState.cardEl === cardEl) {
          commitKbdGrab();
          return;
        }
        if (kbdState) commitKbdGrab();
        const originCol = cardEl.closest('.ux-kb-col');
        if (!originCol) return;
        const originNextSibling = cardEl.nextElementSibling?.classList.contains('ux-mcard') ? cardEl.nextElementSibling : null;
        kbdState = {
          cardEl,
          handle,
          originCol,
          originNextSibling,
          initialStatus: originCol.dataset.status,
        };
        cardEl.dataset.kbdGrabbed = 'true';
        boardEl.dataset.dragSide = cardEl.dataset.side || 'counterparty';
        announce(`Grabbed ${title} in ${statusLabels[originCol.dataset.status]}. Use Left and Right arrows to change column, Up and Down to reorder, Space to drop, Escape to cancel.`);
        return;
      }

      if (!kbdState || kbdState.cardEl !== cardEl) return;

      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        const st = kbdState;
        const curCol = cardEl.closest('.ux-kb-col');
        const laneEl = cardEl.closest('.ux-kb-lane');
        const snapshots = new Map();
        laneEl?.querySelectorAll('.ux-mcard').forEach((el) => snapshots.set(el, el.getBoundingClientRect()));
        const fromRect = snapshots.get(cardEl);
        const refNode = st.originNextSibling && st.originNextSibling.parentElement === st.originCol ? st.originNextSibling : null;

        isProgrammaticMove = true;
        moveNodeAtomically(st.originCol, cardEl, refNode);
        onMove?.({
          factorId: cardEl.dataset.uxFactor,
          targetStatus: st.initialStatus,
          targetCol: st.originCol,
          cardEl,
          statusChanged: curCol !== st.originCol,
        });
        cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        handle.focus({ preventScroll: true });
        isProgrammaticMove = false;

        resetKbdUi(st);
        kbdState = null;
        animateFlip(snapshots, cardEl, fromRect, false);
        announce(`Cancelled moving ${title}.`);
        return;
      }

      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
      ev.preventDefault();

      const curCol = cardEl.closest('.ux-kb-col');
      const laneEl = cardEl.closest('.ux-kb-lane');
      if (!curCol || !laneEl) return;
      const nature = cardEl.dataset.nature;
      const curStatus = curCol.dataset.status;

      let targetCol = curCol;
      let refNode = null;

      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const idx = KB_STATUSES.indexOf(curStatus);
        const nextIdx = ev.key === 'ArrowLeft' ? idx - 1 : idx + 1;
        if (nextIdx < 0 || nextIdx >= KB_STATUSES.length) return;
        targetCol = boardEl.querySelector(`.ux-kb-col[data-nature="${nature}"][data-status="${KB_STATUSES[nextIdx]}"]`);
        if (!targetCol) return;
        refNode = null;
      } else {
        const cards = Array.from(curCol.querySelectorAll('.ux-mcard'));
        const idx = cards.indexOf(cardEl);
        if (ev.key === 'ArrowUp') {
          if (idx <= 0) return;
          refNode = cards[idx - 1];
        } else {
          if (idx === -1 || idx >= cards.length - 1) return;
          refNode = cards[idx + 2] || null;
        }
      }

      const statusChanged = targetCol !== curCol;
      if (statusChanged && canMove?.({
        factorId: cardEl.dataset.uxFactor,
        targetStatus: targetCol.dataset.status,
        fromStatus: curCol.dataset.status,
        targetCol,
        cardEl,
      }) === false) {
        return;
      }

      const snapshots = new Map();
      laneEl.querySelectorAll('.ux-mcard').forEach((el) => snapshots.set(el, el.getBoundingClientRect()));
      const fromRect = snapshots.get(cardEl);

      isProgrammaticMove = true;
      moveNodeAtomically(targetCol, cardEl, refNode);
      onMove?.({
        factorId: cardEl.dataset.uxFactor,
        targetStatus: targetCol.dataset.status,
        targetCol,
        cardEl,
        statusChanged: targetCol !== curCol,
      });
      cardEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      handle.focus({ preventScroll: true });
      isProgrammaticMove = false;

      animateFlip(snapshots, cardEl, fromRect, true);
      const colCards = Array.from(targetCol.querySelectorAll('.ux-mcard'));
      const pos = colCards.indexOf(cardEl) + 1;
      announce(`Moved ${title} to ${statusLabels[targetCol.dataset.status]}, position ${pos} of ${colCards.length}.`);
    });
  };

  ctx.fn.KB_STATUSES = KB_STATUSES;
  ctx.fn.KB_STATUS_LABELS = KB_STATUS_LABELS;
  ctx.fn.runWithViewTransition = runWithViewTransition;
  ctx.fn.wireKanbanBoard = wireKanbanBoard;
}
