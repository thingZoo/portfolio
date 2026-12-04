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
const coverStop = story.querySelector('.cover-stop');
const scrollToWorks = story.querySelector('.paper-scroll');
const introControls = stage.querySelector('.intro-controls');
const introLinks = introControls.querySelectorAll('a');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let drawRequest = 0;
let width = 0;
let height = 0;
let paperHeight = 0;
let storyTop = 0;
let travel = 0;
let coverHold = 0;
let previousProgress;
let paperReady = false;
let focusCoverAfterScroll = false;
let lastScrollY = window.scrollY;
let coverPauseUntil = 0;
let skipCoverStop = true;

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
  storyTop = story.getBoundingClientRect().top + window.scrollY;
  travel = coverStop.offsetTop;
  coverHold = Math.max(0, story.offsetHeight - stage.offsetHeight - travel);
  previousProgress = undefined;
}

function coverScrollPosition() {
  const scrollY = window.scrollY;
  const coverY = storyTop + travel;
  const arriving = lastScrollY < coverY && scrollY >= coverY;
  lastScrollY = scrollY;

  if (!travel || skipCoverStop || reducedMotion.matches) return scrollY;

  const now = performance.now();
  if (scrollY < coverY) coverPauseUntil = 0;
  if (arriving) coverPauseUntil = now + 320;
  if (scrollY <= coverY || now >= coverPauseUntil) return scrollY;

  // Absorb the momentum that brought the cover into view.
  window.scrollTo({ top: coverY, behavior: 'instant' });
  lastScrollY = coverY;
  return coverY;
}

function renderLetter() {
  drawRequest = 0;
  const pastCoverTop = coverScrollPosition() - storyTop - travel;
  const readyDistance = Math.max(1, travel * .01);
  const coverIsReady = pastCoverTop >= -readyDistance;
  const hintFadeDistance = Math.max(40, height * .08);
  const hintEnd = coverHold + hintFadeDistance;
  scrollToWorks.toggleAttribute('data-visible', coverIsReady && pastCoverTop < hintEnd);
  const hintOpacity = ease(pastCoverTop, -readyDistance, 0) * (1 - ease(pastCoverTop, coverHold, hintEnd));
  scrollToWorks.style.opacity = String(hintOpacity);
  if (reducedMotion.matches || !travel) return;

  if (coverIsReady !== paperReady) {
    paperReady = coverIsReady;
    paper.inert = !coverIsReady;
  }
  if (coverIsReady && focusCoverAfterScroll) {
    focusCoverAfterScroll = false;
    coverTitle.focus({ preventScroll: true });
  }

  const p = between(pastCoverTop + travel, 0, travel);
  if (p === previousProgress) return;
  previousProgress = p;
  const mobile = width < 681;
  const boxHeight = Math.min(height * .64, width * (mobile ? 1.04 : .68));
  const boxWidth = boxHeight * 1839 / 2844;
  const boxY = (height - boxHeight) / 2;
  // Position and width of the dark opening in the mailbox artwork.
  const slotY = boxY + boxHeight * .228;
  const slotOffset = boxWidth * .0115;
  const slotEnvelopeWidth = boxWidth * .75 * .88;
  const envelopeWidth = Math.min(width * (mobile ? .83 : .485), height * 1.10);
  const emerge = ease(p, .035, .255);
  const detach = ease(p, .22, .36);
  const float = ease(p, .28, .49);
  const center = ease(p, .32, .49);
  const sink = ease(p, .66, .92);
  const hinge = mix(slotY + boxHeight * .095 * detach, (height - envelopeWidth * .5625) / 2, center)
    + height * (.14 * ease(p, .49, .66) + .64 * sink);
  const currentEnvelopeWidth = mix(slotEnvelopeWidth, envelopeWidth, float);
  const pitch = mix(mix(81, 65, emerge), 0, ease(p, .23, .49));
  const hiddenFraction = 1 - emerge;
  const hiddenLength = hiddenFraction * slotEnvelopeWidth * .5625;
  const slotShade = ease(p, .035, .13) * (1 - ease(p, .27, .45));
  const flap = ease(p, .48, .67);
  const flapAngle = Math.cos(flap * Math.PI);
  const opening = p >= .48;
  const shadowFade = ease(p, .46, .58);
  const blur = ease(p, .27, .47);
  const boxFade = 1 - ease(p, .48, .70);

  stage.style.setProperty('--mailbox-width', `${boxWidth}px`);
  stage.style.setProperty('--mailbox-y', `${boxY}px`);
  stage.style.setProperty('--envelope-width', `${currentEnvelopeWidth}px`);
  stage.style.setProperty('--stage-background', `rgb(${mix(125, 96, blur)} 16 10)`);
  stage.style.setProperty('--slot-edge', `${hiddenFraction * 100}%`);
  stage.style.setProperty('--slot-shade', String(slotShade));
  stage.style.setProperty('--shadow-offset', `${currentEnvelopeWidth * mix(.042, .034, float)}px`);
  stage.style.setProperty('--shadow-softness', `${currentEnvelopeWidth * .035}px`);
  stage.style.setProperty('--shadow-opacity', String(ease(p, .08, .21) * (1 - shadowFade) * .58));
  sharpMailbox.style.opacity = String((1 - blur) * boxFade);
  softMailbox.style.opacity = String(blur * boxFade);

  const envelopeVisibility = ease(p, .035, .105) * (1 - ease(p, .84, .955));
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

  const extract = ease(p, .60, .92);
  const startScale = (envelopeWidth / width) * .95;
  // Start behind the front pocket so the printed face is uncovered as it rises.
  const pocketDepth = envelopeWidth * .5625 * .44;
  const paperStart = (height - envelopeWidth * .5625) / 2 + height * .14 + pocketDepth;
  const paperY = mix(paperStart, 0, extract);
  const flatten = ease(p, mobile ? .76 : .73, .99);
  // Keep the original width until the lower edge can clear the opening.
  const clearScale = (hinge - paperY) / paperHeight + (1 - envelopeVisibility);
  const scale = Math.min(mix(startScale, 1, flatten), Math.max(startScale, clearScale));
  const maxPaperHeight = (hinge + envelopeWidth * .557 - paperY) / scale;
  const cut = Math.max(0, paperHeight - maxPaperHeight) * envelopeVisibility;
  paper.style.opacity = String(ease(p, .60, .67));
  paper.style.transform = `translateY(${paperY}px) scale(${scale})`;
  paper.style.clipPath = cut > .5 ? `inset(0 0 ${cut}px 0)` : 'none';
  const emptyTop = Math.max(0, paperY + paperHeight * scale - hinge);
  emptyBack.style.visibility = extract > 0 && emptyTop < pocketDepth ? 'visible' : 'hidden';
  emptyBack.style.clipPath = `inset(${emptyTop}px 0 0)`;

  const showIntro = p < .75;
  introLinks.forEach(link => {
    link.style.opacity = String(1 - ease(p, .55, .73));
    link.style.visibility = showIntro ? 'visible' : 'hidden';
  });
}

