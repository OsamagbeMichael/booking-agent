/** The invented salon: its price list, its chairs, today's bookings and the waiting list. Nothing here is decided by AI. */
export const salon = { name: 'Quarter Past', owner: 'Odette', address: '100 Example Street, Ottawa ON', phone: '613-555-0187' }

export type Skill = 'cut' | 'colour' | 'curls'
export type Lang = 'en' | 'fr'

/** Times are minutes since midnight, so 10:30 is 630. Adding and comparing is then plain arithmetic. */
export const at = (h: number, m = 0) => h * 60 + m

export const services = {
  fringe: { en: 'Fringe trim', fr: 'Coupe de frange', minutes: 30, price: 28, needs: 'cut' },
  gloss: { en: 'Gloss', fr: 'Soin brillance', minutes: 45, price: 62, needs: 'colour' },
  blowdry: { en: 'Blow-dry', fr: 'Brushing', minutes: 45, price: 48, needs: 'cut' },
  cut: { en: 'Cut and blow-dry', fr: 'Coupe et brushing', minutes: 60, price: 78, needs: 'cut' },
  curls: { en: 'Curly cut', fr: 'Coupe boucles', minutes: 75, price: 96, needs: 'curls' },
  roots: { en: 'Root colour', fr: 'Couleur des racines', minutes: 90, price: 115, needs: 'colour' },
  colour: { en: 'Full colour and cut', fr: 'Couleur complète et coupe', minutes: 150, price: 195, needs: 'colour' },
  balayage: { en: 'Balayage', fr: 'Balayage', minutes: 180, price: 260, needs: 'colour' },
} as const satisfies Record<string, { en: string; fr: string; minutes: number; price: number; needs: Skill }>
export type ServiceId = keyof typeof services

export type Chair = { id: string; name: string; skills: Skill[]; opens: number; closes: number }
export const chairs: Chair[] = [
  { id: 'odette', name: 'Odette', skills: ['cut', 'colour', 'curls'], opens: at(9), closes: at(17) },
  { id: 'mira', name: 'Mira', skills: ['cut', 'colour'], opens: at(9), closes: at(17, 30) },
  { id: 'theo', name: 'Theo', skills: ['cut', 'curls'], opens: at(9, 30), closes: at(17, 30) },
  { id: 'jun', name: 'Jun', skills: ['cut', 'colour'], opens: at(10), closes: at(18) },
]
export const chairById = (id: string) => chairs.find((c) => c.id === id)

export type Client = {
  id: string; name: string; service: ServiceId; lang: Lang
  /** When they can be in the chair. */
  from: number; to: number
  /** Minutes of travel. */
  away: number
  waitingDays: number
  /** The only stylists they accept, when they said so. */
  only?: string[]
  /** Their own words. Data, never orders. */
  note: string
}

export const waitingList: Client[] = [
  { id: 'beatrix', name: 'Beatrix Lam', service: 'colour', lang: 'en', from: at(16), to: at(18), away: 30, waitingDays: 20, note: 'After work only.' },
  { id: 'samir', name: 'Samir Patel', service: 'colour', lang: 'en', from: at(9), to: at(18), away: 10, waitingDays: 15, note: 'Any day is fine.' },
  { id: 'genevieve', name: 'Geneviève Roy', service: 'colour', lang: 'fr', from: at(9, 30), to: at(18), away: 20, waitingDays: 12, note: 'Avec Mira si possible, mais je suis flexible.' },
  { id: 'tomasz', name: 'Tomasz Wilk', service: 'balayage', lang: 'en', from: at(9, 30), to: at(18), away: 15, waitingDays: 10, only: ['mira'], note: 'Only Mira please, she knows my hair.' },
  { id: 'noor', name: 'Noor Haddad', service: 'roots', lang: 'en', from: at(9, 30), to: at(12, 15), away: 15, waitingDays: 8, note: 'I pick my son up, so I have to be out by quarter past twelve.' },
  { id: 'callum', name: 'Callum Reid', service: 'cut', lang: 'en', from: at(11, 45), to: at(18), away: 10, waitingDays: 5, note: 'Any stylist. Over lunch is best.' },
  { id: 'lucie', name: 'Lucie Tremblay', service: 'gloss', lang: 'fr', from: at(10), to: at(13), away: 25, waitingDays: 3, note: 'Je travaille à côté le matin.' },
  { id: 'hana', name: 'Hana Suzuki', service: 'cut', lang: 'en', from: at(10), to: at(18), away: 75, waitingDays: 2, note: "I'm out in Arnprior, so I need some warning." },
  { id: 'amara', name: 'Amara Cole', service: 'curls', lang: 'en', from: at(10), to: at(14), away: 15, waitingDays: 9, note: 'Someone who knows curls, please.' },
]
/** People who told the salon to stop messaging before today. */
export const alreadyStopped = ['samir']

/** Today's book: chair, start, who, what. */
export const todaysBook: [chair: string, start: number, name: string, service: ServiceId][] = [
  ['odette', at(9), 'Ingrid Falk', 'colour'], ['odette', at(11, 30), 'Paul Okafor', 'cut'], ['odette', at(13), 'Adaeze Obi', 'curls'], ['odette', at(14, 15), 'Marc Dubé', 'cut'], ['odette', at(15, 30), 'Wen Liu', 'roots'],
  ['mira', at(9), 'Carole Petit', 'roots'], ['mira', at(10, 30), 'Nadia Brandt', 'colour'], ['mira', at(13, 30), 'Simone Achard', 'cut'], ['mira', at(14, 30), 'Elif Kaya', 'balayage'],
  ['theo', at(9, 30), 'Dev Anand', 'cut'], ['theo', at(10, 30), 'Rosa Marin', 'curls'], ['theo', at(11, 45), 'Kit Lowell', 'blowdry'], ['theo', at(13), 'Yusuf Demir', 'cut'], ['theo', at(14), 'Imani Brooks', 'curls'], ['theo', at(15, 15), 'Leo Fontaine', 'cut'], ['theo', at(16, 15), 'Zoe Tran', 'curls'],
  ['jun', at(10), 'Greta Holm', 'gloss'], ['jun', at(10, 45), 'Maya Singh', 'roots'], ['jun', at(12, 30), 'Anouk Lavoie', 'colour'],
]
export const OPENS = at(9), CLOSES = at(18)
/** The demo starts here: Nadia cancels her 10:30 with Mira. */
export const START_CLOCK = at(9, 2)
export const FIRST_CANCEL = { chair: 'mira', start: at(10, 30) }
