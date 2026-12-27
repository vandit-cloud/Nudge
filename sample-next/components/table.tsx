import type { ComponentProps } from 'react'

export const Table = (props: ComponentProps<'table'>) => <table className="w-full text-left" {...props} />
export function TableHead(props: ComponentProps<'th'>) {
  return <th className="border-b p-2" {...props} />
}
export function TableCell(props: ComponentProps<'td'>) {
  return <td className="border-b p-2" {...props} />
}
