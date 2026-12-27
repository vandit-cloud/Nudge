import { useState } from 'react'
import { Button } from './Button'
import { ItemsTable } from './ItemsTable'

const items = [
  { name: 'Desk lamp', description: 'Adjustable arm with a warm light', price: '1,450' },
  { name: 'Notebook', description: 'Lined, 200 pages, hard cover', price: '320' },
  { name: 'Office chair', description: 'Mesh back and height control', price: '7,900' },
]

export function App() {
  const [message, setMessage] = useState('Nothing pressed')
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">Shop items</h1>
      <input aria-label="Search items" placeholder="Search" className="w-64 rounded border p-2" />
      <ItemsTable items={items} />
      <div className="flex gap-3">
        <Button onClick={() => setMessage('Saved')}>Save</Button>
        <Button onClick={() => setMessage('Exported')}>Export</Button>
        <Button onClick={() => setMessage('Deleted')}>Delete all</Button>
      </div>
      <p id="message">{message}</p>
    </main>
  )
}
