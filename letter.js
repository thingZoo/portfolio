'use strict';

const story = document.querySelector('.letter-story');
const stage = story.querySelector('.letter-stage');
const mailbox = stage.querySelector('.mailbox');
const sharpMailbox = mailbox.querySelector('.mailbox-sharp');
const softMailbox = mailbox.querySelector('.mailbox-soft');
const envelope = stage.querySelector('.envelope');
const foreground = stage.querySelector('.envelope-foreground');
const closed = envelope.querySelector('.closed-envelope');
const back = envelope.querySelector('.envelope-back');
const emptyBack = envelope.querySelector('.envelope-empty');
const innerFlap = envelope.querySelector('.open-flap');
const outerFlap = foreground.querySelector('.closed-flap');
const paper = stage.querySelector('.letter-paper');
const coverTitle = document.getElementById('hero-title');
const introControls = stage.querySelector('.intro-controls');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// A reload replays the intro. A shared section URL still opens its destination.
if (performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(null, '', location.href.split('#')[0]);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

let introPending = !reducedMotion.matches && (!location.hash || location.hash === '#top');
let animationFrame = 0;
let stageResize;
let width, height, paperHeight;
let lastIntroWheel = -Infinity;
const introDuration = 4850;

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

function between(progress, start, end) {
  return Math.max(0, Math.min(1, (progress - start) / (end - start)));
}

function ease(progress, start, end) {
  const t = between(progress, start, end);
  return t * t * (3 - 2 * t);
}

function measure() {
  width = stage.clientWidth;
  height = introControls.clientHeight;
  paperHeight = paper.offsetHeight;
}

// Use time rather than wheel distance so the flap and the paper have separate beats.
function renderLetter(ms) {
  const mobile = width < 681;
  const boxHeight = Math.min(height * .64, width * (mobile ? 1.04 : .68));
  const boxWidth = boxHeight * 1839 / 2844;
  const boxY = (height - boxHeight) / 2;
  // Position and width of the dark opening in the mailbox artwork.
  const slotY = boxY + boxHeight * .228;
  const slotOffset = boxWidth * .0115;
  const slotEnvelopeWidth = boxWidth * .75 * .88;
  const envelopeWidth = Math.min(width * (mobile ? .83 : .485), height * 1.10);
  const emerge = ease(ms, 0, 750);
  const detach = ease(ms, 550, 1040);
  const float = ease(ms, 700, 1810);
  const center = ease(ms, 720, 1710);
  const centerY = (height - envelopeWidth * .5625) / 2;
  const openY = centerY + Math.min(height * .14, envelopeWidth * .18);
  const hinge = mix(slotY + boxHeight * .095 * detach, centerY, center)
    + (openY - centerY) * ease(ms, 1710, 2460)
    + (height - openY) * ease(ms, 3370, 4310);
  const currentEnvelopeWidth = mix(slotEnvelopeWidth, envelopeWidth, float);
  const pitch = mix(mix(81, 65, emerge), 0, ease(ms, 560, 1590));
  const hiddenFraction = 1 - emerge;
  const hiddenLength = hiddenFraction * slotEnvelopeWidth * .5625;
  const slotShade = ease(ms, 0, 300) * (1 - ease(ms, 660, 1280));
  const flap = between(ms, 1830, 2590);
  const flapAngle = Math.cos(flap * Math.PI);
  const opening = ms >= 1830;
  const shadowFade = ease(ms, 1700, 2340);
  const blur = ease(ms, 650, 1510);
  const boxFade = 1 - ease(ms, 1420, 2110);

  stage.style.setProperty('--mailbox-width', `${boxWidth}px`);
  stage.style.setProperty('--mailbox-y', `${boxY}px`);
  stage.style.setProperty('--envelope-width', `${currentEnvelopeWidth}px`);
  stage.style.setProperty('--stage-background', `rgb(${mix(125, 96, blur)} 16 10)`);
  stage.style.setProperty('--slot-edge', `${hiddenFraction * 100}%`);
  stage.style.setProperty('--slot-shade', String(slotShade));
  stage.style.setProperty('--shadow-offset', `${currentEnvelopeWidth * mix(.042, .034, float)}px`);
  stage.style.setProperty('--shadow-softness', `${currentEnvelopeWidth * .035}px`);
  stage.style.setProperty('--shadow-opacity', String(ease(ms, 150, 540) * (1 - shadowFade) * .58));
  sharpMailbox.style.opacity = String((1 - blur) * boxFade);
  softMailbox.style.opacity = String(blur * boxFade);

  const envelopeVisibility = ease(ms, 0, 200) * (1 - ease(ms, 3820, 4290));
  const slotX = slotOffset * (1 - float);
  const perspective = currentEnvelopeWidth * 4.75;
  // The clipped edge stays at the slot as more of the envelope slides out.
  const envelopeTransform = `translate(${slotX}px, ${hinge}px) perspective(${perspective}px) rotateX(${pitch}deg) translateY(${-hiddenLength}px)`;
  envelope.style.transform = envelopeTransform;
  foreground.style.transform = envelopeTransform;
  envelope.style.opacity = String(envelopeVisibility);
  foreground.style.opacity = opening ? String(envelopeVisibility) : '0';
  closed.style.visibility = opening ? 'hidden' : 'visible';
  closed.style.clipPath = hiddenFraction > 0 ? `inset(${hiddenFraction * 100}% 0 0)` : 'none';
  back.style.visibility = opening ? 'visible' : 'hidden';
  outerFlap.style.transform = `scaleY(${Math.max(0, flapAngle)})`;
  innerFlap.style.transform = `scaleY(${Math.max(0, -flapAngle)})`;

  // Show a corner, pause, then let the pocket slide away before enlarging the cover.
  const peek = ease(ms, 2730, 3420);
  const lift = ease(ms, 3500, 4340);
  const flatten = ease(ms, mobile ? 4020 : 3890, introDuration);
  const pocketDepth = envelopeWidth * .5625 * .44;
  const tilt = -3 * peek * (1 - lift);
  const startScale = Math.min(envelopeWidth * (mobile ? .86 : .91) / width, height * .73 / paperHeight);
  const scale = mix(startScale, 1, flatten);
  const centeredY = Math.max(0, (height - paperHeight * scale) / 2);
  const paperY = mix(openY + pocketDepth - peek * envelopeWidth * .42, centeredY, lift);
  const maxPaperHeight = (hinge + envelopeWidth * .53 - paperY) / scale;
  const cut = Math.max(0, paperHeight - maxPaperHeight) * envelopeVisibility;
  paper.style.opacity = String(ease(ms, 2650, 2900));
  paper.style.transform = `translateY(${paperY}px) rotate(${tilt}deg) scale(${scale})`;
  paper.style.clipPath = cut > .5 ? `inset(0 0 ${cut}px 0)` : 'none';
  const emptyTop = Math.max(0, paperY + paperHeight * scale - hinge);
  emptyBack.style.visibility = peek > 0 && emptyTop < pocketDepth ? 'visible' : 'hidden';
  emptyBack.style.clipPath = `inset(${emptyTop}px 0 0)`;
  introControls.style.opacity = String(1 - ease(ms, 3900, 4340));
}

function finishIntro(focus = false) {
  if (!introPending) return;
  introPending = false;
  cancelAnimationFrame(animationFrame);
  stageResize.disconnect();
  document.documentElement.classList.remove('with-letter-motion');
  paper.removeAttribute('style');
  paper.inert = false;
  if (focus) coverTitle.focus({ preventScroll: true });
}

function openLetter(keyboard = false) {
  if (!introPending || animationFrame) return;
  const start = performance.now();
  introControls.querySelector('.intro-scroll').style.visibility = 'hidden';
  function play(now) {
    if (now - start >= introDuration) return finishIntro(keyboard);
    renderLetter(Math.max(0, now - start));
    animationFrame = requestAnimationFrame(play);
  }
  animationFrame = requestAnimationFrame(play);
}

function consumeIntroWheel(delta) {
  const now = performance.now();
  if (!introPending && now - lastIntroWheel > 200) return false;
  lastIntroWheel = now;
  if (delta > 0) openLetter();
  return true;
}

if (introPending) {
  document.documentElement.classList.add('with-letter-motion');
  paper.inert = true;
  measure();
  renderLetter(0);
  stageResize = new ResizeObserver(() => {
    measure();
    if (!animationFrame) renderLetter(0);
  });
  stageResize.observe(stage);
  introControls.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    if (link.classList.contains('intro-skip')) finishIntro(event.detail === 0);
    else openLetter(event.detail === 0);
  });
  window.addEventListener('keydown', event => {
    if (!introPending || event.metaKey || event.altKey || event.ctrlKey) return;
    if (['ArrowDown', 'PageDown', ' '].includes(event.key)) {
      event.preventDefault();
      openLetter(true);
    }
    if (event.key === 'Escape') finishIntro(true);
  });
  let touchY;
  stage.addEventListener('touchstart', event => {
    touchY = event.touches[0].clientY;
  }, { passive: true });
  stage.addEventListener('touchmove', event => {
    if (introPending && event.touches.length === 1 && touchY - event.touches[0].clientY > 12) openLetter();
  }, { passive: true });
  // Direct navigation, including the skip link, must never replay the mailbox.
  window.addEventListener('scroll', () => {
    if (window.scrollY > 1) finishIntro();
  }, { passive: true });
  reducedMotion.addEventListener('change', () => finishIntro(), { once: true });
}
