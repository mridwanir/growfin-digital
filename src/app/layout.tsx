import type { Metadata } from 'next'

import { bricolageGrotesque, dmSans } from '@/lib/fonts'
import { cn } from '@/lib/utils'

import '@/styles/globals.css'

export const metadata: Metadata = {
  description: 'Digitalisasi UMKM Indonesia secara instan dalam satu klik.',
  title: 'MeracikWeb | Platform SaaS UMKM Indonesia',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      className={cn('font-sans antialiased', dmSans.variable, bricolageGrotesque.variable)}
      lang="id"
    >
      <body>{children}</body>
    </html>
  )
}
