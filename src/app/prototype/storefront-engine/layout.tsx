import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { Bricolage_Grotesque, DM_Sans } from 'next/font/google'

import { cn } from '@/lib/utils'

import './prototype-tokens.css'

const dmSans = DM_Sans({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-sans',
})

const bricolageGrotesque = Bricolage_Grotesque({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-heading',
})

export const metadata: Metadata = {
  description: 'Throwaway prototype exploring the Roast Craft storefront engine (Ticket #57).',
  title: 'Prototype · Storefront Engine (#57) | MeracikWeb',
}

export default function StorefrontEnginePrototypeLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        dmSans.variable,
        bricolageGrotesque.variable,
        'min-h-screen bg-[#F7F8FB] font-sans text-[#111418] antialiased',
      )}
      data-prototype-light-scope="true"
    >
      {children}
    </div>
  )
}
