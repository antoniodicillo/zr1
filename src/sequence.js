import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// The whole showcase is ONE continuous 30fps webm. Everything is authored in
// frame numbers so ranges are trivial to retune; f2t() converts a frame to the
// video.currentTime (seconds) that shows it.
export const FPS = 30
export const f2t = (frame) => frame / FPS

export const FRAMES = {
  coldStartEnd: 31, //          seg — cold start (click-triggered, not scrolled)
  revealCar: [31, 61], //       scrub — scroll to reveal the car
  pushback: [61, 71], //        scrub — color shift + camera pushback
  toHood: [71, 101], //         scrub — scroll to the hood
  hoodPop: [101, 114], //       static — hood pop, auto-play once (ignores scroll)
  engineHold: 115, //           held — show engine specs + text
  hoodClose: [115, 130], //     static — hood close, auto-play once (ignores scroll)
  toHeadlights: [130, 160], //  scrub — scroll to headlights
  rest: 160, //                 headlight showcase rest frame
  headlight: [160, 164], //     click toggle: 160 = on, 164 = off
  blinker: [165, 207], //       click: turn-signal blink, plays once
  wheels: [208, 228], //        scrub — scroll to wheels (brief said 202; aligned
  //                            to the blinker's end for a continuous handoff)
}

/*
 * Shared scrub helper — the heart of every scroll-linked segment. Maps a spacer
 * section's scroll progress linearly onto a currentTime range. ease:none keeps
 * it 1:1 with scroll; scrub:true ties the playhead to the scrollbar.
 */
export function scrubToFrames(video, section, [fromFrame, toFrame]) {
  return gsap.fromTo(
    video,
    { currentTime: f2t(fromFrame) },
    {
      currentTime: f2t(toFrame),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    },
  )
}

/*
 * Auto-play helper for the "static" beats (hood pop / hood close). They play on
 * a fixed timer and IGNORE scroll position while running, but are symmetric:
 *   - scroll DOWN into the section → play forward  (from → to)  via onEnter
 *   - scroll UP back into it       → play reverse  (to → from)  via onEnterBack
 * Leaving either edge kills the beat's own tween so the neighbouring scrub
 * segment takes over cleanly. Endpoints line up by design (e.g. toHood ends on
 * 101 = hoodPop's from), so currentTime stays continuous across the handoff.
 *
 * NOTE: no `overwrite: true` anywhere — that would kill the scroll-scrub tweens
 * too. We only ever kill THIS beat's own tracked tween (targeted).
 */
function autoPlaySegment(video, section, [fromFrame, toFrame], opts = {}) {
  let tween = null
  const run = (target, cb) => {
    tween?.kill()
    cb?.()
    tween = gsap.to(video, {
      currentTime: f2t(target),
      duration: opts.duration ?? 0.5,
      ease: opts.ease ?? 'power2.out',
    })
  }
  return ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    onEnter: () => run(toFrame, opts.onForward), //     scroll down → forward
    onEnterBack: () => run(fromFrame, opts.onReverse), // scroll up   → reverse
    onLeave: () => tween?.kill(), //     next scrub takes over
    onLeaveBack: () => tween?.kill(), // previous scrub takes over
  })
}

// --- Scroll-scrubbed segments ---
export const buildRevealCar = (ctx) =>
  scrubToFrames(ctx.video, ctx.sections.revealCar, FRAMES.revealCar)

export const buildPushback = (ctx) =>
  scrubToFrames(ctx.video, ctx.sections.pushback, FRAMES.pushback)

export const buildToHood = (ctx) =>
  scrubToFrames(ctx.video, ctx.sections.toHood, FRAMES.toHood)

export const buildToHeadlights = (ctx) =>
  scrubToFrames(ctx.video, ctx.sections.toHeadlights, FRAMES.toHeadlights)

export const buildWheels = (ctx) =>
  scrubToFrames(ctx.video, ctx.sections.wheels, FRAMES.wheels)

