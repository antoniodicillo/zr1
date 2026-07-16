import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// The whole showcase is ONE continuous 30fps webm (437 frames). Everything is
// authored in frame numbers so ranges are trivial to retune; f2t() converts a
// frame to the video.currentTime (seconds) that shows it.
export const FPS = 30
export const f2t = (frame) => frame / FPS

// Cold start: click-triggered, plays 0 → 31, NOT scroll-linked.
export const COLD_START_END = 31

// Blinker: click interaction at the headlight rest frame, plays once.
export const BLINKER = [165, 207]

/*
 * THE SEQUENCE, declaratively. Scroll sections are generated from this list in
 * order, and so are their ScrollTriggers — so adding a beat is a one-line edit
 * here, nothing else.
 *
 *   kind: 'scrub' → frames map 1:1 onto this section's scroll progress.
 *   kind: 'hold'  → park on `frame`; optionally fade a `callout` in while here.
 *   kind: 'hero'  → the cold-start tagline section (fades out as you scroll off).
 *
 *   height → how much scroll that beat gets. THE pacing knob: bigger = slower.
 *
 * Every video beat is a scrub or a hold — nothing is on a timer. That's
 * deliberate: a timed beat fights the scrollbar, breaks in reverse, and can be
 * skipped by a fast scroll. A scrub makes the frame a pure function of scroll,
 * so it's inherently reversible and un-skippable.
 */
export const SEGMENTS = [
  { id: 'hero', kind: 'hero', height: '100vh' },

  // --- Exterior: reveal → hood → engine ---
  { id: 'revealCar', kind: 'scrub', frames: [31, 61], height: '160vh' },
  { id: 'pushback', kind: 'scrub', frames: [61, 71], height: '100vh' },
  { id: 'toHood', kind: 'scrub', frames: [71, 101], height: '160vh' },
  // Ends exactly on 115 — the engine hold's frame. Every scrub leading into a
  // hold must end ON that hold's frame, or you get a jump when it snaps.
  { id: 'hoodOpen', kind: 'scrub', frames: [101, 115], height: '100vh' },
  { id: 'engine', kind: 'hold', frame: 115, callout: 'engine', height: '100vh' },
  { id: 'hoodClose', kind: 'scrub', frames: [115, 130], height: '100vh' },

  // --- Headlights (blinker is a click interaction here, frames 165–207) ---
  { id: 'toHeadlights', kind: 'scrub', frames: [130, 160], height: '160vh' },
  // `cut` — see seekInstant(). Frames 161–207 are the headlight toggle and the
  // blinker: click-only animations that must NEVER be swept through by scroll.
  // So the 160 ↔ 208 boundary is a hard cut in both directions.
  {
    id: 'headlights',
    kind: 'hold',
    frame: 160,
    callout: 'headlights',
    interactive: true,
    cut: true,
    height: '100vh',
  },

  // --- Wheels ---
  { id: 'wheels', kind: 'scrub', frames: [208, 228], cut: true, height: '160vh' },
  { id: 'wheelsRest', kind: 'hold', frame: 228, callout: 'wheels', height: '100vh' },

  // --- Rear: tail lamps, spoiler, exhaust ---
  { id: 'toRear', kind: 'scrub', frames: [228, 257], height: '160vh' },
  { id: 'rear', kind: 'hold', frame: 257, callout: 'rear', height: '100vh' },

  // --- Into the cabin ---
  { id: 'toDoor', kind: 'scrub', frames: [257, 285], height: '160vh' },
  { id: 'doorOpen', kind: 'scrub', frames: [285, 297], height: '100vh' },
  { id: 'toSeats', kind: 'scrub', frames: [297, 328], height: '160vh' },
  { id: 'seats', kind: 'hold', frame: 328, callout: 'seats', height: '100vh' },

  // --- Interior details ---
  { id: 'toSteering', kind: 'scrub', frames: [328, 354], height: '140vh' },
  { id: 'steering', kind: 'hold', frame: 354, callout: 'steering', height: '100vh' },
  { id: 'toCluster', kind: 'scrub', frames: [354, 364], height: '100vh' },
  { id: 'cluster', kind: 'hold', frame: 364, callout: 'cluster', height: '100vh' },
  { id: 'toMultimedia', kind: 'scrub', frames: [364, 374], height: '100vh' },
  {
    id: 'multimedia',
    kind: 'hold',
    frame: 374,
    callout: 'multimedia',
    height: '100vh',
  },
  { id: 'toTransmission', kind: 'scrub', frames: [374, 384], height: '100vh' },
  {
    id: 'transmission',
    kind: 'hold',
    frame: 384,
    callout: 'transmission',
    height: '100vh',
  },
  { id: 'toSound', kind: 'scrub', frames: [384, 400], height: '120vh' },
  { id: 'sound', kind: 'hold', frame: 400, callout: 'sound', height: '100vh' },

  // --- Exit the car + end ---
  { id: 'exit', kind: 'scrub', frames: [400, 437], height: '160vh' },
  // Trailing hold: also gives the `exit` scrub the room to complete to 437
  // (a scrub ending at 'bottom top' needs content after it to fully run).
  { id: 'end', kind: 'hold', frame: 437, height: '100vh' },
]

