const preferReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const guideWheelPause = 200;
let guideDrag;
let suppressGuideClick = false;
let guideWheel;

function selectGuideStage(dialog, stage, open = false, direction = 0) {
  const panel = dialog.querySelector(`[data-guide-panel="${stage}"]`);
  if (!panel || (!panel.hidden && !open)) return;

  const previous = dialog.querySelector('[data-guide-panel]:not([hidden])');
  const animate = previous && previous !== panel && direction && !preferReducedMotion.matches;
  dialog.querySelectorAll('.guide-exit').forEach(el => el.remove());
  let outgoing;
  if (animate) {
    const frame = [...previous.querySelectorAll('.frame')].find(el => el.getClientRects().length);
    if (frame) {
      outgoing = document.createElement('div');
      outgoing.className = 'guide-exit';
      outgoing.inert = true;
      for (const child of frame.children) {
        if (child.matches('.layer:not(button)')) outgoing.append(child.cloneNode(true));
      }
    }
  }
  for (const stagePanel of dialog.querySelectorAll('[data-guide-panel]')) {
    stagePanel.hidden = stagePanel !== panel;
  }
  const controls = dialog.querySelector('.guide-controls');
  const current = Number(stage);
  const dots = controls.querySelectorAll('[data-guide-step]');
  dots.forEach(dot => {
    if (Number(dot.dataset.guideStep) === current) dot.setAttribute('aria-current', 'step');
    else dot.removeAttribute('aria-current');
  });
  controls.querySelector('[data-guide-prev]').disabled = current === 1;
  controls.querySelector('[data-guide-next]').disabled = current === dots.length;
  if (open) dialog.showModal();
  dialog.scrollTop = 0;
  if (dialog.open) {
    const visibleTitle = [...panel.querySelectorAll('[data-guide-title]')].find((title) => title.getClientRects().length);
    visibleTitle?.focus({ preventScroll: true });
  }
  if (animate) {
    const frame = [...panel.querySelectorAll('.frame')].find(el => el.getClientRects().length);
    if (!frame) return;
    const timing = {duration:260, easing:'cubic-bezier(.2,.7,.3,1)'};
    for (const child of frame.querySelectorAll(':scope > .layer:not(button)')) {
      child.animate([{translate:direction * frame.clientWidth + 'px 0'}, {translate:'0 0'}], timing);
    }
    if (outgoing) {
      frame.append(outgoing);
      const motion = outgoing.animate([{translate:'0 0'}, {translate:-direction * frame.clientWidth + 'px 0'}], timing);
      motion.onfinish = () => outgoing.remove();
    }
  }
}

function moveGuideStage(dialog, offset, animate = false) {
  const panel = dialog.querySelector('[data-guide-panel]:not([hidden])');
  if (panel) selectGuideStage(dialog, Number(panel.dataset.guidePanel) + offset, false, animate ? offset : 0);
}

