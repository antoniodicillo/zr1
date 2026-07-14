import { useRef, useState } from 'react'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  FRAMES,
  f2t,
  buildHeroFade,
  buildRevealCar,
  buildPushback,
  buildToHood,
  buildHoodPop,
  buildEnginePause,
  buildHoodClose,
  buildToHeadlights,
  buildRest,
  buildWheels,
  buildWheelCallouts,
  playHeadlights,
  playBlinker,
} from './sequence'
import Callout from './Callout'

gsap.registerPlugin(ScrollTrigger)

// ---- Easy-to-edit content + asset paths -------------------------------------
// All-intra re-encode (every frame is a keyframe) so scroll-scrubbing can seek
// to any frame instantly. Best: set "Keyframe Interval = 1" in Blender's output
// encoding so renders are already all-intra (see README). Otherwise regenerate:
//   ffmpeg -i vette_v2.webm -c:v libvpx-vp9 -pix_fmt yuv420p -g 1 -keyint_min 1 \
//          -crf 26 -b:v 0 -cpu-used 4 -row-mt 1 -an vette_v2_seek.webm
const VIDEO_SRC = '/video/vette_v2_seek.webm'
const AUDIO_SRC = '/sounds/vette_cold.mp3'
const HEADING = 'Meet Your Next Track Killer'

// Engine callout (segment 5) — circle sits over the engine, points down to the
// specs. Tweak `style` to reposition once you eyeball it against the render.
const ENGINE_CALLOUT = {
  title: 'LT4 6.2L Supercharged V8',
  specs: ['755 hp', '715 lb-ft', '0–60 in 2.8s'],
  direction: 'down',
  style: { left: '50%', top: '16%' },
}

// Wheel callouts (segment 8) — C7 ZR1 brakes + wheels/tyres. Circles sit on the
// features (label above), reposition via each `style`.
const WHEEL_CALLOUTS = [
  {
    title: 'Brembo Carbon-Ceramic',
    specs: ['15.5-in front rotors', '6-piston calipers'],
    direction: 'up',
    style: { left: '38%', top: '46%' },
  },
  {
    title: 'Forged Aluminum Wheels',
    specs: ['Michelin Pilot Sport Cup 2', '285/30ZR19 · 335/25ZR20'],
    direction: 'up',
    style: { left: '66%', top: '52%' },
  },
]
// -----------------------------------------------------------------------------