function requestDraw() {
  if (!drawRequest) drawRequest = requestAnimationFrame(renderLetter);
}

function resetMotion() {
  focusCoverAfterScroll = false;
  coverPauseUntil = 0;
  lastScrollY = window.scrollY;
  const animate = !reducedMotion.matches;
  document.documentElement.classList.toggle('with-letter-motion', animate);
  paperReady = !animate;
  paper.inert = animate;
  if (!animate) paper.removeAttribute('style');
  measure();
  renderLetter();
}

function scrollToPortfolio(event) {
  event.preventDefault();
  const top = storyTop + travel;
  const openWithMotion = event.currentTarget.classList.contains('intro-scroll')
    && event.detail > 0 && !reducedMotion.matches;
  focusCoverAfterScroll = openWithMotion;
  if (openWithMotion) {
    window.scrollTo({ top, behavior: 'smooth' });
    return;
  }

  window.scrollTo({ top, behavior: 'instant' });
  renderLetter();
  coverTitle.focus({ preventScroll: true });
}

introLinks.forEach(link => link.addEventListener('click', scrollToPortfolio));
function followAnchor() {
  skipCoverStop = true;
  coverPauseUntil = 0;
}
document.addEventListener('click', event => {
  if (event.target.closest('a[href^="#"]')) followAnchor();
}, { capture: true });
window.addEventListener('popstate', followAnchor);
for (const type of ['wheel', 'pointerdown', 'keydown']) {
  window.addEventListener(type, () => {
    focusCoverAfterScroll = false;
    skipCoverStop = false;
  }, { passive: true });
}
window.addEventListener('scroll', requestDraw, { passive: true });
window.addEventListener('resize', () => {
  measure();
  requestDraw();
});
const stageResize = new ResizeObserver(() => {
  measure();
  requestDraw();
});
stageResize.observe(stage);
reducedMotion.addEventListener('change', resetMotion);
resetMotion();
if (location.hash === '#portfolio' && !reducedMotion.matches) {
  window.addEventListener('load', () => window.scrollTo({ top: storyTop + travel, behavior: 'instant' }), { once: true });
}