function setupBenefitCards(approach) {
  const overview = approach.querySelector('#why-desktop-overview');
  const rail = overview.querySelector('.scroll-strip');
  const track = rail.querySelector('.scroll-content');
  const template = approach.querySelector('#why-desktop-expanded [data-layer="1:713"]');
  const headingButton = overview.querySelector('[data-why-view]');
  const cards = [...track.querySelectorAll(':scope > button')];
  let selected = -1;
  let scrollFrame;

  track.classList.add('benefit-track');
  const items = cards.map((card, index) => {
    const item = document.createElement('div');
    item.className = 'layer benefit-item';
    const panel = template.cloneNode(true);
    panel.classList.add('benefit-detail');
    panel.id = 'benefit-detail-' + index;
    panel.inert = true;
    panel.setAttribute('aria-hidden', 'true');
    const photo = card.querySelector('img');
    photo.removeAttribute('style');
    photo.className = 'benefit-photo';
    card.querySelector(':scope > .layer-fill').remove();
    panel.querySelector('img').remove();
    panel.querySelector(':scope > .layer-fill').remove();
    if (index) {
      const source = approach.querySelectorAll('#why-' + (index + 1) + ' .art-mobile .figma-copy > span');
      panel.querySelectorAll('.figma-copy > span').forEach((field, i) => {
        if (source[i]) field.textContent = source[i].textContent;
      });
    }
    card.setAttribute('aria-controls', panel.id);
    card.setAttribute('aria-expanded', 'false');
    card.replaceWith(item);
    item.append(photo, card, panel);
    return {item, card, panel};
  });

  function select(index, restoreFocus = false) {
    const previous = selected;
    selected = index;
    items.forEach(({item, card, panel}, i) => {
      const open = i === index;
      item.classList.toggle('is-expanded', open);
      card.inert = open;
      card.setAttribute('aria-expanded', String(open));
      panel.inert = !open;
      panel.setAttribute('aria-hidden', String(!open));
    });
    headingButton.setAttribute('aria-expanded', String(index >= 0));
    if (index >= 0) items[index].panel.querySelector('[data-why-view]').focus({preventScroll:true});
    else if (restoreFocus && previous >= 0) items[previous].card.focus({preventScroll:true});

    cancelAnimationFrame(scrollFrame);
    const target = items[index >= 0 ? index : previous];
    if (!target) return;
    const start = performance.now();
    const initial = rail.scrollLeft;
    function align(now) {
      const t = preferReducedMotion.matches ? 1 : Math.min(1, (now - start) / 500);
      rail.scrollLeft = initial + (target.item.offsetLeft - initial) * (t * t * (3 - 2 * t));
      if (t < 1) scrollFrame = requestAnimationFrame(align);
    }
    scrollFrame = requestAnimationFrame(align);
  }
  for (const type of ['pointerdown', 'wheel']) {
    rail.addEventListener(type, () => cancelAnimationFrame(scrollFrame), {passive:true});
  }
  overview.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const index = cards.indexOf(button);
    if (button === headingButton) select(selected < 0 ? 0 : -1, true);
    else if (index >= 0) select(index);
    else if (button.closest('.benefit-detail')) select(-1, true);
    else return;
    event.stopPropagation();
  });
  overview.addEventListener('keydown', event => {
    if (event.key === 'Escape' && selected >= 0) select(-1, true);
  });
  return select;
}

const benefitApproach = document.querySelector('#approach');
const selectBenefit = benefitApproach?.querySelector('#why-desktop-overview')
  ? setupBenefitCards(benefitApproach) : null;

