const preferReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const guideWheelPause = 200;
let guideDrag;
let suppressGuideClick = false;
let guideWheel;

function selectGuideStage(dialog, stage, open = false, direction = 0) {
  const panel = dialog.querySelector(`[data-guide-panel="${stage}"]`);
  if (!panel || (!panel.hidden && !open)) return;

  for (const stagePanel of dialog.querySelectorAll('[data-guide-panel]')) {
    stagePanel.hidden = stagePanel !== panel;
  }
  if (open) dialog.showModal();
  dialog.scrollTop = 0;
  if (dialog.open) {
    const visibleTitle = [...panel.querySelectorAll('[data-guide-title]')].find((title) => title.getClientRects().length);
    visibleTitle?.focus({ preventScroll: true });
  }
  if (direction && !preferReducedMotion.matches) {
    panel.animate([{ opacity: 0.85, transform: `translateX(${direction * 14}px)` }, { opacity: 1, transform: 'none' }], {
      duration: 190,
      easing: 'ease-out',
    });
  }
}

function moveGuideStage(dialog, offset, animate = false) {
  const panel = dialog.querySelector('[data-guide-panel]:not([hidden])');
  if (panel) selectGuideStage(dialog, Number(panel.dataset.guidePanel) + offset, false, animate ? offset : 0);
}

function showWhyDetails(approach, expanded, index = 0) {
  const overview = approach.querySelector('#why-desktop-overview');
  const details = approach.querySelector('#why-desktop-expanded');
  const cards = [...overview.querySelectorAll('.scroll-content > button')];
  const track = details.querySelector('.scroll-content');
  const panel = track.querySelector('[data-layer="1:713"]');
  const close = panel.querySelector('[data-why-view]');
  if (!expanded) index = Number(details.dataset.selected || 0);
  overview.hidden = expanded;
  details.hidden = !expanded;
  if (!expanded) {
    cards[index].focus({preventScroll:true});
    return;
  }
  details.dataset.selected = index;
  const source = approach.querySelector('#why-' + (index + 1));
  const copy = [...source.querySelectorAll('.art-mobile .figma-copy > span')];
  const fields = [...panel.querySelectorAll('.figma-copy > span')];
  if (!panel.originalCopy) panel.originalCopy = fields.map(el => el.textContent);
  fields.forEach((el,i) => { el.textContent = index && copy[i] ? copy[i].textContent : panel.originalCopy[i]; });
  panel.querySelector('img').src = cards[index].querySelector('img').src;
  track.replaceChildren(...cards.map((card,i) => {
    if (i === index) return panel;
    const tile = card.cloneNode(true);
    tile.style.left = '0';
    return tile;
  }));
  track.parentElement.scrollLeft = panel.offsetLeft;
  close.focus({preventScroll:true});
}

document.addEventListener('pointerdown', (event) => {
  suppressGuideClick = false;
  const dialog = event.target.closest('#guide-popup[open]');
  if (!dialog || event.pointerType !== 'mouse' || event.button !== 0) return;
  if (!event.target.closest('[data-guide-panel]') || event.target.closest('.figma-copy, button, a')) return;

  // Keep the mouse gesture on the panel and prevent the browser from dragging its product images.
  event.preventDefault();
  dialog.setPointerCapture(event.pointerId);
  guideDrag = { dialog, id: event.pointerId, x: event.clientX, y: event.clientY };
  dialog.classList.add('is-guide-dragging');
});

function endGuideDrag(event) {
  if (guideDrag?.id !== event.pointerId) return;
  const { dialog, x, y } = guideDrag;
  guideDrag = undefined;
  dialog.classList.remove('is-guide-dragging');

  if (event.type !== 'pointerup' || !dialog.open) return;
  const deltaX = event.clientX - x;
  const deltaY = event.clientY - y;
  if (Math.abs(deltaX) >= 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
    suppressGuideClick = true;
    moveGuideStage(dialog, deltaX < 0 ? 1 : -1, true);
  }
}

document.addEventListener('pointerup', endGuideDrag);
document.addEventListener('pointercancel', endGuideDrag);
document.addEventListener('lostpointercapture', endGuideDrag);

