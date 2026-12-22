import { Fragment, useState } from 'react'
import { Download } from 'lucide-react'
import { mainCurrency } from '../../lib/dashboardMetrics'
import { toDay } from '../../lib/invoices'
import { buildSalesReport, formatReportDay, formatReportMoney } from '../../lib/salesReport'
import { exportSalesReportPdf } from '../../lib/salesReportPdf'
import { adminPrimaryButtonClass } from '../../lib/ui'
import { useBilling } from '../../lib/useBilling'
import { BillingError, BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { SelectInput, TextInput } from '../components/billing/FormParts'
import type { Currency } from '../../types'

const columns = [
    { label: 'Date' },
    { label: 'Number' },
    { label: 'Customer' },
    { label: 'Description' },
    { label: 'Quantity', align: 'right' },
    { label: 'Sales price', align: 'right' },
    { label: 'Amount', align: 'right' },
    { label: 'Balance', align: 'right' },
] as const

const numberClass = `${cellClass} text-right whitespace-nowrap tabular-nums`

const startOfMonth = () => {
    const now = new Date()
    return toDay(new Date(now.getFullYear(), now.getMonth(), 1))
}

export const AdminReports = () => {
    const { billing, error } = useBilling()
    const [from, setFrom] = useState(startOfMonth)
    const [to, setTo] = useState(() => toDay(new Date()))
    const [chosenCurrency, setChosenCurrency] = useState<Currency | null>(null)

    const invoices = billing?.invoices ?? []
    const currency = chosenCurrency ?? mainCurrency(invoices)
    const report = buildSalesReport(invoices, { from, to, currency })
    const money = (amount: number) => formatReportMoney(amount, currency)
    const isBackwards = from > to

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Reports</h1>
                    <p className="mt-1 text-sm text-admin-body">
                        Sales by product or service, before tax. Void invoices are left out.
                    </p>
                </div>
                <button
                    type="button"
                    disabled={report.groups.length === 0}
                    onClick={() => void exportSalesReportPdf(report)}
                    className={adminPrimaryButtonClass}
                >
                    <Download size={16} aria-hidden="true" />
                    Download PDF
                </button>
            </div>

            <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
                <TextInput id="report-from" label="From" type="date" value={from} onChange={setFrom} />
                <TextInput id="report-to" label="To" type="date" value={to} onChange={setTo} />
                <SelectInput
                    id="report-currency"
                    label="Currency"
                    value={currency}
                    onChange={(value) => setChosenCurrency(value as Currency)}
                    options={[
                        { value: 'LKR', label: 'LKR' },
                        { value: 'USD', label: 'USD' },
                    ]}
                />
            </div>

            {error && <BillingError />}
            {!error && !billing && <BillingLoading />}
            {billing && (
                <BillingTable
                    label="Sales by product or service"
                    columns={[...columns]}
                    isEmpty={report.groups.length === 0}
                    emptyText={isBackwards ? 'The From date is after the To date.' : 'No sales in this period.'}
                >
                    {report.groups.map((group) => (
                        <Fragment key={group.name}>
                            <tr className="border-t border-admin-line">
                                <th scope="rowgroup" colSpan={columns.length} className={`${cellClass} font-semibold text-white`}>
                                    {group.name}
                                </th>
                            </tr>
                            {group.rows.map((row) => (
                                <BillingRow key={row.key}>
                                    <td className={`${cellClass} whitespace-nowrap`}>{formatReportDay(row.date)}</td>
                                    <td className={`${cellClass} whitespace-nowrap`}>{row.number}</td>
                                    <td className={`${cellClass} max-w-52 truncate`}>{row.customer}</td>
                                    <td className={`${cellClass} max-w-52 truncate`}>{row.description}</td>
                                    <td className={numberClass}>{row.quantity}</td>
                                    <td className={numberClass}>{money(row.unitPrice)}</td>
                                    <td className={numberClass}>{money(row.amount)}</td>
                                    <td className={numberClass}>{money(row.balance)}</td>
                                </BillingRow>
                            ))}
                            <tr className="border-t border-admin-line font-medium text-white">
                                <td colSpan={4} className={cellClass}>
                                    Total for {group.name}
                                </td>
                                <td className={numberClass}>{group.quantity}</td>
                                <td />
                                <td className={numberClass}>{money(group.amount)}</td>
                                <td />
                            </tr>
                        </Fragment>
                    ))}
                    <tr className="border-t-2 border-admin-line-strong font-semibold text-white">
                        <td colSpan={4} className={cellClass}>
                            Total
                        </td>
                        <td className={numberClass}>{report.quantity}</td>
                        <td />
                        <td className={numberClass}>{money(report.amount)}</td>
                        <td />
                    </tr>
                </BillingTable>
            )}
        </div>
    )
}
