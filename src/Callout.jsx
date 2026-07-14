// Annotation callout: a circle marker sitting on a feature, a connector line,
// and a spec label. `direction` places the label below the circle ('down') or
// above it ('up'). Position it with `style` (e.g. { left: '50%', top: '16%' });
// the wrapper is centered on `left` via -translate-x-1/2, so `left` is the
// horizontal point the circle aims at.
export default function Callout({ title, specs = [], direction = 'down', style }) {
  const marker = (
    <span className="relative flex h-4 w-4 items-center justify-center">
      <span className="absolute h-full w-full animate-ping rounded-full bg-[#e10600]/30" />
      <span className="h-4 w-4 rounded-full border border-white/80" />
      <span className="absolute h-1.5 w-1.5 rounded-full bg-[#e10600]" />
    </span>
  )

  const line = <span className="h-12 w-px bg-gradient-to-b from-white/70 to-white/15" />

  const label = (
    <div className="flex flex-col items-center gap-0.5 text-center">
      <span className="font-display text-sm tracking-wide whitespace-nowrap">
        {title}
      </span>
      {specs.map((s) => (
        <span
          key={s}
          className="text-[0.7rem] tracking-[0.15em] whitespace-nowrap text-white/60 uppercase"
        >
          {s}
        </span>
      ))}
    </div>
  )

  return (
    <div
      className="pointer-events-none absolute flex -translate-x-1/2 flex-col items-center gap-2"
      style={style}
    >
      {direction === 'down' ? (
        <>
          {marker}
          {line}
          {label}
        </>
      ) : (
        <>
          {label}
          {line}
          {marker}
        </>
      )}
    </div>
  )
}
