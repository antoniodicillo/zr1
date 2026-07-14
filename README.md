# Corvette Showcase

Scroll-driven Corvette hero built with Vite + React + GSAP (ScrollTrigger). A
single `<video>` is driven purely via `currentTime`: a click-triggered cold
start, then scroll-scrubbed segments, auto-played beats (hood pop/close), a held
engine-spec pause, and click interactions (headlights / blinker) at the rest
frame. Segment frame ranges live in [`src/sequence.js`](src/sequence.js)
(`FRAMES`); section scroll lengths are the `h-*` classes in
[`src/Hero.jsx`](src/Hero.jsx).

## Video pipeline (IMPORTANT: all-intra for smooth scrubbing)

Scroll-scrubbing seeks the video to an arbitrary frame every scroll tick. With a
normal encode (a keyframe every ~18 frames) the browser must decode the whole
run of frames back to the nearest keyframe on every seek → skipping and lag. The
fix is an **all-intra** encode where **every frame is a keyframe**, so any frame
is an instant, dependency-free seek.

### Best: bake it into Blender (no re-encode per render)

In **Output Properties → Output → File Format: FFmpeg Video**, then in the
**Encoding** panel:

- Container: **WebM**, Video Codec: **VP9**
- Output Quality: **High Quality** (VP9's CRF-equivalent preset)
- **Keyframe Interval: `1`**  ← makes every frame a keyframe (all-intra)
- **Max B-frames: `0`**  ← B-frames aren't seekable; keep them off

Renders exported this way drop straight in — no extra step.

### Otherwise: re-encode with ffmpeg

If a clip wasn't rendered all-intra, convert it (keeps the original untouched):

```bash
ffmpeg -i vette_v2.webm -c:v libvpx-vp9 -pix_fmt yuv420p -g 1 -keyint_min 1 \
       -crf 26 -b:v 0 -cpu-used 4 -row-mt 1 -an vette_v2_seek.webm
```

Then point `VIDEO_SRC` in [`src/Hero.jsx`](src/Hero.jsx) at the `*_seek.webm`
file. Trade-off: all-intra is larger (≈2.5 MB → ≈12 MB here) — fine for a
prototype; raise `-crf` / "Output Quality" to shrink it.

> Note: the video is `yuv420p` (no alpha), so it isn't transparent — the page
> background only shows in any letterbox margins. Export RGBA from Blender if you
> ever need real transparency.

---

## React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
