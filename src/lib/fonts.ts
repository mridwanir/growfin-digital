import { Bricolage_Grotesque, DM_Sans } from 'next/font/google'

import { cn } from '@/lib/utils'

export const dmSans = DM_Sans({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-sans',
})

export const bricolageGrotesque = Bricolage_Grotesque({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-heading',
})

export const rootFontClassName = cn(
  'font-sans antialiased',
  dmSans.variable,
  bricolageGrotesque.variable,
)
