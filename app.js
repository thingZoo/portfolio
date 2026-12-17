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
const workGrid = document.querySelector('.work-grid');
const projectHeading = document.querySelector('#works .detail-section-heading');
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

// Measure the panel itself. The reveal transform can temporarily add 12px
// to scrollHeight, and a fractional pixel at the edge must not trap a gesture.
function panelOverflow() {
  const panel = aboutLinks[activeAboutIndex].section;
  const height = Math.min(panel.offsetHeight, aboutViewport.scrollHeight);
  const overflow = Math.max(0, height - aboutViewport.clientHeight);
  return overflow < parseFloat(getComputedStyle(panel).paddingBottom) - 16 ? 0 : overflow;
}

function remainingInPanel(direction) {
  const max = panelOverflow();
  const top = Math.min(max, Math.max(0, aboutViewport.scrollTop));
  return direction > 0 ? max - top : top;
}

// Ignore inertia after one tab change. A new push can start before the
// trackpad has completely stopped sending the previous gesture's tiny tail.
let gesture;
function trackGesture(delta, now) {
  const amount = Math.abs(delta);
  const direction = Math.sign(delta);
  const renewed = gesture && now - gesture.start > 320 &&
    now - gesture.lastStrong > 100 && gesture.amount <= 3 && amount > 3;
  if (!gesture || gesture.direction !== direction || now - gesture.last > 140 || renewed) {
    gesture = { direction, distance: 0, start: now, lastStrong: now };
  }
  gesture.last = now;
  gesture.amount = amount;
  if (amount > 3) gesture.lastStrong = now;
  gesture.distance += amount;
}

// A short or landscape viewport may need to scroll through the cover first.
function atFullCover() {
  return !introPending && !detailsReducedMotion.matches && window.scrollY <= 1 &&
    story.offsetHeight <= innerHeight + 2;
}

function onWheel(event) {
  if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
  const delta = event.deltaY * unit * .78;
  swipe = undefined;
  if (consumeIntroWheel()) {
    event.preventDefault();
    return;
  }

  const direction = Math.sign(delta);
  const now = performance.now();
  trackGesture(delta, now);
  if (gesture.consumed) {
    event.preventDefault();
    return;
  }

  if (direction > 0 && atFullCover()) {
    event.preventDefault();
    if (gesture.distance >= 5) {
      gesture.consumed = true;
      glideTo(detailLinks[0].section, false);
    }
    return;
  }

  const { first, last, pinned } = aboutBounds();
  let surface = document.scrollingElement;
  if (pinned) {
    // A second gesture may arrive while the last few pixels are still easing.
    if (!gesture.reading && wheelMotion?.surface === aboutViewport &&
        Math.abs(wheelMotion.target - (direction > 0 ? panelOverflow() : 0)) <= 3) {
      aboutViewport.scrollTop = wheelMotion.target;
      stopScrolling();
    }
    if (remainingInPanel(direction) > 3) {
      surface = aboutViewport;
      gesture.reading = true;
    } else if (gesture.reading || aboutLinks[activeAboutIndex + direction]) {
      event.preventDefault();
      if (!gesture.reading && gesture.distance >= 5) {
        gesture.consumed = true;
        stepAbout(direction);
      }
      return;
    }
  }

  const position = surface.scrollTop;
  const end = surface === aboutViewport ? panelOverflow() : surface.scrollHeight - surface.clientHeight;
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
  if (introPending || event.touches.length !== 1) {
    swipe = undefined;
    return;
  }
  const { clientX, clientY } = event.touches[0];
  const { first, last, pinned } = aboutBounds();
  swipe = { clientX, clientY, pinned, first, last, start: window.scrollY, cover: atFullCover() };
}, { passive: true });

window.addEventListener('touchmove', event => {
  if (!swipe || event.touches.length !== 1) return;
  const dy = swipe.clientY - event.touches[0].clientY;
  if (Math.abs(dy) <= Math.abs(swipe.clientX - event.touches[0].clientX)) return;
  if (swipe.cover && dy > 0 && event.cancelable) {
    event.preventDefault();
    if (!swipe.mode && dy >= 32) {
      swipe.mode = 'project';
      glideTo(detailLinks[0].section, false);
    }
    return;
  }
  if (!swipe.pinned) return;
  const direction = Math.sign(dy);
  if (!swipe.mode) {
    if (remainingInPanel(direction) > 3) {
      swipe.mode = aboutViewport.contains(event.target) ? 'read' : 'drag';
      swipe.scrollTop = aboutViewport.scrollTop;
    } else swipe.mode = aboutLinks[activeAboutIndex + direction] ? 'step' : 'leave';
  }
  if (swipe.mode === 'read' || swipe.mode === 'leave') return;
  if (event.cancelable) event.preventDefault();
  if (swipe.mode === 'drag') aboutViewport.scrollTop = swipe.scrollTop + dy;
  if (swipe.mode === 'step' && Math.abs(dy) >= 32 && aboutLinks[activeAboutIndex + direction]) {
    swipe.mode = 'done';
    stepAbout(direction);
  }
}, { passive: false });

