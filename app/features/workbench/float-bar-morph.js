export function registerFloatBarMorph(ctx) {
  const SWAP_EASE_ENTER = 'cubic-bezier(0.16, 1, 0.3, 1)';

  const SWAP_EASE_STANDARD = 'cubic-bezier(0.22, 1, 0.36, 1)';

  const SWAP_SPRING_MORPH = 'linear(0, 0.0894, 0.2623, 0.4396, 0.5912, 0.71, 0.7985, 0.8622, 0.9069, 0.9377, 0.9587, 0.9728, 0.9822, 0.9884, 0.9925, 0.9951, 1)';

  const SWAP_SPRING_SNAPPY = 'linear(0, 0.0934, 0.272, 0.4527, 0.6053, 0.7233, 0.8101, 0.8717, 0.9144, 0.9435, 0.963, 0.9759, 0.9844, 0.99, 0.9936, 0.9959, 1)';

  const SWAP_DUR_FAST = 150;

  const SWAP_DUR_STANDARD = 200;

  const SWAP_DUR_SNAPPY = 260;

  const SWAP_DUR_MORPH = 380;

  const SWAP_CHAR_STAGGER = 16;

  const SWAP_CHAR_STAGGER_MAX = 120;

  function cancelAnim(anim) {
    if (!anim) return null;
    try { anim.cancel(); } catch {}
    return null;
  }

  function createMorphSlot(hostEl) {
    hostEl.innerHTML = `<span class="ux-float-bar__glyphs"></span><span class="ux-float-bar__glyph-exits" aria-hidden="true"></span>`;
    return {
      hostEl,
      rowEl: hostEl.querySelector('.ux-float-bar__glyphs'),
      exitsEl: hostEl.querySelector('.ux-float-bar__glyph-exits'),
      text: '',
      spans: [],
      settleTimer: 0,
    };
  }

  function updateMorphText(slot, nextText, animate) {
    if (!slot) return;
    if (slot.text === nextText) {
      slot.hostEl.dataset.hasContent = String(nextText.length > 0);
      return;
    }

    if (slot.settleTimer) {
      clearTimeout(slot.settleTimer);
      slot.settleTimer = 0;
    }

    const prevChars = Array.from(slot.text);
    const nextChars = Array.from(nextText);
    const { hostEl, rowEl, exitsEl } = slot;

    if (!animate) {
      exitsEl.replaceChildren();
      rowEl.textContent = nextText;
      slot.text = nextText;
      slot.spans = [];
      delete hostEl.dataset.morphing;
      hostEl.dataset.hasContent = String(nextText.length > 0);
      return;
    }

    let start = 0;
    let end = 0;
    while (start < prevChars.length && start < nextChars.length && prevChars[start] === nextChars[start]) start += 1;
    while (
      end < prevChars.length - start
      && end < nextChars.length - start
      && prevChars[prevChars.length - 1 - end] === nextChars[nextChars.length - 1 - end]
    ) {
      end += 1;
    }
    if (start < 2) start = 0;
    if (end < 2) end = 0;

    if (slot.spans.length === 0 && prevChars.length > 0) {
      slot.spans = prevChars.map((ch) => {
        const s = document.createElement('span');
        s.className = 'ux-float-bar__glyph';
        s.textContent = ch;
        return s;
      });
      rowEl.replaceChildren(...slot.spans);
    }
    hostEl.dataset.morphing = 'true';

    exitsEl.replaceChildren();
    const hostRect = hostEl.getBoundingClientRect();
    const keptPrefix = slot.spans.slice(0, start);
    const removedSpans = slot.spans.slice(start, slot.spans.length - end);
    const keptSuffix = end > 0 ? slot.spans.slice(slot.spans.length - end) : [];

    const prevLefts = new Map();
    for (const s of keptPrefix) prevLefts.set(s, s.getBoundingClientRect().left - hostRect.left);
    for (const s of keptSuffix) prevLefts.set(s, s.getBoundingClientRect().left - hostRect.left);

    const exitMeta = removedSpans.map((s) => {
      const r = s.getBoundingClientRect();
      return {
        span: s,
        x: r.left - hostRect.left,
        y: r.top - hostRect.top,
      };
    });

    for (const item of exitMeta) {
      const ex = item.span;
      ex._enterAnim = cancelAnim(ex._enterAnim);
      ex._moveAnim = cancelAnim(ex._moveAnim);
      ex.className = 'ux-float-bar__glyph--exit';
      ex.style.left = `${item.x}px`;
      ex.style.top = `${item.y}px`;
      exitsEl.appendChild(ex);
      if (typeof ex.animate === 'function') {
        const anim = ex.animate(
          [
            { opacity: 1, transform: 'translateY(0px)' },
            { opacity: 0, transform: 'translateY(-3px)' },
          ],
          { duration: SWAP_DUR_FAST, easing: SWAP_EASE_STANDARD, fill: 'forwards' },
        );
        anim.onfinish = () => ex.remove();
      } else {
        ex.remove();
      }
    }

    const middleChars = nextChars.slice(start, nextChars.length - end);
    const insertedSpans = middleChars.map((ch) => {
      const s = document.createElement('span');
      s.className = 'ux-float-bar__glyph';
      s.textContent = ch;
      return s;
    });

    const assembled = [...keptPrefix, ...insertedSpans, ...keptSuffix];
    rowEl.replaceChildren(...assembled);
    slot.text = nextText;
    slot.spans = assembled;
    hostEl.dataset.hasContent = String(nextText.length > 0);

    const leadMs = prevChars.length === 0 ? 100 : 0;
    insertedSpans.forEach((s, order) => {
      if (typeof s.animate !== 'function') return;
      s._enterAnim = cancelAnim(s._enterAnim);
      const delay = leadMs + Math.min(order * SWAP_CHAR_STAGGER, SWAP_CHAR_STAGGER_MAX);
      const anim = s.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'translateY(0px)' },
        ],
        { duration: SWAP_DUR_STANDARD, delay, easing: SWAP_EASE_ENTER, fill: 'both' },
      );
      s._enterAnim = anim;
      anim.onfinish = () => {
        if (s._enterAnim === anim) s._enterAnim = null;
      };
    });

    const keptAll = [...keptPrefix, ...keptSuffix];
    for (const s of keptAll) {
      s._moveAnim = cancelAnim(s._moveAnim);
    }
    const nextHostLeft = hostEl.getBoundingClientRect().left;
    for (const s of keptAll) {
      const prevLeft = prevLefts.get(s);
      const nextLeft = s.getBoundingClientRect().left - nextHostLeft;
      const dx = prevLeft - nextLeft;
      if (Math.abs(dx) > 0.5 && typeof s.animate === 'function') {
        const anim = s.animate(
          [
            { transform: `translateX(${dx}px)` },
            { transform: 'translateX(0px)' },
          ],
          { duration: SWAP_DUR_MORPH, easing: SWAP_SPRING_MORPH, composite: 'add' },
        );
        s._moveAnim = anim;
        anim.onfinish = () => {
          if (s._moveAnim === anim) s._moveAnim = null;
        };
      }
    }

    const settleDelay = Math.max(SWAP_DUR_MORPH, leadMs + SWAP_CHAR_STAGGER_MAX + SWAP_DUR_STANDARD, SWAP_DUR_FAST) + 40;
    slot.settleTimer = setTimeout(() => {
      slot.settleTimer = 0;
      if (slot.text !== nextText) return;
      exitsEl.replaceChildren();
      rowEl.textContent = nextText;
      slot.spans = [];
      delete hostEl.dataset.morphing;
    }, settleDelay);
  }

  function updateIconSlotDom(slotEl, nextKey, nextHtml, { animate, inPlaceCheck } = {}) {
    if (!slotEl) return;
    if ((slotEl.dataset.slotKey || '') === nextKey) {
      inPlaceCheck?.(slotEl);
      return;
    }

    Array.from(slotEl.querySelectorAll('.ux-swap-layer--exit')).forEach((el) => el.remove());
    const activeLayer = slotEl.querySelector('.ux-swap-layer--active');

    if (animate && activeLayer) {
      activeLayer.classList.remove('ux-swap-layer--active');
      activeLayer.classList.add('ux-swap-layer--exit');
      if (typeof activeLayer.animate === 'function') {
        const anim = activeLayer.animate(
          [
            { opacity: 1, transform: 'translateY(-50%) scale(1)' },
            { opacity: 0, transform: 'translateY(-50%) scale(0.7)' },
          ],
          { duration: SWAP_DUR_FAST, easing: SWAP_EASE_STANDARD, fill: 'forwards' },
        );
        anim.onfinish = () => activeLayer.remove();
      } else {
        activeLayer.remove();
      }
    } else if (activeLayer) {
      activeLayer.remove();
    }

    slotEl.dataset.slotKey = nextKey;
    slotEl.dataset.hasContent = String(Boolean(nextKey));

    if (nextKey) {
      const layer = document.createElement('span');
      layer.className = 'ux-swap-layer ux-swap-layer--active';
      layer.innerHTML = nextHtml;
      slotEl.appendChild(layer);
      if (animate && typeof layer.animate === 'function') {
        layer.animate(
          [
            { transform: 'scale(0.7)' },
            { transform: 'scale(1)' },
          ],
          { duration: SWAP_DUR_SNAPPY, easing: SWAP_SPRING_SNAPPY },
        );
        layer.animate(
          [
            { opacity: 0 },
            { opacity: 1 },
          ],
          { duration: SWAP_DUR_STANDARD, easing: SWAP_EASE_ENTER },
        );
      }
    }
  }

  function updatePipsSlotDom(pipsEl, nextPips) {
    if (!pipsEl) return { changedStructure: false };
    const existingRow = pipsEl.querySelector('.ux-handoff-pips');
    const existingCount = existingRow ? existingRow.children.length : 0;
    const nextTotal = nextPips?.total || 0;

    if (nextTotal > 0 && existingCount === nextTotal) {
      Array.from(existingRow.children).forEach((pip, i) => {
        pip.dataset.on = String(i < nextPips.active);
      });
      pipsEl.dataset.hasContent = 'true';
      return { changedStructure: false };
    }

    if (nextTotal > 0) {
      pipsEl.innerHTML = `<span class="ux-handoff-pips">${Array.from({ length: nextTotal }, (_, i) => `<span class="ux-handoff-pip" data-on="${i < nextPips.active}"></span>`).join('')}</span>`;
      pipsEl.dataset.hasContent = 'true';
    } else {
      pipsEl.replaceChildren();
      pipsEl.dataset.hasContent = 'false';
    }
    return { changedStructure: true };
  }

  function animateSlotWidth(animKey, el, prevW, nextW, opts = {}) {
    ctx.fn.floatBarCtrl.anims[animKey] = cancelAnim(ctx.fn.floatBarCtrl.anims[animKey]);
    if (!el || typeof el.animate !== 'function') return;
    const { prevOpacity, nextOpacity } = opts;
    if (Math.abs(nextW - prevW) <= 0.5 && prevOpacity === undefined) return;
    const fromKf = { width: `${prevW}px` };
    const toKf = { width: `${nextW}px` };
    if (prevOpacity !== undefined && nextOpacity !== undefined) {
      fromKf.opacity = prevOpacity;
      toKf.opacity = nextOpacity;
    }
    const anim = el.animate([fromKf, toKf], {
      duration: SWAP_DUR_MORPH,
      easing: SWAP_SPRING_MORPH,
    });
    ctx.fn.floatBarCtrl.anims[animKey] = anim;
    anim.onfinish = () => {
      if (ctx.fn.floatBarCtrl.anims[animKey] === anim) ctx.fn.floatBarCtrl.anims[animKey] = null;
    };
  }

  ctx.fn.SWAP_SPRING_MORPH = SWAP_SPRING_MORPH;
  ctx.fn.SWAP_DUR_MORPH = SWAP_DUR_MORPH;
  ctx.fn.cancelAnim = cancelAnim;
  ctx.fn.createMorphSlot = createMorphSlot;
  ctx.fn.updateMorphText = updateMorphText;
  ctx.fn.updateIconSlotDom = updateIconSlotDom;
  ctx.fn.updatePipsSlotDom = updatePipsSlotDom;
  ctx.fn.animateSlotWidth = animateSlotWidth;
}