export default function Hero() {
  const rootRef = useRef(null)
  const videoRef = useRef(null)
  const audioRef = useRef(null)
  const hintRef = useRef(null)
  const heroOverlayRef = useRef(null)
  const headingRef = useRef(null)
  const headingBarRef = useRef(null)
  const chevronRef = useRef(null)
  const engineTextRef = useRef(null)
  const wheelsOverlayRef = useRef(null)
  const rafRef = useRef(0)
  const safetyRef = useRef(0)

  // Scroll spacer sections (invisible — they only supply scroll distance).
  const heroSecRef = useRef(null)
  const revealCarSecRef = useRef(null)
  const pushbackSecRef = useRef(null)
  const toHoodSecRef = useRef(null)
  const hoodSecRef = useRef(null)
  const engineSecRef = useRef(null)
  const hoodCloseSecRef = useRef(null)
  const toHeadlightsSecRef = useRef(null)
  const restSecRef = useRef(null)
  const wheelsSecRef = useRef(null)
  const wheelsRestSecRef = useRef(null)

  // Smooth quickTo setters for the cursor-following hint.
  const xTo = useRef(null)
  const yTo = useRef(null)

  // Headlight toggle state kept in a ref so clicks read fresh state without
  // re-subscribing handlers. Starts on (rest frame 160 has the lights lit).
  const headlightsOnRef = useRef(true)

  const [started, setStarted] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [sequenceReady, setSequenceReady] = useState(false)
  const [interactive, setInteractive] = useState(false)

  /*
   * ── SEGMENT 1: COLD START (video/audio sync — the browser-autoplay bit) ──
   *
   * The blacked-out car (frame 0) is visible immediately. The first click fires
   * video.play() + audio.play() together from t=0 so the crank audio and the
   * headlight snap stay frame-aligned (and it satisfies autoplay-with-sound,
   * being inside a user gesture). We then STOP at frame 61 — the video no longer
   * "ends" here, it's just the first slice of the one continuous clip — hand off
   * to the scroll sequence, and unlock page scroll.
   */
  // Pause on the handoff frame and reveal the tagline. Best-effort: scroll is
  // already unlocked at click time, so a stalled/blocked video can't trap us.
  const revealTagline = () => {
    const v = videoRef.current
    if (v && !v.paused) {
      v.pause()
      if (v.currentTime > f2t(FRAMES.coldStartEnd)) {
        v.currentTime = f2t(FRAMES.coldStartEnd)
      }
    }
    cancelAnimationFrame(rafRef.current)
    clearTimeout(safetyRef.current)
    setRevealed(true)

    // Build the scroll sequence only NOW, with the video parked on frame 31.
    // The first scrub is fromTo(currentTime: frame 31 …); building it earlier
    // would snap the video to 31 on init and skip the cold-start playback.
    document.body.style.overflow = '' // unlock scroll
    setSequenceReady(true)
  }

  const watchColdStart = () => {
    const v = videoRef.current
    if (!v) return
    if (v.currentTime >= f2t(FRAMES.coldStartEnd) || v.ended) {
      revealTagline()
      return
    }
    rafRef.current = requestAnimationFrame(watchColdStart)
  }

  const handleStart = () => {
    if (started) return
    const video = videoRef.current
    const audio = audioRef.current
    if (!video) return

    setStarted(true)

    // Don't seek before play(): on a fresh start currentTime is already 0, and
    // a pending seek is exactly what makes play() reject.
    if (audio) audio.play().catch(() => {})
    const playPromise = video.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {})
    }

    // Reveal the tagline when the intro slice ends (safety net guarantees it).
    rafRef.current = requestAnimationFrame(watchColdStart)
    safetyRef.current = setTimeout(revealTagline, 4000)
  }

  // Move the hint toward the cursor (smoothed), offset so it trails the pointer.
  const handleMouseMove = (e) => {
    if (started) return
    xTo.current?.(e.clientX + 16)
    yTo.current?.(e.clientY + 8)
  }

  // Mount: lock scroll until the cold start finishes, prime the hint follow and
  // the (hidden) engine text. Cleanup restores scroll + cancels the RAF watcher.
  useGSAP(
    () => {
      document.body.style.overflow = 'hidden'

      if (hintRef.current) {
        xTo.current = gsap.quickTo(hintRef.current, 'x', {
          duration: 0.5,
          ease: 'power3',
        })
        yTo.current = gsap.quickTo(hintRef.current, 'y', {
          duration: 0.5,
          ease: 'power3',
        })
      }
      gsap.set([engineTextRef.current, wheelsOverlayRef.current], {
        autoAlpha: 0,
        y: 20,
      })

      return () => {
        document.body.style.overflow = ''
        cancelAnimationFrame(rafRef.current)
        clearTimeout(safetyRef.current)
      }
    },
    { scope: rootRef },
  )

  // Cold-start reveal: red-bar wipe of the tagline once the intro slice ends.
  useGSAP(
    () => {
      if (!revealed) return

      const tl = gsap.timeline({ defaults: { ease: 'power3.inOut' } })

      // Headlights on now: lift the page brightness a touch and keep it there.
      tl.to(
        rootRef.current,
        { backgroundColor: '#0A0A0A', duration: 1, ease: 'power2.out' },
        0,
      )

      const wipe = (bar, text, at) => {
        const line = gsap
          .timeline()
          .set(bar, { scaleX: 0, transformOrigin: 'left center' })
          .to(bar, { scaleX: 1, duration: 0.4 }) // cover
          .set(text, { opacity: 1 }) // swap text in behind the bar
          .set(bar, { transformOrigin: 'right center' })
          .to(bar, { scaleX: 0, duration: 0.4 }) // uncover
        tl.add(line, at)
      }

      wipe(headingBarRef.current, headingRef.current, 0)

      tl.fromTo(
        chevronRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.4, ease: 'power2.out' },
        '>-0.1',
      ).to(chevronRef.current, {
        y: 10,
        duration: 0.8,
        ease: 'power1.inOut',
        repeat: -1,
        yoyo: true,
      })
    },
    { scope: rootRef, dependencies: [revealed] },
  )

  // Build the whole scroll sequence once the cold start has handed off.
  useGSAP(
    () => {
      if (!sequenceReady) return

      const fadeOverlay = (el) => (show) =>
        gsap.to(el, {
          autoAlpha: show ? 1 : 0,
          y: show ? 0 : 20,
          duration: 0.6,
          ease: 'power2.out',
          overwrite: true,
        })
      const showEngineText = fadeOverlay(engineTextRef.current)
      const showWheelSpecs = fadeOverlay(wheelsOverlayRef.current)

      const ctx = {
        video: videoRef.current,
        heroOverlay: heroOverlayRef.current,
        chevron: chevronRef.current,
        showEngineText,
        showWheelSpecs,
        setInteractive,
        sections: {
          hero: heroSecRef.current,
          revealCar: revealCarSecRef.current,
          pushback: pushbackSecRef.current,
          toHood: toHoodSecRef.current,
          hoodPop: hoodSecRef.current,
          engine: engineSecRef.current,
          hoodClose: hoodCloseSecRef.current,
          toHeadlights: toHeadlightsSecRef.current,
          rest: restSecRef.current,
          wheels: wheelsSecRef.current,
          wheelsRest: wheelsRestSecRef.current,
        },
      }

      // Each segment owns its own trigger so ranges can be tuned in isolation.
      buildHeroFade(ctx)
      buildRevealCar(ctx) //     31 → 61   scrub
      buildPushback(ctx) //      61 → 71   scrub
      buildToHood(ctx) //        71 → 101  scrub
      buildHoodPop(ctx) //       101 → 115 auto-play once
      buildEnginePause(ctx) //   115       held + specs
      buildHoodClose(ctx) //     115 → 130 auto-play once
      buildToHeadlights(ctx) //  130 → 160 scrub
      buildRest(ctx) //          160       rest + interactions
      buildWheels(ctx) //        208 → 228 scrub
      buildWheelCallouts(ctx) // brake + wheel callouts over the wheels segment

      ScrollTrigger.refresh()

      // refresh() sets every scrub tween's progress to 0, which snaps
      // currentTime to that segment's `from` frame — the last one wins and
      // jumps us mid-sequence. Re-assert the cold-start rest frame; the scrubs
      // won't move it again until the user actually scrolls.
      gsap.set(videoRef.current, { currentTime: f2t(FRAMES.coldStartEnd) })
    },
    { scope: rootRef, dependencies: [sequenceReady] },
  )

  // ---- Click interactions (segment 7, active only while parked at rest) ----
  const onHeadlights = (e) => {
    e.stopPropagation()
    if (!interactive) return
    headlightsOnRef.current = !headlightsOnRef.current
    playHeadlights(videoRef.current, headlightsOnRef.current)
  }

  const onBlinker = (e) => {
    e.stopPropagation()
    if (!interactive) return
    playBlinker(videoRef.current)
  }

  return (
    <div
      ref={rootRef}
      onClick={handleStart}
      onMouseMove={handleMouseMove}
      className={`relative w-full bg-[#050505] text-white ${
        started ? '' : 'cursor-none select-none'
      }`}
    >
      {/* Fixed stage: the single video that drives the entire sequence. */}
      <div className="fixed inset-0 z-0 flex items-center justify-center bg-[#050505]">
        <video
          ref={videoRef}
          src={VIDEO_SRC}
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-cover"
        />
        <audio ref={audioRef} src={AUDIO_SRC} preload="auto" />
      </div>

      {/* Cursor-following start hint. */}
      <span
        ref={hintRef}
        className={`pointer-events-none fixed top-0 left-0 z-30 text-xs tracking-[0.35em] text-white/70 uppercase transition-opacity duration-500 ${
          started ? 'opacity-0' : 'opacity-100'
        }`}
      >
        Click to start
      </span>

      {/* Cold-start tagline (segment 1 payoff), lower-left, red-wipe reveal. */}
      <div
        ref={heroOverlayRef}
        className="pointer-events-none fixed inset-0 z-20 flex flex-col items-start justify-end gap-4 pr-6 pb-28 pl-[6vw] text-left"
      >
        <span className="relative inline-block overflow-hidden">
          <h1
            ref={headingRef}
            className="font-display m-0 text-[clamp(2.5rem,6vw,5rem)] leading-none tracking-tight opacity-0 [text-shadow:0_2px_30px_rgba(0,0,0,0.6)]"
          >
            {HEADING}
          </h1>
          <span
            ref={headingBarRef}
            className="absolute inset-0 origin-left scale-x-0 bg-[#e10600]"
          />
        </span>
      </div>

      {/* Scroll-down cue. */}
      <div
        ref={chevronRef}
        className="pointer-events-none fixed bottom-8 left-1/2 z-20 -ml-4 text-white/80 opacity-0"
      >
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
          <path
            d="M6 9l6 6 6-6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Engine callout (segment 5) — GSAP-faded via showEngineText. */}
      <div ref={engineTextRef} className="pointer-events-none fixed inset-0 z-20">
        <Callout {...ENGINE_CALLOUT} />
      </div>

      {/* Wheel callouts (segment 8) — GSAP-faded via showWheelSpecs. */}
      <div ref={wheelsOverlayRef} className="pointer-events-none fixed inset-0 z-20">
        {WHEEL_CALLOUTS.map((c) => (
          <Callout key={c.title} {...c} />
        ))}
      </div>

      {/* Interaction UI (segment 7) — visible/clickable only while at rest. */}
      <div
        className={`fixed bottom-10 left-1/2 z-30 flex -translate-x-1/2 gap-4 transition-opacity duration-500 ${
          interactive ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={onHeadlights}
          className="rounded-full border border-white/25 bg-white/5 px-5 py-2 text-xs tracking-[0.2em] text-white/80 uppercase backdrop-blur-sm transition hover:border-white/60 hover:text-white"
        >
          Headlights
        </button>
        <button
          type="button"
          onClick={onBlinker}
          className="rounded-full border border-white/25 bg-white/5 px-5 py-2 text-xs tracking-[0.2em] text-white/80 uppercase backdrop-blur-sm transition hover:border-white/60 hover:text-white"
        >
          Blinker
        </button>
      </div>

      {/* ---- Scroll spacer sections: invisible, they only create scroll length.
             Heights are the tuning knobs for how long each phase lasts. ---- */}
      <section ref={heroSecRef} className="h-screen" />
      <section ref={revealCarSecRef} className="h-[160vh]" />
      <section ref={pushbackSecRef} className="h-screen" />
      <section ref={toHoodSecRef} className="h-[160vh]" />
      {/* Short: just enough hold for the pop, so we don't dwell on frame 115
          before the engine specs section fades in. */}
      <section ref={hoodSecRef} className="h-[50vh]" />
      <section ref={engineSecRef} className="h-screen" />
      <section ref={hoodCloseSecRef} className="h-[50vh]" />
      <section ref={toHeadlightsSecRef} className="h-[160vh]" />
      <section ref={restSecRef} className="h-screen" />
      <section ref={wheelsSecRef} className="h-[160vh]" />
      {/* Trailing spacer: gives the (otherwise last) wheels scrub the room to
          reach 'bottom top' and complete to frame 228; then holds that frame.
          Doubles as the trigger for the wheel callouts (wheels fully framed). */}
      <section ref={wheelsRestSecRef} className="h-screen" />
    </div>
  )
}