document.addEventListener('pointerdown', (event) => {
  suppressGuideClick = false;
  const dialog = event.target.closest('#guide-popup[open]');
  if (!dialog || event.button !== 0) return;
  if (!event.target.closest('[data-guide-panel]') || event.target.closest('button, a')) return;

  // Keep the mouse gesture on the panel and prevent the browser from dragging its product images.
  if (event.pointerType === "mouse") event.preventDefault();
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
  if (trigger.dataset.guideOpen) {
    const popup = trigger.closest('#guide')?.querySelector('#guide-popup');
    if (popup) {
      guideWheel = undefined;
      selectGuideStage(popup, trigger.dataset.guideOpen, true);
    }
    return;
  }
  if (trigger.matches('[data-guide-prev], [data-guide-next]') && dialog) {
    moveGuideStage(dialog, trigger.hasAttribute('data-guide-next') ? 1 : -1, true);
    return;
  }
  if (trigger.dataset.guideStep && dialog?.id === 'guide-popup') {
    const current = Number(dialog.querySelector('[data-guide-panel]:not([hidden])').dataset.guidePanel);
    selectGuideStage(dialog, trigger.dataset.guideStep, false, Math.sign(Number(trigger.dataset.guideStep) - current));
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
    if (mobilePagers.has(rail)) {
      mobilePagers.get(rail)(Number(direction));
      return;
    }
    const card = rail?.querySelector('.scroll-content > .layer');
    if (card) rail.scrollBy({ left: Number(direction) * (card.offsetWidth + 16), behavior: preferReducedMotion.matches ? 'instant' : 'smooth' });
    return;
  }
  if (trigger.dataset.phase && dialog) {
    const [group, direction] = trigger.dataset.phase.split(':');
    const count = 6;
    const current = Number(dialog.id.split('-').at(-1));
    const next = current + Number(direction);
    if (next < 1 || next > count) return;
    const rail = document.querySelector('[data-layer="1:1170"]');
    const tile = rail?.querySelector('[data-open="why-' + next + '"]');
    if (tile) rail.scrollLeft = tile.offsetLeft;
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
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const dialog = event.target.closest('#guide-popup[open]');
  if (!dialog) return;
  event.preventDefault();
  moveGuideStage(dialog, event.key === 'ArrowLeft' ? -1 : 1);
});

window.matchMedia('(min-width: 960px)').addEventListener('change', (event) => {
  if (!event.matches) return;
  const why = document.querySelector('#why-1[open]');
  if (why) {
    why.close();
    selectBenefit?.(0);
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
    const mobile = nav.classList.contains('hero-nav-m');
    let previousProgress = -1;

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
      if (mobile) {
        nav.style.removeProperty('--dock-progress');
        previousProgress = -1;
      }
      parent.insertBefore(nav, anchor);
      measure();
    };

    const lift = () => {
      if (floating) return;
      floating = true;
      nav.style.setProperty('--unit', `${Math.min(document.documentElement.clientWidth,1920) / base}px`);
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
      if (mobile && floating) {
        // One header height takes the surface from transparent to solid.
        const progress = preferReducedMotion.matches ? 1 : Math.min(1, (window.scrollY - threshold) / 64);
        if (progress !== previousProgress) {
          nav.style.setProperty('--dock-progress', progress);
          previousProgress = progress;
        }
      }
    };

    // update() reads no layout while the state is unchanged, so it can run on every scroll event.
    window.addEventListener('scroll', update, { passive: true });
    if (mobile) preferReducedMotion.addEventListener('change', update);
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

  setup(document.querySelector('#hero .hero-nav'), 1920, '(min-width:960px)', 14);
  setup(document.querySelector('#hero .hero-nav-m'), 402, '(max-width:959px)', 0);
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

    item.addEventListener('click', () => {
      selected = item;
      setActive(item);
    });
  }
  list.addEventListener('pointerleave', () => { hovered = null; place(); });
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  window.addEventListener('load', sync);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);

  sync();
})();