function clearGesture() {
  swipe = undefined;
  gesture = undefined;
}
for (const type of ['pointerdown', 'click', 'keydown', 'popstate', 'touchcancel', 'resize']) {
  window.addEventListener(type, clearGesture, { capture: true });
}
window.addEventListener('scroll', () => {
  if (!swipe) return;
  // Stop native touch momentum at the entrance or end of a long panel.
  const { first, last, start, mode } = swipe;
  let boundary;
  if (mode === 'read' || mode === 'drag' || mode === 'step') boundary = start;
  else if (mode === 'done') boundary = first + activeAboutIndex * aboutStepLength();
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

function glideTo(target, moveFocus = true) {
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
      if (moveFocus) (target.id === 'portfolio' ? coverTitle : target).focus({ preventScroll: true });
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

// Normalize only the card list. The cover, filter controls and About keep
// their positions on the line even when a category hides most of the cards.
function readingPosition() {
  const y = window.scrollY;
  const { first, last, pinned } = aboutBounds();
  const grid = projectHeading.getBoundingClientRect().bottom + y - detailsHeader.offsetHeight;
  const projectLength = 2 * innerHeight;
  const end = document.scrollingElement.scrollHeight - document.documentElement.clientHeight;
  const total = grid + projectLength + end - first;
  let position = y;
  if (y > grid && y < first) {
    position = grid + projectLength * (y - grid) / (first - grid);
  } else if (y >= first) {
    position = grid + projectLength + y - first;
  }
  // Count reading inside tall panels too. Blend the extra distance away
  // as the main page approaches the next stop.
  if ((pinned || y > last) && aboutViewport.scrollTop > 0) {
    const max = panelOverflow();
    const step = aboutStepLength();
    const start = first + activeAboutIndex * step;
    const span = Math.min(step, end - start);
    if (max > 0) position += Math.min(1, aboutViewport.scrollTop / max) *
      Math.max(0, span - Math.abs(y - start)) * .45;
  }
  return Math.max(0, Math.min(1, position / total));
}

let progressFrame = 0;
let progressTime = 0;
let progressValue = 0;
let progressTarget = 0;

function drawProgress(now) {
  const dt = Math.min(64, Math.max(0, now - progressTime));
  progressTime = now;
  progressValue += (progressTarget - progressValue) * (1 - Math.exp(-dt / 115));
  if (detailsReducedMotion.matches || Math.abs(progressTarget - progressValue) < .0001) {
    progressValue = progressTarget;
  }
  readingProgress.style.transform = `scaleX(${progressValue})`;
  progressFrame = progressValue === progressTarget ? 0 : requestAnimationFrame(drawProgress);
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

  progressTarget = readingPosition();
  if (!progressFrame && progressValue !== progressTarget) {
    progressTime = performance.now();
    if (detailsReducedMotion.matches) drawProgress(progressTime);
    else progressFrame = requestAnimationFrame(drawProgress);
  }
}

function scheduleNavigation() {
  if (!navigationFrame) navigationFrame = requestAnimationFrame(updateNavigation);
}

aboutViewport.addEventListener('scroll', scheduleNavigation, { passive: true });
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
    }
    workReveal = revealDetails(workGrid, workReveal);
  });
}

// Give touch feedback on contact, before the browser recognizes a tap.
for (const link of document.querySelectorAll('.work-link')) {
  link.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') link.setAttribute('data-touching', '');
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    link.addEventListener(type, () => link.removeAttribute('data-touching'));
  }
}

for (const visual of document.querySelectorAll('.work-visual')) {
  const preview = visual.querySelector('.work-preview');
  function markPreviewReady() {
    visual.toggleAttribute('data-preview-ready', preview.naturalWidth > 0);
  }
  preview.addEventListener('load', markPreviewReady);
  if (preview.complete) markPreviewReady();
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
