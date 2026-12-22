import { formatDay, invoiceItemAmount, roundMoney } from './invoices'
import type { Currency, IInvoice, ISalesReport, ISalesReportFilter, ISalesReportGroup, ISalesReportRow } from '../types'

const groupKey = (name: string) => name.trim().toLowerCase()

const buildGroup = (name: string, sales: Omit<ISalesReportRow, 'balance'>[]): ISalesReportGroup => {
    let balance = 0
    const rows = sales.map((sale) => {
        balance = roundMoney(balance + sale.amount)
        return { ...sale, balance }
    })

    return { name, rows, quantity: rows.reduce((sum, row) => sum + row.quantity, 0), amount: balance }
}

/** Every line sold in the range, grouped by product or service, before tax. Void invoices never count. */
export const buildSalesReport = (invoices: IInvoice[], filter: ISalesReportFilter): ISalesReport => {
    const names = new Map<string, string>()
    const sales = new Map<string, Omit<ISalesReportRow, 'balance'>[]>()

    invoices
        .filter(
            (invoice) =>
                !invoice.voidedAt &&
                invoice.currency === filter.currency &&
                invoice.issueDate >= filter.from &&
                invoice.issueDate <= filter.to,
        )
        .sort((a, b) => a.issueDate.localeCompare(b.issueDate) || a.number.localeCompare(b.number))
        .forEach((invoice) =>
            invoice.items.forEach((item, index) => {
                const key = groupKey(item.name)
                names.set(key, names.get(key) ?? item.name.trim())
                sales.set(key, [
                    ...(sales.get(key) ?? []),
                    {
                        key: `${invoice.id}-${index}`,
                        date: invoice.issueDate,
                        number: invoice.number,
                        customer: invoice.billTo.name,
                        description: item.description,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        amount: invoiceItemAmount(item),
                    },
                ])
            }),
        )

    const groups = [...sales.entries()]
        .map(([key, rows]) => buildGroup(names.get(key) ?? key, rows))
        .sort((a, b) => a.name.localeCompare(b.name))

    return {
        ...filter,
        groups,
        quantity: groups.reduce((sum, group) => sum + group.quantity, 0),
        amount: roundMoney(groups.reduce((sum, group) => sum + group.amount, 0)),
    }
}

/** `LKR35,000.00`, the way accounting reports show it. */
export const formatReportMoney = (amount: number, currency: Currency) =>
    `${currency}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** `2026-12-07` as `12/07/2026`. */
export const formatReportDay = (day: string) => {
    const [year, month, date] = day.split('-')
    return `${month}/${date}/${year}`
}

export const formatDayRange = (from: string, to: string) =>
    from === to ? formatDay(from) : `${formatDay(from)} - ${formatDay(to)}`