document.querySelectorAll('[data-article-url]').forEach(card => {
  const caption = card.querySelector('.fan-caption');
  if (caption) {
    const title = caption.querySelector('strong').textContent;
    const url = card.dataset.articleUrl;
    const trigger = document.createElement(url ? 'a' : 'button');
    trigger.className = 'fan-toggle';
    trigger.setAttribute('aria-label', title);
    if (url) trigger.href = url;
    else trigger.type = 'button';
    card.prepend(trigger);
    const group = card.parentElement;
    const cards = [...group.querySelectorAll(':scope > [data-article-url]')];
    let resetTimer;
    function enter() {
      clearTimeout(resetTimer);
      card.classList.remove('is-returning');
      cards.sort((a, b) => a.offsetLeft - b.offsetLeft);
      const previous = group.querySelector('.is-selected');
      if (previous && previous !== card) previous.dispatchEvent(new Event('fanleave'));
      const index = cards.indexOf(card);
      const widths = cards.map((_, i) => [492, 408, 348][Math.min(Math.abs(i - index), 2)]);
      const overlap = 90;
      const span = widths.reduce((sum, width) => sum + width, 0) - overlap * (cards.length - 1);
      const unit = group.closest('.artwork').clientWidth / 1920;
      let left = (2058 - span) / 2;
      cards.forEach((other, i) => {
        const distance = Math.abs(i - index);
        const width = widths[i];
        const angle = Math.sign(i - index) * Math.min(distance * 4, 10);
        const radians = angle * Math.PI / 180;
        const matrix = new DOMMatrix(other.style.transform || undefined);
        const baseAngle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
        const top = [65, 155, 220, 245, 260][distance];
        other.dataset.fanSize = distance === 0 ? 'large' : distance === 1 ? 'medium' : 'small';
        other.style.setProperty('--fan-dx', left + (1 - Math.cos(radians)) * width / 2 - other.offsetLeft / unit);
        other.style.setProperty('--fan-dy', top - Math.sin(radians) * width / 2 - other.offsetTop / unit);
        other.style.setProperty('--fan-turn', (angle - baseAngle) + 'deg');
        left += width - overlap;
      });
      card.classList.add('is-selected');
    }
    function leave() {
      if (!card.classList.contains('is-selected')) return;
      card.classList.remove('is-selected');
      for (const other of cards) {
        delete other.dataset.fanSize;
      }
      if (preferReducedMotion.matches) return;
      card.classList.add('is-returning');
      resetTimer = setTimeout(() => card.classList.remove('is-returning'), 250);
    }
    // A moving card can generate boundary events under a stationary pointer.
    // Change selection on actual pointer movement within the fan instead.
    group.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const hovered = event.target.closest('[data-article-url]');
      if (hovered === card) {
        if (!card.classList.contains('is-selected')) enter();
      } else if (!hovered || card.classList.contains('is-selected')) leave();
    });
    card.addEventListener('fanleave', leave);
    group.addEventListener('pointerleave', leave);
    trigger.addEventListener('focus', () => { if (trigger.matches(':focus-visible')) enter(); });
    trigger.addEventListener('blur', leave);
    trigger.addEventListener('keydown', event => { if (event.key === 'Escape') leave(); });
    if (!url) trigger.addEventListener('click', enter);
    return;
  }
  if (!card.dataset.articleUrl) return;
  const link = document.createElement('a');
  link.className = 'article-link';
  link.href = card.dataset.articleUrl;
  link.setAttribute('aria-label', card.innerText.trim() || 'Read article');
  card.append(link);
});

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

for (const popup of document.querySelectorAll('.why-popup')) {
  const index = Number(popup.id.split('-').pop());
  for (const button of popup.querySelectorAll('[data-phase]')) {
    button.disabled = (index === 1 && button.dataset.phase.endsWith('-1')) || (index === 6 && button.dataset.phase.endsWith(':1'));
  }
}
const mobilePagers = new WeakMap();

function setupMobilePager(rail) {
  let frame;
  let targetPage = null;
  let drag;
  let suppressClick = false;
  const page = () => Math.round(rail.scrollLeft / rail.clientWidth);

  function settle(index) {
    cancelAnimationFrame(frame);
    const start = rail.scrollLeft;
    const end = Math.max(0, Math.min(index * rail.clientWidth, rail.scrollWidth - rail.clientWidth));
    const began = performance.now();
    targetPage = Math.round(end / rail.clientWidth);
    rail.style.scrollSnapType = 'none';
    function tick(now) {
      const t = preferReducedMotion.matches ? 1 : Math.min(1, (now - began) / 150);
      rail.scrollLeft = end + (start - end) * (1 - t) ** 3;
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        targetPage = null;
        rail.style.removeProperty('scroll-snap-type');
      }
    }
    tick(began);
  }

  rail.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    cancelAnimationFrame(frame);
    targetPage = null;
    suppressClick = false;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, left:rail.scrollLeft, page:page(), moved:false};
  });
  rail.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = drag.x - event.clientX;
    if (!drag.moved) {
      if (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(drag.y - event.clientY)) return;
      drag.moved = true;
      rail.style.scrollSnapType = 'none';
      rail.setPointerCapture(event.pointerId);
    }
    rail.scrollLeft = drag.left + dx;
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const dx = drag.x - event.clientX;
    if (drag.moved) {
      suppressClick = true;
      const advance = event.type === 'pointerup' && Math.abs(dx) > rail.clientWidth * .12;
      settle(drag.page + (advance ? Math.sign(dx) : 0));
    } else if (rail.style.scrollSnapType === 'none') settle(page());
    drag = null;
  }
  rail.addEventListener('pointerup', release);
  rail.addEventListener('pointercancel', release);
  rail.addEventListener('click', event => {
    if (suppressClick && event.detail) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    }
  }, true);
  mobilePagers.set(rail, direction => settle((targetPage ?? page()) + direction));
}

