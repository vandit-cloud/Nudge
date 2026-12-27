import type { ReactNode } from 'react'
import './globals.css'

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <aside className="bg-slate-100 p-3">Menu</aside>
        <main className="p-6">{children}</main>
      </body>
    </html>
  )
}