/* ---- THE SINGLE WRITER for video.currentTime -------------------------------
 * Everything that moves the playhead goes through here. Scrubs retarget it every
 * scroll tick, holds retarget it once, the blinker drives it frame by frame.
 * ONE writer means nothing can fight — which is what used to make the holds
 * visibly shift (a still-settling scrub tween clobbering the hold's set).
 *
 * SEEK_EASE is the ONE snappiness knob:
 *   1    = instant, perfectly 1:1 with the scrollbar (snappiest)
 *   0.3  = noticeably smoothed / trailing
 * It's the fraction of the remaining distance covered each frame.
 */
const SEEK_EASE = 1
let videoEl = null
let targetTime = 0
let ticking = false

function tick() {
  if (!videoEl) return
  const cur = videoEl.currentTime
  const diff = targetTime - cur
  if (Math.abs(diff) < 0.0005) return // idle: don't seek needlessly
  videoEl.currentTime = cur + diff * SEEK_EASE
}

function initSeek(video) {
  videoEl = video
  targetTime = video.currentTime
  if (!ticking) {
    gsap.ticker.add(tick)
    ticking = true
  }
}

// Smoothed: ease the playhead onto `time` (instant when SEEK_EASE is 1).
function seek(time) {
  targetTime = time
}

/*
 * Hard cut: jump with NO interpolation. Required across a DISCONTINUITY — where
 * the frames between two segments must never be shown. The one we have is
 * headlights (160) → wheels (208): easing across that gap sweeps the playhead
 * straight through frames 165–207, which ARE the blinker animation, so the turn
 * signal plays itself as you scroll past. Segments marked `cut: true` snap.
 */
function seekInstant(time) {
  targetTime = time
  if (videoEl) videoEl.currentTime = time
}

// Maps a section's scroll progress linearly onto a frame range, every tick.
function buildScrub(ctx, seg, section, [fromFrame, toFrame]) {
  return ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    // Entering across a discontinuity: snap to this segment's near edge rather
    // than easing into it from the previous segment's frame.
    onEnter: () => seg.cut && seekInstant(f2t(fromFrame)),
    onEnterBack: () => seg.cut && seekInstant(f2t(toFrame)),
    onUpdate: (self) =>
      seek(f2t(fromFrame + (toFrame - fromFrame) * self.progress)),
  })
}

// Park on a single frame and (optionally) fade its callout in while we're here.
// Symmetric on enter/leave in both directions, so reverse scrolling just works.
function buildHold(ctx, seg, section) {
  const enter = () => {
    if (seg.cut) seekInstant(f2t(seg.frame))
    else seek(f2t(seg.frame))
    if (seg.callout) ctx.showCallout(seg.callout, true)
    if (seg.interactive) ctx.setInteractive(true)
  }
  const leave = () => {
    if (seg.callout) ctx.showCallout(seg.callout, false)
    if (seg.interactive) {
      ctx.setInteractive(false)
      killInteraction() // don't let a running blinker fight the next scrub
    }
  }
  return ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    onEnter: enter,
    onEnterBack: enter,
    onLeave: leave,
    onLeaveBack: leave,
  })
}

// Fade the cold-start tagline + chevron out as the user scrolls off the hero.
function buildHeroFade(ctx, section) {
  return gsap.to([ctx.heroOverlay, ctx.chevron], {
    autoAlpha: 0,
    ease: 'none',
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
    },
  })
}

// Build every segment's trigger from SEGMENTS, in order.
export function buildSequence(ctx) {
  initSeek(ctx.video)

  SEGMENTS.forEach((seg) => {
    const section = ctx.sections[seg.id]
    if (!section) return

    if (seg.kind === 'scrub') buildScrub(ctx, seg, section, seg.frames)
    else if (seg.kind === 'hold') buildHold(ctx, seg, section)
    else if (seg.kind === 'hero') buildHeroFade(ctx, section)
  })
}

/* ---- Click interactions (scroll-independent; only live at an interactive hold)
 * Drives currentTime over a baked-in range so the paused video "plays" that
 * snippet. We track the live tween and kill only IT before starting another
 * (targeted — a blanket `overwrite: true` would kill the scroll-scrub tweens
 * and permanently break those segments).
 */
let interactionTween = null

function killInteraction() {
  interactionTween?.kill()
  interactionTween = null
}

/*
 * Blinker: play frames 165 → 207 once at natural speed (no loop).
 *
 * It drives the SAME single writer as everything else — tweening a proxy frame
 * and pushing it through seekInstant. Writing video.currentTime directly here
 * would fight the ticker, which would just drag the playhead back to the hold's
 * target frame mid-blink.
 *
 * On finish we snap back to the headlights rest frame. 207 (signal finished)
 * and 160 look identical, so the cut is invisible — but it leaves the playhead
 * in a clean state, so scrolling away afterwards can't sweep back through the
 * blink frames in reverse.
 */
export function playBlinker() {
  killInteraction()
  const [from, to] = BLINKER
  const rest = SEGMENTS.find((s) => s.id === 'headlights').frame
  const proxy = { frame: from }

  interactionTween = gsap.to(proxy, {
    frame: to,
    duration: (to - from) / FPS,
    ease: 'none',
    onUpdate: () => seekInstant(f2t(proxy.frame)),
    onComplete: () => seekInstant(f2t(rest)),
  })
  return interactionTween
}
