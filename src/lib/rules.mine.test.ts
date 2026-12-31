import { expect, it } from 'vitest'
import { newDay } from './events'
import { minutesFilled } from './rules'

const gap = { chair: 'mira', start: 540, end: 630 } // Carole's 9:00 to 10:30
it('counts a booked visit inside the gap', () => expect(minutesFilled(gap, newDay().visits)).toBe(90))
it('ignores other chairs and other times', () => expect(minutesFilled({ ...gap, chair: 'jun' }, newDay().visits)).toBe(0))
it('ignores held visits', () => expect(minutesFilled(gap, newDay().visits.map((v) => ({ ...v, state: 'held' as const })))).toBe(0))
it('adds two visits together', () => expect(minutesFilled({ chair: 'theo', start: 570, end: 705 }, newDay().visits)).toBe(135))
