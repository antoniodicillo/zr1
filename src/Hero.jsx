import { useRef, useState } from 'react'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  SEGMENTS,
  COLD_START_END,
  f2t,
  buildSequence,
  playBlinker,
} from './sequence'
import Callout from './Callout'

gsap.registerPlugin(ScrollTrigger)

// ---- Assets ----------------------------------------------------------------
// Rendered from Blender with "Keyframe Interval = 1" (all-intra: every frame is
// a keyframe), which is what makes scroll-scrubbing seek instantly. See README.
const VIDEO_SRC = '/video/0001-0437.webm'
const AUDIO_SRC = '/sounds/vette_cold.mp3'
const HEADING = 'Meet Your Next Track Killer'

/* ---- Callout content ------------------------------------------------------
 * Keyed by the `callout` id on a SEGMENTS hold. A value can be one callout or
 * an array of them. `style` is the position of the circle marker — these are
 * eyeballed, so nudge left/top against the render. `stats` renders big numbers
 * with small captions (`primary` = the hero number); `specs` renders quiet
 * uppercase lines.
 */
const CALLOUTS = {
  engine: {
    title: 'LT4 6.2L Supercharged V8',
    stats: [
      { value: '755', unit: 'hp', label: 'Power', primary: true },
      { value: '2.8', unit: 's', label: '0–60 mph' },
      { value: '715', unit: 'lb-ft', label: 'Torque' },
    ],
    direction: 'down',
    style: { left: '50%', top: '50%' },
  },
  headlights: {
    title: 'HID Projector Headlamps',
    specs: ['LED daytime running lamps', 'Integrated LED turn signals'],
    direction: 'up',
    style: { left: '25%', top: '40%' },
  },
  wheels: [
    {
      title: 'Brembo Carbon-Ceramic',
      specs: ['15.5-in front rotors', '6-piston calipers'],
      direction: 'up',
      style: { left: '60%', top: '34%' },
    },
    {
      title: 'Forged Aluminum Wheels',
      specs: ['Michelin Pilot Sport Cup 2', '285/30ZR19 · 335/25ZR20'],
      direction: 'up',
      style: { left: '47%', top: '46%' },
    },
  ],
  rear: [
    {
      title: 'Adjustable High Wing',
      specs: ['ZTK Track Package', 'Up to 950 lb of downforce'],
      direction: 'down',
      style: { left: '50%', top: '18%' },
    },
    {
      title: 'Quad-Outlet Exhaust',
      specs: ['LED tail lamps', 'Active exhaust'],
      direction: 'up',
      style: { left: '50%', top: '72%' },
    },
  ],
  seats: {
    title: 'Competition Sport Seats',
    specs: ['Carbon-fiber reinforced frame', 'Napa leather & sueded microfiber'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
  steering: {
    title: 'Flat-Bottom Steering Wheel',
    specs: ['Suede-wrapped rim', 'Magnesium paddle shifters'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
  cluster: {
    title: '8-in Digital Cluster',
    specs: ['Tour, Sport & Track layouts', 'Performance Data Recorder'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
  multimedia: {
    title: '8-in MyLink Touchscreen',
    specs: ['Apple CarPlay & Android Auto', 'Navigation & performance apps'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
  transmission: {
    title: '7-Speed Manual',
    specs: ['Active Rev Match', 'Electronic parking brake'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
  sound: {
    title: 'Bose Performance Series',
    specs: ['10 speakers', 'Custom-tuned for the C7 cabin'],
    direction: 'down',
    style: { left: '50%', top: '20%' },
  },
}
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
  const rafRef = useRef(0)
  const safetyRef = useRef(0)

  // Scroll sections and callout overlays, keyed by segment / callout id.
  const sectionRefs = useRef({})
  const calloutRefs = useRef({})

  // Smooth quickTo setters for the cursor-following hint.
  const xTo = useRef(null)
  const yTo = useRef(null)

  const [started, setStarted] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [sequenceReady, setSequenceReady] = useState(false)
  const [interactive, setInteractive] = useState(false)

  /*
   * ── COLD START (the browser-autoplay bit) ──
   * The dark car (frame 0) is visible immediately. The first click fires
   * video.play() + audio.play() together from t=0 so the crank audio and the
   * headlight snap stay frame-aligned (and it satisfies autoplay-with-sound,
   * being inside a user gesture). We stop at frame 31 — the clip doesn't "end"
   * there, it's just the first slice — then hand off to the scroll sequence.
   */
  const revealTagline = () => {
    const v = videoRef.current
    if (v && !v.paused) {
      v.pause()
      if (v.currentTime > f2t(COLD_START_END)) {
        v.currentTime = f2t(COLD_START_END)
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
    if (v.currentTime >= f2t(COLD_START_END) || v.ended) {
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

  // Mount: lock scroll until the cold start finishes, prime the hint follow, and
  // hide every callout overlay.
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
      gsap.set(Object.values(calloutRefs.current), { autoAlpha: 0, y: 20 })

      return () => {
        document.body.style.overflow = ''
        cancelAnimationFrame(rafRef.current)
        clearTimeout(safetyRef.current)
      }
    },
    { scope: rootRef },
  )

  // Cold-start reveal: white-bar wipe of the tagline once the intro slice ends.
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

      const bar = headingBarRef.current
      const text = headingRef.current
      tl.add(
        gsap
          .timeline()
          .set(bar, { scaleX: 0, transformOrigin: 'left center' })
          .to(bar, { scaleX: 1, duration: 0.4 }) // cover
          .set(text, { opacity: 1 }) // swap text in behind the bar
          .set(bar, { transformOrigin: 'right center' })
          .to(bar, { scaleX: 0, duration: 0.4 }), // uncover
        0,
      )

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

      const showCallout = (id, show) =>
        gsap.to(calloutRefs.current[id], {
          autoAlpha: show ? 1 : 0,
          y: show ? 0 : 20,
          duration: 0.6,
          ease: 'power2.out',
          overwrite: true,
        })

      buildSequence({
        video: videoRef.current,
        heroOverlay: heroOverlayRef.current,
        chevron: chevronRef.current,
        sections: sectionRefs.current,
        showCallout,
        setInteractive,
      })

      ScrollTrigger.refresh()

      // refresh() sets every scrub tween's progress to 0, which snaps
      // currentTime to that segment's `from` frame — the last one wins and
      // jumps us mid-sequence. Re-assert the cold-start rest frame; the scrubs
      // won't move it again until the user actually scrolls.
      gsap.set(videoRef.current, { currentTime: f2t(COLD_START_END) })
    },
    { scope: rootRef, dependencies: [sequenceReady] },
  )

  const onBlinker = (e) => {
    e.stopPropagation()
    if (!interactive) return
    playBlinker()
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

      {/* Cold-start tagline, lower-left, white-bar wipe reveal. */}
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
            className="absolute inset-0 origin-left scale-x-0 bg-white"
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

      {/* One overlay per callout, faded in/out by its segment's hold. */}
      {Object.entries(CALLOUTS).map(([id, cfg]) => (
        <div
          key={id}
          ref={(el) => {
            calloutRefs.current[id] = el
          }}
          className="pointer-events-none fixed inset-0 z-20"
        >
          {(Array.isArray(cfg) ? cfg : [cfg]).map((c) => (
            <Callout key={c.title} {...c} />
          ))}
        </div>
      ))}

      {/* Interaction UI — visible/clickable only at an interactive hold. */}
      <div
        className={`fixed bottom-10 left-1/2 z-30 flex -translate-x-1/2 gap-4 transition-opacity duration-500 ${
          interactive ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={onBlinker}
          className="rounded-full border border-white/25 bg-white/5 px-5 py-2 text-xs tracking-[0.2em] text-white/80 uppercase backdrop-blur-sm transition hover:border-white/60 hover:text-white"
        >
          Blinker
        </button>
      </div>

      {/* Scroll sections: invisible, they only create scroll length. Generated
          from SEGMENTS — each one's `height` is that beat's pacing knob. */}
      {SEGMENTS.map((seg) => (
        <section
          key={seg.id}
          ref={(el) => {
            sectionRefs.current[seg.id] = el
          }}
          style={{ height: seg.height }}
        />
      ))}
    </div>
  )
}
