import { formatSignedMoney } from '../../../lib/dashboardMetrics'
import { cardClass, cardTitleClass, noteClass } from './styles'
import type { Currency, ISalesTrendPoint } from '../../../types'

interface ILeftCardProps {
    month: ISalesTrendPoint
    previous: ISalesTrendPoint
    currency: Currency
    /** Set when this month also has expenses in another currency, which the figure leaves out. */
    excludedCurrency: Currency | null
}

const Working = ({ label, value }: { label: string; value: string }) => (
    <div className="flex justify-between gap-3 py-1.5">
        <dt className="text-sm text-admin-body">{label}</dt>
        <dd className="min-w-0 text-right text-sm font-semibold wrap-anywhere text-white tabular-nums">{value}</dd>
    </div>
)

export const LeftCard = ({ month, previous, currency, excludedCurrency }: ILeftCardProps) => {
    const left = month.left ?? 0
    const received = month.received ?? 0
    const spent = month.spent ?? 0

    return (
        <div
            role="group"
            aria-label="Left after expenses"
            className={`${cardClass} flex flex-col gap-6 sm:flex-row sm:justify-between xl:flex-col`}
        >
            <div className="min-w-0">
                <h3 className={cardTitleClass}>Left after expenses</h3>
                <p className={noteClass}>{month.name}</p>
                <p
                    className={`mt-4 text-3xl font-semibold tracking-[-0.01em] wrap-anywhere tabular-nums ${
                        left < 0 ? 'text-admin-danger' : 'text-white'
                    }`}
                >
                    {formatSignedMoney(left, currency)}
                </p>
                <p className={`mt-1 ${noteClass}`}>Last month: {formatSignedMoney(previous.left ?? 0, currency)}</p>
                {left < 0 && <p className="mt-1 text-sm text-white">You spent more than you received.</p>}
                {received === 0 && spent === 0 && (
                    <p className="mt-1 text-sm text-admin-body">No money received or spent yet this month.</p>
                )}
            </div>
            <div className="min-w-0 sm:w-56 sm:shrink-0 xl:mt-auto xl:w-full xl:border-t xl:border-admin-line xl:pt-4">
                <dl>
                    <Working label="Received" value={formatSignedMoney(received, currency)} />
                    <Working label="Expenses" value={formatSignedMoney(-spent, currency)} />
                </dl>
                {excludedCurrency && (
                    <p className={`mt-3 ${noteClass}`}>{excludedCurrency} expenses this month are not included.</p>
                )}
            </div>
        </div>
    )
}
