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

function showWhyDetails(approach, expanded) {
  const overview = approach.querySelector('#why-desktop-overview');
  const details = approach.querySelector('#why-desktop-expanded');
  overview.hidden = expanded;
  details.hidden = !expanded;
  if (expanded) details.querySelector('.scroll-strip').scrollLeft = 0;
  const activeView = expanded ? details : overview;
  activeView.querySelector('[data-why-view]').focus({ preventScroll: true });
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
    const href = item.getAttribute('href') || '';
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

  const place = () => {
    if (!active) return;
    const base = nav.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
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
    if (item) {
      place();
      marker.classList.remove('is-off');
    } else {
      marker.classList.add('is-off');
    }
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
    setActive(bestArea > height * 0.15 ? best : null);
    place();
  };

  // Smooth scrolling can swallow the scroll event on some engines, so re-check after a jump.
  const resync = () => {
    setTimeout(sync, 120);
    setTimeout(sync, 400);
    setTimeout(sync, 900);
  };

  for (const { item } of owners) {
    item.addEventListener('click', () => {
      setActive(item);
      resync();
    });
  }
  for (const item of items) item.addEventListener('click', resync);

  window.addEventListener('hashchange', resync);
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  window.addEventListener('load', sync);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);

  sync();
})();
