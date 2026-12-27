type Item = { name: string; description: string; price: string }

const columns: { key: keyof Item; title: string }[] = [
  { key: 'name', title: 'Item' },
  { key: 'description', title: 'Description' },
  { key: 'price', title: 'Price' },
]

export function ItemsTable({ items }: { items: Item[] }) {
  return (
    <table aria-label="Items" className="w-full border-collapse text-left">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} className="border-b p-2">{column.title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.name}>
            {columns.map((column) => (
              <td key={column.key} className="border-b p-2">{item[column.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
