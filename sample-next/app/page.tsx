import { Button } from '../components/button'
import { Table, TableCell, TableHead } from '../components/table'

function StockList() {
  return (
    <Table>
      <thead>
        <tr>
          <TableHead>Item</TableHead>
          <TableHead>Place</TableHead>
        </tr>
      </thead>
      <tbody>
        <tr>
          <TableCell>Rice</TableCell>
          <TableCell>Store A</TableCell>
        </tr>
      </tbody>
    </Table>
  )
}

export default function Page() {
  return (
    <div className="space-y-4">
      <StockList />
      <Button>Print</Button>
      <Button>Save</Button>
    </div>
  )
}
