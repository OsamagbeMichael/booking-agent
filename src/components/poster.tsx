import { CUT, dyes, fallen, lock, outline, tall, wide, type Drawn, type Shape } from '@/lib/head'

const words = {
  wide: { size: 270, x: 34, lines: [['Somebody', 290, 1360], ['cancelled', 545, 1360]] },
  tall: { size: 132, x: 12, lines: [['Some', 128, 350], ['body', 244, 326], ['can', 360, 232], ['celled', 476, 366]] },
} as const

function Words({ of }: { of: keyof typeof words }) {
  const { size, x, lines } = words[of]
  return <g fontSize={size} className="fill-pink font-display">{lines.map(([t, y, long]) => <text key={t} x={x} y={y} textLength={long} lengthAdjust="spacingAndGlyphs">{t}</text>)}</g>
}

function Lock({ drawn, dye, thick }: { drawn: Drawn; dye: readonly [string, string]; thick: number }) {
  return (
    <>
      <path d={drawn.body} fill={dye[0]} />
      {drawn.strands.map((s, i) => <path key={i} d={s.d} fill="none" stroke={dye[s.light ? 1 : 0]} strokeWidth={thick * (s.light ? 1.35 : 1)} strokeLinecap="round" />)}
    </>
  )
}

/** Hair, with the headline woven through it: two locks pass in front of the letters and two pass behind. */
function Head({ of, shape, thick }: { of: keyof typeof words; shape: Shape; thick: number }) {
  const locks = dyes.map((_, i) => lock(shape, i)), gone = fallen(shape), id = `weave-${of}`
  return (
    <>
      <clipPath id={id}>{[1, 3].map((i) => <path key={i} d={outline(shape, i)} />)}</clipPath>
      {locks.map((l, i) => <Lock key={i} drawn={l} dye={dyes[i]} thick={thick} />)}
      <g clipPath={`url(#${id})`}><Words of={of} /></g>
      <g className="cut-off"><Lock drawn={gone} dye={dyes[CUT]} thick={thick} /></g>
    </>
  )
}

/** Drawn around the pivot at 0,0, so each blade can turn on it. */
function Scissors({ at }: { at: string }) {
  const half = (d: string, handle: string, ring: number, side: string) => (
    <g className={side}><path d={d} fill="var(--color-cream)" /><path d={handle} stroke="var(--color-cream)" strokeWidth={19} strokeLinecap="round" /><ellipse cx={173} cy={ring} rx={50} ry={33} fill="none" stroke="var(--color-cream)" strokeWidth={19} /></g>
  )
  return <g transform={at}>{half('M0 0L-172 -40L-160 -19Z', 'M0 0L128 25', 46, 'blade-a')}{half('M0 0L-172 44L-158 20Z', 'M0 0L126 -32', -54, 'blade-b')}<circle r={9} className="fill-cape" /></g>
}

/** The first screen: the problem, as big as it feels to the salon. */
export function Poster({ children, cutting }: { children: React.ReactNode; cutting: boolean }) {
  return (
    <div className={`poster ${cutting ? 'cutting' : ''}`}>
      <h1 className="sr-only">Somebody cancelled</h1>
      <svg aria-hidden viewBox="0 0 1440 900" preserveAspectRatio="xMidYMin slice" className="absolute inset-0 hidden size-full md:block">
        <Words of="wide" />
        <path d="M560 900C590 700 760 620 900 590L1090 590C1240 620 1400 700 1440 900Z" className="fill-cape" />
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${930 + i * 17} 600Q${820 + i * 46} 720 ${640 + i * 92} 900`} fill="none" stroke="#6d0a24" strokeWidth={5} />)}
        <Head of="wide" shape={wide} thick={3.6} />
        <Scissors at="translate(1172 560)" />
      </svg>
      <svg aria-hidden viewBox="0 0 390 600" className="block w-full md:hidden">
        <Words of="tall" />
        <path d="M0 600C40 545 150 520 220 508L316 508C350 516 380 530 390 540V600Z" className="fill-cape" />
        <Head of="tall" shape={tall} thick={1.7} />
        <Scissors at="translate(318 404) scale(.32)" />
      </svg>
      <div className="poster-words">{children}</div>
    </div>
  )
}
