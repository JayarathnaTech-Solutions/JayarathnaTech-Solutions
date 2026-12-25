import { describe, expect, it } from '@jest/globals'
import { buildExpenseReport, expenseProjects, findExpenseProblem } from '../../lib/expenseReport'
import { buildExpense, buildReceipt } from '../support/factories'
import type { IExpenseInput, IExpenseReportFilter } from '../../types'

const december: IExpenseReportFilter = { from: '2026-12-01', to: '2026-12-31', currency: 'LKR', project: '' }

describe('buildExpenseReport', () => {
    it('takes the expenses away from what was received', () => {
        const report = buildExpenseReport(
            [buildExpense({ amount: 200.1 }), buildExpense({ amount: 100.2 })],
            [buildReceipt({ amount: 1000 })],
            december,
        )

        expect(report).toMatchObject({ received: 1000, spent: 300.3, left: 699.7 })
    })

    it('goes below zero when more was spent than received', () => {
        const report = buildExpenseReport([buildExpense({ amount: 500 })], [], december)

        expect(report.left).toBe(-500)
    })

    it('counts both the first and the last day', () => {
        const days = ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01']

        const report = buildExpenseReport(days.map((spentOn) => buildExpense({ spentOn, amount: 1 })), [], december)

        expect(report.expenses.map((expense) => expense.spentOn)).toEqual(['2026-12-31', '2026-12-01'])
    })

    it('leaves out receipts from outside the dates', () => {
        const report = buildExpenseReport([], [buildReceipt({ paymentDate: '2026-11-30' })], december)

        expect(report.received).toBe(0)
    })

    it('never counts a void receipt', () => {
        const report = buildExpenseReport([], [buildReceipt({ voidedAt: '2026-12-13T00:00:00.000Z' })], december)

        expect(report.received).toBe(0)
    })

    it('never mixes currencies', () => {
        const report = buildExpenseReport(
            [buildExpense({ currency: 'USD', amount: 20 })],
            [buildReceipt({ currency: 'USD', amount: 50 })],
            december,
        )

        expect(report).toMatchObject({ expenses: [], received: 0, spent: 0 })
    })

    it('narrows the expenses to one project, however it was typed', () => {
        const report = buildExpenseReport(
            [buildExpense({ project: ' visaq web ', amount: 10 }), buildExpense({ project: 'TravelSpot', amount: 5 })],
            [],
            { ...december, project: 'VisaQ Web' },
        )

        expect(report.spent).toBe(10)
    })
})

describe('expenseProjects', () => {
    it('lists each project once, in order, without the blank ones', () => {
        const expenses = ['VisaQ Web', '', 'visaq web', 'Alpha'].map((project) => buildExpense({ project }))

        expect(expenseProjects(expenses)).toEqual(['Alpha', 'VisaQ Web'])
    })
})

describe('findExpenseProblem', () => {
    const input: IExpenseInput = {
        title: 'Domain',
        project: '',
        category: 'hosting',
        amount: 4500,
        currency: 'LKR',
        spentOn: '2026-12-20',
    }

    it('accepts an expense without a project', () => {
        expect(findExpenseProblem(input)).toBeNull()
    })

    it.each([
        ['a title', { title: '  ' }, 'Enter what the money was spent on.'],
        ['an amount', { amount: 0 }, 'Enter an amount above zero.'],
        ['a number as the amount', { amount: Number.NaN }, 'Enter an amount above zero.'],
        ['a date', { spentOn: '' }, 'Enter the date.'],
    ])('needs %s', (_missing, change, message) => {
        expect(findExpenseProblem({ ...input, ...change })).toBe(message)
    })
})
