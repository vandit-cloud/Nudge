'use client'
import type { ComponentProps } from 'react'

export function Button(props: ComponentProps<'button'>) {
  const Comp = 'button'
  return <Comp {...props} className="rounded bg-slate-800 px-4 py-2 text-white print:hidden" />
}
