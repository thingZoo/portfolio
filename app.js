'use strict';

const detailsHeader = document.querySelector('.details-header');
const detailsReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const detailLinks = Array.from(document.querySelectorAll('.details-nav a'), link => ({
  link,
  section: document.querySelector(link.hash)
}));
const aboutNavigation = document.querySelector('.about-navigation');
const aboutLinks = Array.from(aboutNavigation.querySelectorAll('a'), link => ({
  link,
  section: document.querySelector(link.hash)
}));
const aboutScene = aboutNavigation.closest('.about-scene');
const aboutSection = aboutScene.closest('.about');
const aboutViewport = aboutScene.querySelector('.about-viewport');
const aboutScrollUnits = aboutLinks.length - .5;
let activeSection = detailLinks[0];
let activeAboutIndex = 0;
let aboutReveal;
let navigationFrame = 0;

aboutLinks.slice(1).forEach(({ section }) => { section.hidden = true; });
aboutSection.style.setProperty('--about-scroll-units', aboutScrollUnits);
aboutSection.classList.add('has-scroll-panels');

function aboutStepLength() {
  return (aboutSection.offsetHeight - aboutScene.offsetHeight) / aboutScrollUnits;
}

function showAboutPanel(index, { fromScroll = false } = {}) {
  if (index === activeAboutIndex) return;

  const previous = aboutLinks[activeAboutIndex];
  const chapter = aboutLinks[index];
  const readingBackwards = fromScroll && index < activeAboutIndex;
  const moveFocus = previous.section.contains(document.activeElement);
  previous.link.removeAttribute('aria-current');
  previous.section.hidden = true;
  chapter.link.setAttribute('aria-current', 'location');
  chapter.section.hidden = false;
  activeAboutIndex = index;

  aboutViewport.scrollTop = readingBackwards ? aboutViewport.scrollHeight : 0;
  if (moveFocus) chapter.link.focus({ preventScroll: true });
  aboutReveal = revealDetails(chapter.section, aboutReveal);
}

function updateNavigation() {
  navigationFrame = 0;
  const headerBottom = detailsHeader.offsetHeight + 2;
  const current = detailLinks.findLast(item => item.section.getBoundingClientRect().top <= headerBottom)
    ?? detailLinks[0];
  if (current !== activeSection) {
    activeSection?.link.removeAttribute('aria-current');
    current.link.setAttribute('aria-current', 'location');
    detailsHeader.classList.toggle('is-solid', current.section.id === 'contact');
    activeSection = current;
  }

  if (current.section.id !== 'about') return;

  const offset = Math.max(0, detailsHeader.offsetHeight - aboutSection.getBoundingClientRect().top);
  const index = Math.min(aboutLinks.length - 1, Math.round(offset / aboutStepLength()));
  showAboutPanel(index, { fromScroll: true });
}

function scheduleNavigation() {
  if (!navigationFrame) navigationFrame = requestAnimationFrame(updateNavigation);
}

window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation);
const sectionResize = new ResizeObserver(scheduleNavigation);
sectionResize.observe(aboutScene);
detailLinks.forEach(({ section }) => sectionResize.observe(section));
updateNavigation();

function revealDetails(element, previousAnimation) {
  previousAnimation?.cancel();
  if (detailsReducedMotion.matches || !element.animate) return;

  const easing = getComputedStyle(element).getPropertyValue('--motion-settle').trim();
  return element.animate([
    { opacity: .55, transform: 'translateY(6px)' },
    { opacity: 1, transform: 'translateY(0)' }
  ], { duration: 360, easing });
}

function goToAboutPanel(index) {
  const start = aboutSection.getBoundingClientRect().top + window.scrollY - detailsHeader.offsetHeight;
  window.scrollTo({ top: start + index * aboutStepLength(), behavior: 'instant' });
  showAboutPanel(index);
  aboutViewport.scrollTop = 0;
  scheduleNavigation();
}

for (const [index, { link }] of aboutLinks.entries()) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    goToAboutPanel(index);
  });
}

function restoreAboutPanel() {
  const index = aboutLinks.findIndex(({ link }) => link.hash === location.hash);
  if (index >= 0) goToAboutPanel(index);
}
window.addEventListener('hashchange', restoreAboutPanel);
window.addEventListener('load', restoreAboutPanel, { once: true });

const workGrid = document.querySelector('.work-grid');
const workCards = Array.from(document.querySelectorAll('.work-card'));
const filters = Array.from(document.querySelectorAll('[data-filter]'));
let workReveal;

for (const filter of filters) {
  filter.addEventListener('click', () => {
    if (filter.getAttribute('aria-pressed') === 'true') return;

    filters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
    for (const card of workCards) {
      card.hidden = filter.dataset.filter !== 'all' && filter.dataset.filter !== card.dataset.category;
      if (card.hidden) card.querySelector('.work-visual').setAttribute('aria-pressed', 'false');
    }
    workReveal = revealDetails(workGrid, workReveal);
  });
}

