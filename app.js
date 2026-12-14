'use strict';

const detailsHeader = document.querySelector('.details-header');
const details = detailsHeader.parentElement;
const readingProgress = detailsHeader.querySelector('.reading-progress');
const backToTop = details.querySelector('.back-to-top');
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
const aboutScrollUnits = aboutLinks.length - 1;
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

// Keep real scroll positions so sticky scenes, focus and browser history still work.
let scrollFrame = 0;
let wheelMotion;
let navigationTarget;

function stopScrolling() {
  if (navigationTarget) scheduleNavigation();
  cancelAnimationFrame(scrollFrame);
  scrollFrame = 0;
  wheelMotion = undefined;
  navigationTarget = undefined;
}

function glideWheel(now) {
  const motion = wheelMotion;
  const { surface, position, target, time } = motion;
  // Yield to a scrollbar drag or a native jump.
  if (Math.abs(surface.scrollTop - position) > 1) return stopScrolling();
  const elapsed = Math.min(48, Math.max(0, now - time));
  const remaining = (target - position) * Math.exp(-elapsed / 115);
  const done = Math.abs(remaining) < .6;
  motion.position = done ? target : target - remaining;
  motion.time = now;
  surface.scrollTo({ top: motion.position, behavior: 'instant' });
  if (done) return stopScrolling();
  scrollFrame = requestAnimationFrame(glideWheel);
}

function aboutBounds() {
  const first = aboutSection.getBoundingClientRect().top + window.scrollY - detailsHeader.offsetHeight;
  const last = first + aboutSection.offsetHeight - aboutScene.offsetHeight;
  return { first, last, pinned: window.scrollY >= first - 2 && window.scrollY <= last + 2 };
}

function remainingInPanel(direction) {
  const overflow = aboutLinks[activeAboutIndex].section.offsetHeight - aboutViewport.clientHeight;
  return direction > 0 ? overflow - aboutViewport.scrollTop : aboutViewport.scrollTop;
}

// A trackpad keeps emitting wheel events as it coasts. Only a quiet gap or a
// reversal starts a new gesture, even if the first transition finished long ago.
let gesture;
function onWheel(event) {
  if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
  const delta = event.deltaY * unit * .78;
  swipe = undefined;
  if (consumeIntroWheel(delta)) {
    event.preventDefault();
    return;
  }

  const direction = Math.sign(delta);
  const now = performance.now();
  if (!gesture || gesture.direction !== direction || now - gesture.last > 210) {
    gesture = { direction, distance: 0 };
  }
  gesture.last = now;
  gesture.distance += Math.abs(delta);
  if (gesture.consumed) {
    event.preventDefault();
    return;
  }

  const { first, last, pinned } = aboutBounds();
  let surface = document.scrollingElement;
  if (pinned) {
    if (remainingInPanel(direction) > 1) {
      surface = aboutViewport;
      gesture.reading = true;
    } else if (gesture.reading || aboutLinks[activeAboutIndex + direction]) {
      event.preventDefault();
      if (!gesture.reading && gesture.distance >= 12) {
        gesture.consumed = true;
        stepAbout(direction);
      }
      return;
    }
  }

  const position = surface.scrollTop;
  const end = surface.scrollHeight - surface.clientHeight;
  if (delta < 0 ? position <= 0 : position >= end) return stopScrolling();

  event.preventDefault();
  if (wheelMotion?.surface !== surface || (wheelMotion.target - position) * delta < 0) {
    stopScrolling();
    wheelMotion = { surface, position, target: position, time: now };
  }
  const limit = innerHeight * .8;
  wheelMotion.target = Math.max(0, position - limit,
    Math.min(end, position + limit, wheelMotion.target + delta));
  // Land on the first/last panel before accepting another gesture.
  if (!pinned && ((position < first && wheelMotion.target >= first) ||
                  (position > last && wheelMotion.target <= last))) {
    wheelMotion.target = direction > 0 ? first : last;
    gesture.consumed = true;
  }
  if (detailsReducedMotion.matches) {
    surface.scrollTo({ top: wheelMotion.target, behavior: 'instant' });
    stopScrolling();
  } else if (!scrollFrame) scrollFrame = requestAnimationFrame(glideWheel);
}

function stepAbout(direction) {
  stopScrolling();
  goToAboutPanel(activeAboutIndex + direction, true);
}

// Let long panels and the horizontal Education carousel scroll natively.
// At a panel edge, take at most one step per finger contact.
let swipe;
window.addEventListener('touchstart', event => {
  gesture = undefined;
  if (event.touches.length !== 1) {
    swipe = undefined;
    return;
  }
  const { clientX, clientY } = event.touches[0];
  const { first, last, pinned } = aboutBounds();
  swipe = { clientX, clientY, pinned, first, last, start: window.scrollY };
}, { passive: true });

window.addEventListener('touchmove', event => {
  if (!swipe?.pinned || !event.cancelable || event.touches.length !== 1) return;
  const dy = swipe.clientY - event.touches[0].clientY;
  if (Math.abs(dy) <= Math.abs(swipe.clientX - event.touches[0].clientX)) return;
  const direction = Math.sign(dy);
  if (!swipe.mode) {
    if (remainingInPanel(direction) > 1) swipe.mode = 'read';
    else swipe.mode = aboutLinks[activeAboutIndex + direction] ? 'step' : 'leave';
  }
  if (swipe.mode === 'read' || swipe.mode === 'leave') return;
  event.preventDefault();
  if (swipe.mode === 'step' && Math.abs(dy) >= 32 && aboutLinks[activeAboutIndex + direction]) {
    swipe.mode = 'done';
    stepAbout(direction);
  }
}, { passive: false });

