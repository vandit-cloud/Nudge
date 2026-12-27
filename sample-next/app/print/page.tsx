import { Button } from '../../components/button'

const COLUMNS: readonly [heading: string, width?: number][] = [
  ['Sr', 40],
  ['Item'],
  ['Qty', 100],
  ['Remarks', 96],
]
const lines = [['1', 'Rice', '20', ''], ['2', 'Lentils', '12', '']]

function LinesTable() {
  return (
    <table className="w-full border-collapse">
      <colgroup>
        {COLUMNS.map(([heading, width]) => <col key={heading} style={{ width }} />)}
      </colgroup>
      <thead>
        <tr>{COLUMNS.map(([heading]) => <th key={heading} className="border p-1">{heading}</th>)}</tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line[0]}>{line.map((text, i) => <td key={i} className="border p-1">{text}</td>)}</tr>
        ))}
        <tr>
          <td colSpan={2} className="border p-1">Subtotal</td>
          <td className="border p-1">32</td>
          <td className="border p-1" />
        </tr>
      </tbody>
    </table>
  )
}

function TotalsTable() {
  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col style={{ width: '20%' }} />
        <col />
      </colgroup>
      <thead><tr><th className="border p-1">Unit</th><th className="border p-1">Total</th></tr></thead>
      <tbody><tr><td className="border p-1">KG</td><td className="border p-1">32</td></tr></tbody>
    </table>
  )
}

export default function PrintPage() {
  return (
    <div className="print-sheet space-y-4 print:p-[10mm]">
      <style>{`@media print { @page { size: A4; margin: 0; } aside { display: none !important; } main { padding: 0 !important; } }`}</style>
      <p className="hidden lg:block">Wide screens only</p>
      <Button>Print</Button>
      <LinesTable />
      <TotalsTable />
    </div>
  )
}
