// Annotation callout: a circle marker sitting on a feature, a connector line,
// and a label. `direction` places the label below the circle ('down') or above
// it ('up'). Position it with `style` (e.g. { left: '50%', top: '16%' }); the
// wrapper is centered on `left` via -translate-x-1/2, so `left` is the
// horizontal point the circle aims at.
//
// Two label styles, use either or both:
//   specs: ['15.5-in rotors', ...]        → quiet uppercase lines
//   stats: [{ value, unit, label, primary }] → big numbers w/ small captions,
//          `primary: true` makes that one the hero stat (larger + red accent).
export default function Callout({
  title,
  specs = [],
  stats = [],
  direction = 'down',
  style,
}) {
  const marker = (
    <span className="relative flex h-4 w-4 items-center justify-center">
      <span className="bg-accent/30 absolute h-full w-full animate-ping rounded-full" />
      <span className="h-4 w-4 rounded-full border border-white/80" />
      <span className="bg-accent absolute h-1.5 w-1.5 rounded-full" />
    </span>
  )

  const line = (
    <span className="h-12 w-px bg-linear-to-b from-white/70 to-white/15" />
  )

  const label = (
    <div className="flex flex-col items-center gap-1 text-center">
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

      {stats.length > 0 && (
        <div className="mt-2 flex items-end gap-6">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col items-center gap-1">
              <span
                className={`font-display leading-none whitespace-nowrap ${
                  s.primary ? 'text-accent text-4xl' : 'text-2xl text-white'
                }`}
              >
                {s.value}
                <span className="font-sans ml-0.5 text-xs text-white/50">
                  {s.unit}
                </span>
              </span>
              <span className="text-[0.6rem] tracking-[0.2em] whitespace-nowrap text-white/50 uppercase">
                {s.label}
              </span>
            </div>
          ))}
        </div>
      )}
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
