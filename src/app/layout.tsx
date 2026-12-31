import type { Metadata } from 'next'
import { Shrikhand, Ysabeau_Office } from 'next/font/google'
import './globals.css'

const ysabeau = Ysabeau_Office({ subsets: ['latin', 'latin-ext'], variable: '--font-ysabeau' })
const shrikhand = Shrikhand({ subsets: ['latin', 'latin-ext'], weight: '400', variable: '--font-shrikhand' })

export const metadata: Metadata = {
  title: 'Quarter Past: a booking agent demo',
  description: 'A client cancels. An AI agent works out who could come instead, and the salon owner says yes once. A demo with an invented salon.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-CA" className={`${ysabeau.variable} ${shrikhand.variable}`}><body>{children}</body></html>
}