document.addEventListener('click', (event) => {
  if (!suppressGuideClick || !event.detail) return;
  suppressGuideClick = false;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

document.addEventListener('wheel', (event) => {
  const dialog = event.target.closest('#guide-popup[open]');
  if (!dialog || event.ctrlKey || !event.cancelable) return;

  const mode = event.deltaMode;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const dy = event.deltaY * (mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? dialog.clientHeight : 1);
  if (guideWheel?.dialog !== dialog || event.timeStamp - guideWheel.lastEvent > guideWheelPause) {
    guideWheel = { dialog, distance: 0, consumed: false };
  }
  guideWheel.lastEvent = event.timeStamp;

  const canScroll = dy < 0 ? dialog.scrollTop > 1 : dialog.scrollTop + dialog.clientHeight < dialog.scrollHeight - 1;
  if (canScroll) {
    guideWheel.consumed = true;
    return;
  }

  event.preventDefault();
  if (guideWheel.consumed) return;
  guideWheel.distance += dy;
  if (Math.abs(guideWheel.distance) < 36) return;
  guideWheel.consumed = true;
  moveGuideStage(dialog, Math.sign(guideWheel.distance), true);
}, { passive: false });

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('button, a');
  const dialog = event.target.closest('dialog');
  if (!trigger) {
    if (event.target === dialog) {
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    }
    return;
  }

  if (trigger.hasAttribute('data-close')) {
    dialog?.close();
    return;
  }
  const whyDesktop = trigger.closest('#why-desktop-overview, #why-desktop-expanded');
  if (whyDesktop && /^why-[2-6]$/.test(trigger.dataset.open || '')) {
    showWhyDetails(trigger.closest('#approach'), true, Number(trigger.dataset.open.slice(4)) - 1);
    return;
  }
  if (trigger.dataset.whyView) {
    showWhyDetails(trigger.closest('#approach'), trigger.dataset.whyView === 'expanded');
    return;
  }
  if (trigger.dataset.guideOpen) {
    const popup = trigger.closest('#guide')?.querySelector('#guide-popup');
    if (popup) {
      guideWheel = undefined;
      selectGuideStage(popup, trigger.dataset.guideOpen, true);
    }
    return;
  }
  if (trigger.dataset.guideStep && dialog?.id === 'guide-popup') {
    selectGuideStage(dialog, trigger.dataset.guideStep);
    return;
  }
  if (trigger.dataset.open) {
    const destination = document.getElementById(trigger.dataset.open);
    if (destination && destination !== dialog) {
      if (destination.id === 'account-password') {
        const email = dialog?.querySelector('.art-mobile input[type=email]');
        if (email && !email.reportValidity()) return;
        if (email) destination.querySelector('input[type=hidden][name="customer[email]"]').value = email.value;
      }
      dialog?.close();
      destination.showModal();
    }
    return;
  }
  if (trigger.dataset.slide) {
    const [prefix, layer, direction] = trigger.dataset.slide.split(':');
    const rail = trigger.closest('.artwork').querySelector(`[data-layer="${prefix}:${layer}"]`);
    const card = rail?.querySelector('.scroll-content > .layer');
    if (card) rail.scrollBy({ left: Number(direction) * (card.offsetWidth + 16), behavior: preferReducedMotion.matches ? 'instant' : 'smooth' });
    return;
  }
  if (trigger.dataset.phase && dialog) {
    const [group, direction] = trigger.dataset.phase.split(':');
    const count = 6;
    const current = Number(dialog.id.split('-').at(-1));
    const next = (current - 1 + Number(direction) + count) % count + 1;
    dialog.close();
    document.getElementById(`${group}-${next}`)?.showModal();
    return;
  }
  if (trigger.hash) {
    dialog?.close();
    const destination = document.getElementById(trigger.hash.slice(1));
    if (destination instanceof HTMLDialogElement) {
      event.preventDefault();
      destination.showModal();
    }
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.target.closest('#why-desktop-expanded')) {
    showWhyDetails(event.target.closest('#approach'), false);
    return;
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const dialog = event.target.closest('#guide-popup[open]');
  if (!dialog) return;
  event.preventDefault();
  moveGuideStage(dialog, event.key === 'ArrowLeft' ? -1 : 1);
});

window.matchMedia('(min-width: 700px)').addEventListener('change', (event) => {
  if (!event.matches) return;
  const why = document.querySelector('#why-1[open]');
  if (why) {
    why.close();
    showWhyDetails(why.closest('#approach'), true);
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  const birthday = form.querySelector('[data-birthday]');
  const parts = Array.from(form.querySelectorAll('[data-date-part]'));
  if (birthday && parts.length === 3) {
    const [month, day, year] = parts.map((part) => part.value);
    birthday.value = month && day && year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : '';
  }
  if (form.hasAttribute('data-preview-form')) {
    event.preventDefault();
    form.querySelector('.signup-feedback').textContent = 'Preview. Registration is available on the Shopify store.';
  }
});

// Hero nav: dock the pill to the top of the viewport once it would scroll past it.
// Desktop docks the 1440u pill from the 1920 artboard, mobile docks the 402u header bar.
(() => {
  const setup = (nav, base, query, dockTop) => {
    if (!nav) return;
    const parent = nav.parentElement;
    const anchor = nav.nextSibling;
    // Docked, the element sits just before <main> so keyboard order stays header-first.
    const host = document.querySelector('main') || document.body.firstElementChild;
    const enabled = window.matchMedia(query);
    let floating = false;
    let threshold = Infinity;

    const measure = () => {
      if (floating) return;
      const rect = nav.getBoundingClientRect();
      threshold = rect.height ? rect.top + window.scrollY - dockTop : Infinity;
    };

    const dock = () => {
      if (!floating) return;
      floating = false;
      nav.classList.remove('is-nav-floating');
      nav.style.removeProperty('--unit');
      parent.insertBefore(nav, anchor);
      measure();
    };

    const lift = () => {
      if (floating) return;
      floating = true;
      nav.style.setProperty('--unit', `${document.documentElement.clientWidth / base}px`);
      document.body.insertBefore(nav, host);
      nav.classList.add('is-nav-floating');
    };

    const update = () => {
      if (!enabled.matches) return dock();
      if (floating) {
        if (window.scrollY <= threshold) dock();
      } else if (window.scrollY > threshold) {
        lift();
      }
    };

    // update() reads no layout while the state is unchanged, so it can run on every scroll event.
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', () => {
      dock();
      measure();
      update();
    });
    window.addEventListener('load', () => {
      measure();
      update();
    });
    enabled.addEventListener('change', () => {
      dock();
      measure();
      update();
    });

    measure();
    update();
  };

  setup(document.querySelector('#hero .hero-nav'), 1920, '(min-width:700px)', 14);
  setup(document.querySelector('#hero .hero-nav-m'), 402, '(max-width:699px)', 0);
})();

