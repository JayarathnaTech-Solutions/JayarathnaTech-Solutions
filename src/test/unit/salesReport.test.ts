import { describe, expect, it } from '@jest/globals'
import { buildSalesReport } from '../../lib/salesReport'
import { buildBillingContact, buildInvoice } from '../support/factories'

const december = { from: '2026-12-01', to: '2026-12-31', currency: 'LKR' } as const

const item = (name: string, unitPrice: number, quantity = 1, description = '') => ({ name, description, quantity, unitPrice })

describe('buildSalesReport', () => {
    it('groups sales by product with a running balance and totals', () => {
        const report = buildSalesReport(
            [
                buildInvoice({ number: 'INV-000002', issueDate: '2026-12-09', items: [item('Hosting', 100, 2)] }),
                buildInvoice({
                    number: 'INV-000001',
                    issueDate: '2026-12-07',
                    billTo: buildBillingContact({ name: 'Amaya' }),
                    items: [item('Hosting', 50, 1, 'One month'), item('App', 900)],
                }),
            ],
            december,
        )

        expect(report.groups.map((group) => [group.name, group.quantity, group.amount])).toEqual([
            ['App', 1, 900],
            ['Hosting', 3, 250],
        ])
        expect(report.groups[1].rows).toMatchObject([
            { number: 'INV-000001', customer: 'Amaya', description: 'One month', amount: 50, balance: 50 },
            { number: 'INV-000002', amount: 200, balance: 250 },
        ])
        expect(report).toMatchObject({ quantity: 4, amount: 1150 })
    })

    it('treats the same product typed in another case or with spaces as one', () => {
        const report = buildSalesReport([buildInvoice({ items: [item('Hosting', 10), item(' hosting ', 10)] })], december)

        expect(report.groups).toHaveLength(1)
    })

    it.each(['2026-12-01', '2026-12-31'])('includes the edge of the range, %s', (issueDate) => {
        const report = buildSalesReport([buildInvoice({ issueDate })], december)

        expect(report.amount).toBe(1000)
    })

    it.each([
        ['issued before the range', { issueDate: '2026-11-30' }],
        ['issued after the range', { issueDate: '2027-01-01' }],
        ['in another currency', { currency: 'USD' }],
        ['that was voided', { voidedAt: '2026-12-20T00:00:00.000Z' }],
    ] as const)('leaves out an invoice %s', (_case, overrides) => {
        const report = buildSalesReport([buildInvoice(overrides)], december)

        expect(report).toMatchObject({ groups: [], quantity: 0, amount: 0 })
    })
})
