const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
document.addEventListener('click', (event) => {
  const trigger = event.target.closest('button, a');
  if (!trigger) {
    if (event.target instanceof HTMLDialogElement && event.target === event.target.closest('dialog')) {
      const bounds = event.target.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) event.target.close();
    }
    return;
  }
  if (trigger.dataset.open) {
    document.getElementById(trigger.dataset.open)?.showModal();
  } else if (trigger.dataset.slide) {
    const rail = document.getElementById(trigger.getAttribute('aria-controls'));
    const gap = parseFloat(getComputedStyle(rail).columnGap);
    const distance = rail.firstElementChild.getBoundingClientRect().width + gap;
    rail.scrollBy({ left: distance * Number(trigger.dataset.slide), behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  } else if (trigger.matches('[data-close], dialog a')) {
    trigger.closest('dialog')?.close();
  }
  if (trigger.hash === '#article-detail') document.querySelector('#article-detail').open = true;
  if (trigger.hash === '#preview-cart') {
    event.preventDefault();
    document.querySelector('#preview-cart')?.showModal();
  }
});

function prepareRails(container) {
  for (const rail of container.querySelectorAll('.rail')) {
    const controls = rail.closest('.inner').querySelectorAll('[data-slide]');
    const update = () => {
      const remaining = rail.scrollWidth - rail.clientWidth - rail.scrollLeft;
      controls[0].disabled = rail.scrollLeft < 2;
      controls[1].disabled = remaining < 2;
    };
    rail.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    update();
  }
}
prepareRails(document);
document.addEventListener('shopify:section:load', (event) => prepareRails(event.target));