// Hero nav: the underline tracks the section currently in view, and disappears
// when the visible part of the page is not one of the nav anchors.
(() => {
  const nav = document.querySelector('#hero .hero-nav');
  const list = nav && nav.querySelector('[data-layer="1:165"]');
  if (!list) return;
  const items = [...list.children].filter((el) => el.tagName === 'A');
  if (!items.length) return;

  // One owner per anchor; extra links that share a hash (e.g. the CTA) never own it.
  const owners = [];
  const taken = new Set();
  for (const item of items) {
    const href = item.dataset.spy || item.getAttribute('href') || '';
    if (!href.startsWith('#') || href.length < 2 || taken.has(href)) continue;
    const section = document.querySelector(href);
    if (!section) continue;
    taken.add(href);
    owners.push({ item, section });
  }
  if (!owners.length) return;

  const marker = document.createElement('span');
  marker.className = 'nav-underline is-off';
  marker.setAttribute('aria-hidden', 'true');
  nav.appendChild(marker);

  let active = null;
  let hovered = null;
  let selected = null;

  const place = () => {
    const target = hovered || active;
    marker.classList.toggle('is-off', !target);
    if (!target) return;
    const base = nav.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (!base.width || !rect.width) return;
    marker.style.left = `${rect.left - base.left}px`;
    marker.style.width = `${rect.width}px`;
  };

  const setActive = (item) => {
    if (item === active) return;
    active = item;
    for (const el of items) {
      el.classList.toggle('is-nav-active', el === item);
      if (el === item) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    }
    place();
  };

  // Whichever anchor owns the largest slice of the viewport wins; if none is really
  // on screen the underline is dropped instead of staying on a stale item.
  const sync = () => {
    const height = window.innerHeight;
    let best = null;
    let bestArea = 0;
    for (const { item, section } of owners) {
      const rect = section.getBoundingClientRect();
      const area = Math.min(rect.bottom, height) - Math.max(rect.top, 0);
      if (area > bestArea) {
        best = item;
        bestArea = area;
      }
    }
    setActive(selected || (bestArea > height * 0.15 ? best : null));
    place();
  };

  for (const item of items) {
    item.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      hovered = item;
      place();
    });
    item.addEventListener('pointerleave', () => {
      if (hovered === item) hovered = null;
      place();
    });
    item.addEventListener('click', () => {
      selected = item;
      setActive(item);
    });
  }
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  window.addEventListener('load', sync);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);

  sync();
})();

