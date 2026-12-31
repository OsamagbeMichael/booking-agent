import { ImageResponse } from 'next/og'
import { mass, strand, STRANDS, thickness, toneOf } from '@/lib/hair'
import { CLOSES, OPENS, salon } from '@/lib/salon'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Three chairs drawn as long locks of hair. One has a gap where a client cancelled.'

type Row = [name: string, from: number, to: number]
const chairs: Row[][] = [[['Asha', OPENS, 690], ['Leo Fontaine', 700, CLOSES]], [['Priya', OPENS, 625], ['Tom', 775, CLOSES]], [['Simone', OPENS, 780], ['Ada', 790, CLOSES]]]
const lock = (visits: Row[], seed: number) => visits.map(([name, from, to]) => {
  const [dark, light] = toneOf(name)
  return `<path d="${mass(from, to, seed, 38)}" fill="${dark}"/>${Array.from({ length: STRANDS }, (_, i) => `<path d="${strand(i, from, to, seed, 38)}" fill="none" stroke="${(i * 7) % 5 < 2 ? light : dark}" stroke-width="${thickness(i)}"/>`).join('')}`
}).join('')
const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="630" viewBox="0 0 330 400" preserveAspectRatio="xMidYMin slice">${chairs.map((c, i) => `<g transform="translate(${i * 110 + 10} -20)">${lock(c, i * 2.1)}</g>`).join('')}</svg>`

/** The picture shown when someone shares the link. */
export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', background: '#cfe0eb', color: '#13202c', paddingLeft: 64, gap: 40 }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 560 }}>
        <div style={{ fontSize: 80, lineHeight: 1.02, letterSpacing: -3 }}>A client cancels. Who gets the chair?</div>
        <div style={{ fontSize: 32, marginTop: 28, color: '#3b4f5f' }}>{`${salon.name}, a booking agent demo`}</div>
      </div>
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img src={`data:image/svg+xml;base64,${Buffer.from(picture).toString('base64')}`} width={520} height={630} />
    </div>,
    size,
  )
}