for (const layer of ['1:669', '1:1170', '1:1322']) {
  const rail = document.querySelector(`[data-layer="${layer}"]`);
  if (!rail) continue;
  if (layer !== '1:669') setupMobilePager(rail);
  const arrows = document.querySelectorAll(`[data-slide^="${layer}:"]`);
  const update = () => {
    const remaining = rail.scrollWidth - rail.clientWidth - rail.scrollLeft;
    for (const arrow of arrows) {
      arrow.disabled = arrow.dataset.slide.endsWith(':-1') ? rail.scrollLeft <= 1 : remaining <= 1;
    }
  };
  update();
  rail.addEventListener('scroll', update, {passive:true});
  const observer = new ResizeObserver(update);
  observer.observe(rail);
  const track = rail.querySelector('.scroll-content');
  if (track) observer.observe(track);
}

document.querySelector('.offer-dismiss')?.addEventListener('click', event => {
  event.currentTarget.closest('.offer-float').hidden = true;
});

// Reveal each storefront heading and call to action once, as it enters view.
if ('IntersectionObserver' in window && !preferReducedMotion.matches) {
  const entranceObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entranceObserver.unobserve(entry.target);
      entry.target.classList.add('story-entering');
    }
  });

  const storyElements = [
    '.figma-section:not(#hero) h2',
    '#kit a.action',
    '#advice a.action[href="#reading"]',
    '#approach button[data-open]'
  ];
  document.querySelectorAll(storyElements.join(',')).forEach(element => {
    if (!element.closest('dialog')) entranceObserver.observe(element);
  });
}