// Good Advice keeps the exported card artwork intact and adds native button hit
// areas. Exactly one card is "active": on desktop it is the card under the
// pointer (the middle card when the pointer is away), on touch devices the
// middle card. A click pulls the active card out of the fan — straightened,
// grown to one shared size and lifted — while every other card, the middle one
// included, shrinks to one shared size. Clicking again puts it back.
(() => {
  // For each group: how far the middle card grows when pulled (scale, lift in
  // artboard units), the shared size the other cards shrink to relative to the
  // tallest of them (back), and whether a pulled card is kept on the artboard.
  // The phone cards live in a clipping scroll strip, so they keep their place.
  const groups = [
    { holder: '[data-layer="1:765"]', ids: [766, 770, 774, 772, 768], center: 2, scale: 1.1, lift: 36, back: .88, clamp: true },
    { holder: '[data-layer="1:1322"] .scroll-content', ids: [1323, 1329, 1335], center: 1, scale: 1, lift: 0, back: .88 },
  ];
  for (const group of groups) {
    const holder = document.querySelector(group.holder);
    if (!holder) continue;
    holder.classList.add('advice-group');
    const artboard = holder.closest('.artwork');
    const cards = [];
    let active;
    let pulled;

    group.ids.forEach((id, i) => {
      const card = holder.querySelector(':scope > [data-layer="1:' + id + '"]');
      if (!card?.querySelector('img')) return;
      card.classList.add('advice-photo');
      cards[i] = card;
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'advice-enlarge';
      card.append(hit);
      hit.addEventListener('click', () => {
        pulled = pulled === card ? null : card;
        if (pulled) active = card;
        render();
      });
    });

    // Figma lays the cards out with a rotation matrix about the top-left corner.
    // Scaling, straightening and moving them must be expressed against that, so
    // the centre and size of every card are derived from the matrix (artboard units).
    const measure = () => {
      const unit = artboard.clientWidth / Number(artboard.style.getPropertyValue('--art-width'));
      if (!unit) return; // the artboard is hidden at this viewport width
      const shapes = cards.map((card) => {
        if (!card) return null;
        const style = getComputedStyle(card);
        const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
        const localX = parseFloat(style.width) / unit / 2;
        const localY = parseFloat(style.height) / unit / 2;
        return {
          card,
          localX,
          localY,
          height: localY * 2,
          offsetX: card.offsetLeft / unit,
          offsetY: card.offsetTop / unit,
          centreX: matrix.a * localX + matrix.c * localY,
          centreY: matrix.b * localX + matrix.d * localY,
          tilt: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
        };
      });
      const middle = shapes[group.center];
      const sideHeight = Math.max(...shapes.filter((shape, i) => shape && i !== group.center).map((shape) => shape.height));
      if (!middle || !sideHeight) return;
      // Pull-out keeps the card on its artboard: 30 units of air on each side.
      const artWidth = Number(artboard.style.getPropertyValue('--art-width'));
      let min = -Infinity;
      let max = Infinity;
      if (group.clamp) {
        const base = holder.closest('.frame') || artboard;
        const origin = (holder.getBoundingClientRect().left - base.getBoundingClientRect().left) / unit;
        min = 30 - origin;
        max = artWidth - 30 - origin;
      }
      for (const shape of shapes) {
        if (!shape) continue;
        const { card } = shape;
        const scale = middle.height * group.scale / shape.height;
        const half = shape.localX * scale;
        // Centres are relative to the card's own corner; the clamp works on the artboard.
        const targetX = Math.min(Math.max(shape.offsetX + shape.centreX, min + half), max - half) - shape.offsetX;
        const targetY = middle.offsetY + middle.centreY - group.lift - shape.offsetY;
        card.style.setProperty('--ax', `calc(var(--unit) * ${shape.centreX.toFixed(2)})`);
        card.style.setProperty('--ay', `calc(var(--unit) * ${shape.centreY.toFixed(2)})`);
        card.style.setProperty('--px', `calc(var(--unit) * ${(targetX - scale * shape.localX).toFixed(2)})`);
        card.style.setProperty('--py', `calc(var(--unit) * ${(targetY - scale * shape.localY).toFixed(2)})`);
        card.style.setProperty('--ps', scale.toFixed(4));
        card.style.setProperty('--sb', (sideHeight * group.back / shape.height).toFixed(4));
        card.style.setProperty('--tilt', `${shape.tilt.toFixed(4)}deg`);
      }
    };

    const render = () => {
      for (const card of cards) {
        if (!card) continue;
        const out = card === pulled;
        card.classList.toggle('is-active', out || card === active);
        card.classList.toggle('is-pulled', out);
        const hit = card.lastElementChild;
        const title = card.querySelector('.figma-copy')?.textContent || 'Advice card ' + (cards.indexOf(card) + 1);
        hit.setAttribute('aria-pressed', String(out));
        hit.setAttribute('aria-label', (out ? 'Put back ' : 'Pull out ') + title.trim());
      }
      holder.classList.toggle('has-pulled', !!pulled);
    };

    const rest = () => {
      active = pulled || cards[group.center];
      render();
    };
    holder.addEventListener('pointerover', (event) => {
      const card = event.target.closest('.advice-photo');
      if (card && holder.contains(card)) {
        active = card;
        render();
      }
    });
    holder.addEventListener('pointerleave', rest);
    holder.addEventListener('focusin', (event) => {
      const card = event.target.closest('.advice-photo');
      if (card) {
        active = card;
        render();
      }
    });
    holder.addEventListener('focusout', rest);
    window.addEventListener('resize', () => requestAnimationFrame(measure));
    window.addEventListener('load', measure);
    measure();
    rest();
  }
})();
if (window.Choices) document.querySelectorAll('#club select[data-date-part]').forEach(select => {
  const box = select.style;
  const picker = new Choices(select, {searchEnabled:false, shouldSort:false, allowHTML:false, itemSelectText:'', position:'auto'});
  const outer = picker.containerOuter.element;
  Object.assign(outer.style, {left:box.left,top:box.top,width:box.width,height:box.height});
  outer.setAttribute('aria-label',select.getAttribute('aria-label'));
  select.addEventListener('showDropdown', () => {
    const r = outer.getBoundingClientRect();
    const menu = picker.dropdown.element;
    const up = innerHeight-r.bottom < Math.min(215,r.top);
    Object.assign(menu.style,{position:'absolute',left:'0',width:'100%',top:up?'auto':'calc(100% + 4px)',bottom:up?'calc(100% + 4px)':'auto'});
  });
  window.addEventListener('resize',()=>picker.hideDropdown(true));
});

// Hero trust bar: duplicate the five badges one bar width to the right so the
// leftward marquee can loop without a seam. The animation only starts once the
// copies exist, so originals and copies stay perfectly in phase.
(() => {
  const bar = document.querySelector('#hero .hero-trustbar');
  if (!bar) return;
  const badges = [...bar.children].filter((el) => el.classList.contains('layer'));
  if (!badges.length) return;
  const cycle = 1860;
  for (const badge of badges) {
    const style = badge.getAttribute('style') || '';
    const match = /left:\s*calc\(var\(--unit\)\s*\*\s*([\d.]+)\)/.exec(style);
    if (!match) continue;
    const copy = badge.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    copy.style.left = `calc(var(--unit) * ${Number(match[1]) + cycle})`;
    bar.appendChild(copy);
  }
  bar.classList.add('is-marquee');
})();

// Keep the hamburger's expanded state in sync with its menu.
(() => {
  const menu = document.getElementById('mobile-navigation');
  const trigger = document.querySelector('[data-open="mobile-navigation"]');
  if (!menu || !trigger) return;
  const sync = () => trigger.setAttribute('aria-expanded', String(menu.open));
  menu.addEventListener('toggle', sync);
  sync();
})();