function clearGesture() {
  swipe = undefined;
  gesture = undefined;
}
for (const type of ['click', 'keydown', 'popstate', 'touchcancel']) {
  window.addEventListener(type, clearGesture, { capture: true });
}
window.addEventListener('scroll', () => {
  if (!swipe) return;
  // Stop native touch momentum at the entrance or end of a long panel.
  const { first, last, start, mode } = swipe;
  let boundary;
  if (mode === 'read') boundary = start;
  else if (start < first - 2 && window.scrollY >= first) boundary = first;
  else if (start > last + 2 && window.scrollY <= last) boundary = last;
  if (boundary !== undefined && Math.abs(window.scrollY - boundary) > 1) {
    window.scrollTo({ top: boundary, behavior: 'instant' });
  }
}, { passive: true });

window.addEventListener('wheel', onWheel, { passive: false });
for (const type of ['pointerdown', 'touchstart', 'keydown', 'click', 'popstate', 'pagehide']) {
  window.addEventListener(type, stopScrolling, { passive: true, capture: true });
}
detailsReducedMotion.addEventListener('change', stopScrolling);

function glideTo(target) {
  stopScrolling();
  navigationTarget = target;
  const start = window.scrollY;
  const top = target.id === 'portfolio' ? 0 :
    target.getBoundingClientRect().top + start - detailsHeader.offsetHeight;
  const distance = top - start;
  const duration = Math.min(1450, 480 + Math.abs(distance) * .22);
  const began = performance.now();
  if (target === aboutSection) {
    showAboutPanel(0);
    aboutViewport.scrollTop = 0;
  }
  function advance(now) {
    const t = Math.min(1, Math.max(0, (now - began) / duration));
    const eased = t * t * (3 - 2 * t);
    window.scrollTo({ top: start + distance * eased, behavior: 'instant' });
    if (t < 1) scrollFrame = requestAnimationFrame(advance);
    else {
      stopScrolling();
      (target.id === 'portfolio' ? coverTitle : target).focus({ preventScroll: true });
    }
  }
  scrollFrame = requestAnimationFrame(advance);
}

for (const link of document.querySelectorAll('.details-nav a, .details-brand, .back-to-top, .paper-scroll, .portrait-stamp')) {
  link.addEventListener('click', event => {
    if (detailsReducedMotion.matches || !event.detail || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    glideTo(document.querySelector(link.hash));
  });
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

  if (wheelMotion?.surface === aboutViewport) stopScrolling();
  aboutViewport.scrollTop = readingBackwards ? aboutViewport.scrollHeight : 0;
  if (moveFocus) chapter.link.focus({ preventScroll: true });
  aboutReveal = revealDetails(chapter.section, aboutReveal, readingBackwards ? -12 : 12, 520);
}

function updateNavigation() {
  navigationFrame = 0;
  const bounds = details.getBoundingClientRect();
  backToTop.classList.toggle('is-visible', bounds.top <= 1);
  const headerBottom = detailsHeader.offsetHeight + 2;
  const current = detailLinks.findLast(item => item.section.getBoundingClientRect().top <= headerBottom)
    ?? detailLinks[0];
  if (current !== activeSection) {
    activeSection?.link.removeAttribute('aria-current');
    current.link.setAttribute('aria-current', 'location');
    detailsHeader.classList.toggle('is-solid', current.section.id === 'contact');
    activeSection = current;
  }

  if (!navigationTarget) {
    const offset = detailsHeader.offsetHeight - aboutSection.getBoundingClientRect().top;
    const index = Math.min(aboutLinks.length - 1, Math.max(0, Math.round(offset / aboutStepLength())));
    // Prepare the right panel before it re-enters from either side.
    showAboutPanel(index, { fromScroll: current.section === aboutSection });
    if (current.section.id === 'works' && aboutViewport.scrollTop) aboutViewport.scrollTop = 0;
  }

  // Use chapter landmarks so filtering project cards never shifts the line.
  const milestones = aboutLinks.length + 3;
  const completed = current.section.id === 'contact' ? milestones :
    current.section === aboutSection ? 3 + activeAboutIndex : 2;
  readingProgress.style.transform = `scaleX(${completed / milestones})`;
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

function revealDetails(element, previousAnimation, offset = 6, duration = 360) {
  previousAnimation?.cancel();
  if (detailsReducedMotion.matches || !element.animate) return;

  const easing = getComputedStyle(element).getPropertyValue('--motion-settle').trim();
  return element.animate([
    { opacity: .2, transform: `translateY(${offset}px)` },
    { opacity: 1, transform: 'translateY(0)' }
  ], { duration, easing });
}

function goToAboutPanel(index, fromScroll = false) {
  const top = aboutBounds().first + index * aboutStepLength();
  window.scrollTo({ top, behavior: 'instant' });
  showAboutPanel(index, { fromScroll });
  if (!fromScroll) aboutViewport.scrollTop = 0;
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
if ('IntersectionObserver' in window) {
  const entrances = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entrances.unobserve(entry.target);
      revealDetails(entry.target, null, 18, 580);
    }
  }, { threshold: .03 });
  for (const item of [...workCards, document.querySelector('.contact-layout')]) entrances.observe(item);
}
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