// Fade the brake + wheel callouts in only once the wheels are fully framed
// (frame 228). The wheels scrub finishes exactly as the trailing rest spacer
// enters, so we trigger on that spacer; hide again if the user scrolls back up.
export const buildWheelCallouts = (ctx) =>
  ScrollTrigger.create({
    trigger: ctx.sections.wheelsRest,
    start: 'top top',
    end: 'bottom top',
    onEnter: () => ctx.showWheelSpecs(true),
    onEnterBack: () => ctx.showWheelSpecs(true),
    onLeaveBack: () => ctx.showWheelSpecs(false),
  })

// --- Static auto-play beats ---
export const buildHoodPop = (ctx) =>
  autoPlaySegment(ctx.video, ctx.sections.hoodPop, FRAMES.hoodPop)

export const buildHoodClose = (ctx) =>
  autoPlaySegment(ctx.video, ctx.sections.hoodClose, FRAMES.hoodClose, {
    onForward: () => ctx.showEngineText(false), // closing → hide specs
    onReverse: () => ctx.showEngineText(true), //  re-opening → show specs
  })

// --- Held pause: hold on frame 115 and fade the engine spec text in. Frame
// stays put until the user scrolls past this spacer ("scroll again to continue")
// because nothing here maps scroll → currentTime.
export function buildEnginePause(ctx) {
  const hold = () => {
    gsap.set(ctx.video, { currentTime: f2t(FRAMES.engineHold) })
    ctx.showEngineText(true)
  }
  return ScrollTrigger.create({
    trigger: ctx.sections.engine,
    start: 'top top',
    end: 'bottom top',
    onEnter: hold,
    onEnterBack: hold,
    onLeave: () => ctx.showEngineText(false),
    onLeaveBack: () => ctx.showEngineText(false),
  })
}

// --- Rest frame: park on 160 and enable the click interactions only while the
// user is here, so they can't fight scrubbing.
export function buildRest(ctx) {
  return ScrollTrigger.create({
    trigger: ctx.sections.rest,
    start: 'top top',
    end: 'bottom top',
    onEnter: () => {
      gsap.set(ctx.video, { currentTime: f2t(FRAMES.rest) })
      ctx.setInteractive(true)
    },
    onEnterBack: () => ctx.setInteractive(true),
    // Kill any in-flight interaction so it can't fight the neighbouring scrubs.
    onLeave: () => {
      ctx.setInteractive(false)
      killInteraction()
    },
    onLeaveBack: () => {
      ctx.setInteractive(false)
      killInteraction()
    },
  })
}

// --- Fade the cold-start tagline + chevron out as the user scrolls off the hero.
export function buildHeroFade(ctx) {
  return gsap.to([ctx.heroOverlay, ctx.chevron], {
    autoAlpha: 0,
    ease: 'none',
    scrollTrigger: {
      trigger: ctx.sections.hero,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
    },
  })
}

/* ---- Click interactions (scroll-independent; only fired while at rest) ----
 * Each drives currentTime over a baked-in range so the paused video "plays"
 * that snippet. We track the live interaction tween and kill only IT before
 * starting another (targeted — never touches the scroll-scrub tweens).
 */
let interactionTween = null

function killInteraction() {
  interactionTween?.kill()
  interactionTween = null
}

// Headlights: on → rest frame (160), off → frame 164.
export function playHeadlights(video, on) {
  killInteraction()
  const [onFrame, offFrame] = FRAMES.headlight
  const span = Math.abs(offFrame - onFrame)
  interactionTween = gsap.to(video, {
    currentTime: f2t(on ? onFrame : offFrame),
    duration: span / FPS,
    ease: 'power1.out',
  })
  return interactionTween
}

// Blinker: play the blinker range once at natural speed (no loop).
export function playBlinker(video) {
  killInteraction()
  const [from, to] = FRAMES.blinker
  interactionTween = gsap
    .timeline()
    .set(video, { currentTime: f2t(from) })
    .to(video, { currentTime: f2t(to), duration: (to - from) / FPS, ease: 'none' })
  return interactionTween
}