for (const visual of document.querySelectorAll('.work-visual')) {
  const preview = visual.querySelector('.work-preview');
  function markPreviewReady() {
    visual.toggleAttribute('data-preview-ready', preview.naturalWidth > 0);
  }
  preview.addEventListener('load', markPreviewReady);
  if (preview.complete) markPreviewReady();

  visual.addEventListener('click', () => {
    visual.setAttribute('aria-pressed', String(visual.getAttribute('aria-pressed') !== 'true'));
  });
}

detailsReducedMotion.addEventListener('change', () => {
  if (!detailsReducedMotion.matches) return;
  workReveal?.cancel();
  aboutReveal?.cancel();
});

const educationPages = Array.from(document.querySelectorAll('.education-pages button'));
const educationSlides = document.querySelector('.education-slides');
const educationItems = Array.from(educationSlides.children);
let educationIndex = 0;
let educationDrag;

function scrollToEducation(index) {
  const page = Math.max(0, Math.min(index, educationPages.length - 1));
  educationSlides.scrollTo({
    left: page * educationSlides.clientWidth,
    behavior: detailsReducedMotion.matches ? 'instant' : 'smooth'
  });
}

for (const [index, page] of educationPages.entries()) {
  page.addEventListener('click', () => scrollToEducation(index));
}

educationSlides.addEventListener('scroll', () => {
  if (!educationSlides.clientWidth) return;
  const index = Math.round(educationSlides.scrollLeft / educationSlides.clientWidth);
  if (index === educationIndex) return;

  educationIndex = index;
  for (const [pageIndex, button] of educationPages.entries()) {
    const selected = pageIndex === educationIndex;
    button.setAttribute('aria-pressed', String(selected));
    educationItems[pageIndex].setAttribute('aria-hidden', String(!selected));
  }
}, { passive: true });

educationSlides.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || event.shiftKey) return;
  event.preventDefault();
  educationDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    scrollLeft: educationSlides.scrollLeft,
    index: educationIndex,
    active: false
  };
  educationSlides.setPointerCapture(event.pointerId);
});

educationSlides.addEventListener('pointermove', event => {
  if (educationDrag?.pointerId !== event.pointerId) return;
  const distance = event.clientX - educationDrag.startX;
  if (!educationDrag.active && Math.abs(distance) < 6) return;
  if (!educationDrag.active) {
    educationDrag.active = true;
    educationSlides.classList.add('is-dragging');
  }
  educationSlides.scrollLeft = educationDrag.scrollLeft - distance;
});

function finishEducationDrag(event) {
  if (educationDrag?.pointerId !== event.pointerId) return;
  const { active, startX, index } = educationDrag;
  educationDrag = undefined;
  if (!active) return;

  const distance = event.clientX - startX;
  const swipeThreshold = Math.min(64, educationSlides.clientWidth * .15);
  const moved = event.type === 'pointerup' && Math.abs(distance) >= swipeThreshold;
  educationSlides.classList.remove('is-dragging');
  scrollToEducation(moved ? index - Math.sign(distance) : index);
}

educationSlides.addEventListener('pointerup', finishEducationDrag);
educationSlides.addEventListener('pointercancel', finishEducationDrag);
educationSlides.addEventListener('lostpointercapture', finishEducationDrag);

const emailLink = document.querySelector('.contact-address');
const contactFeedback = document.querySelector('.contact-feedback');
let feedbackTimer;

document.querySelector('.copy-email').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(emailLink.textContent.trim());
    contactFeedback.textContent = '이메일 주소를 복사했어요.';
  } catch {
    const address = document.createRange();
    address.selectNodeContents(emailLink);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(address);
    contactFeedback.textContent = '선택된 이메일 주소를 복사해 주세요.';
  }
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { contactFeedback.textContent = ''; }, 3000);
});

const contactEnvelope = document.querySelector('.contact-envelope');
let sending = false;

for (const link of document.querySelectorAll('.contact a[href^="mailto:"]')) {
  link.addEventListener('click', async event => {
    if (detailsReducedMotion.matches || !contactEnvelope.animate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (sending) return;

    const style = getComputedStyle(contactEnvelope);
    const foldDuration = parseFloat(style.getPropertyValue('--envelope-fold-duration'));
    const foldEnd = foldDuration + 24;
    const duration = foldEnd + 560;
    const easing = style.getPropertyValue('--motion-glide').trim();

    sending = true;
    contactEnvelope.classList.add('is-closing');
    const send = contactEnvelope.animate([
      { transform: 'translate(0, 0) rotate(0)', opacity: 1 },
      { transform: 'translate(0, 0) rotate(0)', opacity: 1, offset: foldEnd / duration, easing },
      { transform: 'translate(115%, -25%) rotate(-16deg)', opacity: 0 }
    ], { duration, fill: 'forwards' });
    try {
      await send.finished;
      window.location.assign(link.href);
    } finally {
      send.cancel();
      contactEnvelope.classList.remove('is-closing');
      sending = false;
    }
  });
}