function setupMobileBenefitCards(rail) {
  const heading = rail.closest('.artwork').querySelector('[data-open="why-1"]');
  const viewer = document.createElement('dialog');
  viewer.id = 'mobile-benefit-viewer';
  viewer.className = 'benefit-viewer';
  const content = document.createElement('div');
  content.className = 'benefit-viewer-copy';
  const close = document.createElement('button');
  close.type = 'button';
  close.dataset.close = '';
  close.setAttribute('aria-label', 'Close benefit details');
  const pager = document.createElement('nav');
  pager.className = 'benefit-viewer-pager';
  pager.setAttribute('aria-label', 'Benefit cards');
  const buttons = [...rail.querySelectorAll('.scroll-content > button')];
  const pages = [];
  let current = -1;
  const arrows = [-1, 1].map(direction => {
    const original = rail.closest('.artwork').querySelector(`[data-slide="1:1170:${direction}"]`);
    const arrow = document.createElement('button');
    arrow.type = 'button';
    arrow.setAttribute('aria-label', original.getAttribute('aria-label'));
    arrow.append(original.querySelector('svg').cloneNode(true));
    arrow.addEventListener('click', () => pages[current + direction]?.());
    pager.append(arrow);
    return arrow;
  });
  viewer.append(content, pager, close);
  document.body.append(viewer);
  let active;
  let motion;

  function cardClip() {
    const rect = active.button.getBoundingClientRect();
    const bounds = viewer.getBoundingClientRect();
    return `inset(${rect.top - bounds.top}px ${bounds.right - rect.right}px ${bounds.bottom - rect.bottom}px ${rect.left - bounds.left}px round 20px)`;
  }
  const full = 'inset(0px 0px 0px 0px round 0px)';
  const timing = {duration:420, easing:'cubic-bezier(.22,.68,.2,1)'};

  function dismiss() {
    if (!viewer.open) return;
    if (preferReducedMotion.matches) return viewer.close();
    const from = getComputedStyle(viewer).clipPath;
    motion?.cancel();
    motion = viewer.animate([{clipPath:from === 'none' ? full : from}, {clipPath:cardClip()}], timing);
    motion.onfinish = () => viewer.close();
  }
  close.addEventListener('click', event => { event.stopPropagation(); dismiss(); });
  viewer.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  viewer.addEventListener('close', () => {
    motion?.cancel();
    motion = null;
    if (!active) return;
    active.button.prepend(active.photo);
    active.button.setAttribute('aria-expanded', 'false');
    active.opener.focus({preventScroll:true});
    active = null;
  });
  matchMedia('(min-width:960px)').addEventListener('change', e => {
    if (e.matches && viewer.open) viewer.close();
  });

  for (const [index, button] of buttons.entries()) {
    const source = document.getElementById(button.dataset.open);
    const fields = [...source.querySelectorAll('.art-mobile .figma-copy > span')];
    const title = fields[0].textContent.trim();
    const photo = button.querySelector('img');
    photo.removeAttribute('style');
    photo.className = 'mobile-benefit-photo';
    const label = document.createElement('span');
    label.className = 'mobile-benefit-title';
    label.textContent = title;
    const mark = document.createElement('span');
    mark.className = 'mobile-benefit-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '+';
    button.replaceChildren(photo, label, mark);
    button.removeAttribute('data-open');
    button.classList.add('mobile-benefit-trigger');
    button.setAttribute('aria-label', title);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', viewer.id);
    button.setAttribute('aria-expanded', 'false');
    function open(opener) {
      const previousIndex = current;
      const switching = viewer.open;
      if (switching) {
        motion?.cancel();
        active.button.prepend(active.photo);
        active.button.setAttribute('aria-expanded', 'false');
        rail.scrollTo({left:index * rail.clientWidth, behavior:'instant'});
      }
      current = index;
      arrows[0].disabled = index === 0;
      arrows[1].disabled = index === buttons.length - 1;
      active = {button, photo, opener};
      content.replaceChildren(...fields.map((field, i) => {
        const element = document.createElement(['h2','p','strong','small','blockquote'][i] || 'p');
        element.textContent = field.textContent;
        return element;
      }));
      viewer.setAttribute('aria-label', title);
      viewer.prepend(photo);
      button.setAttribute('aria-expanded', 'true');
      content.scrollTop = 0;
      if (switching) {
        if (!preferReducedMotion.matches) {
          photo.animate([{translate:(index > previousIndex ? '14px' : '-14px') + ' 0'}, {translate:'0 0'}], {duration:220, easing:'ease-out'});
        }
        if (document.activeElement === document.body || arrows.includes(document.activeElement) && document.activeElement.disabled) {
          arrows[index === 0 ? 1 : 0].focus({preventScroll:true});
        }
        return;
      }
      viewer.showModal();
      close.focus({preventScroll:true});
      if (!preferReducedMotion.matches) motion = viewer.animate([{clipPath:cardClip()}, {clipPath:full}], timing);
    }
    pages.push(() => open(button));
    button.addEventListener('click', () => open(button));
    if (source.id === 'why-1') {
      heading.removeAttribute('data-open');
      heading.setAttribute('aria-controls', viewer.id);
      heading.addEventListener('click', () => { rail.scrollLeft = 0; open(heading); });
    }
  }
}

const mobileBenefitRail = document.querySelector('[data-layer="1:1170"]');
if (mobileBenefitRail) setupMobileBenefitCards(mobileBenefitRail);
