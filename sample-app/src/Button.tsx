import type { ReactNode } from 'react'

export function Button({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button className="rounded bg-slate-800 px-4 py-2 text-white" onClick={onClick}>
      {children}
    </button>
  )
}
