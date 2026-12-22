import { useState } from 'react'
import { axisTicks, formatCompactMoney, formatMoney } from '../../../lib/dashboardMetrics'
import { adminCardClass } from '../../../lib/ui'
import type { Currency, ISalesTrendPoint } from '../../../types'

interface SalesTrendChartProps {
    points: ISalesTrendPoint[]
    currency: Currency
}

// The outline keeps the 40% fill visible: on its own it is only 2:1 against the card.
const quotedBarClass = 'border border-b-0 border-admin-accent bg-admin-accent/40'
const receivedBarClass = 'bg-admin-accent'

const describePoint = (point: ISalesTrendPoint, currency: Currency) =>
    [
        `${point.name}: quoted ${formatMoney(point.quoted, currency)}`,
        ...(point.received === null ? [] : [`received ${formatMoney(point.received, currency)}`]),
    ].join(', ')

const LegendItem = ({ label, swatchClass }: { label: string; swatchClass: string }) => (
    <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatchClass}`} />
        {label}
    </span>
)

const Tooltip = ({ point, position, currency }: { point: ISalesTrendPoint; position: number; currency: Currency }) => (
    <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 z-10 rounded-lg border border-admin-line-strong bg-admin-raised px-3 py-2 text-xs whitespace-nowrap text-admin-body transition-[left] duration-200 ease-in-out"
        // Shifted by its own position, so it is flush with the plot at both
        // ends instead of hanging outside the card.
        style={{ left: `${position}%`, transform: `translateX(-${position}%)` }}
    >
        <p className="font-semibold text-white">{point.name}</p>
        <p className="mt-1">
            Quoted <span className="font-medium text-white">{formatMoney(point.quoted, currency)}</span>
        </p>
        {point.received !== null && (
            <p>
                Received <span className="font-medium text-white">{formatMoney(point.received, currency)}</span>
            </p>
        )}
    </div>
)

export const SalesTrendChart = ({ points, currency }: SalesTrendChartProps) => {
    const currentIndex = points.length - 1
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
    const activeIndex = hoveredIndex ?? currentIndex

    const ticks = axisTicks(Math.max(...points.flatMap((point) => [point.quoted, point.received ?? 0])))
    const ceiling = ticks[ticks.length - 1]
    const isEmpty = ceiling === 0
    const showsReceived = points.some((point) => point.received !== null)
    const heightOf = (amount: number) => ({ height: `${isEmpty ? 0 : (amount / ceiling) * 100}%` })

    return (
        <section aria-labelledby="sales-trend-title" className={`${adminCardClass} p-4 lg:col-span-8`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 id="sales-trend-title" className="text-base font-semibold text-white">
                        Sales trend
                    </h2>
                    <p className="mt-0.5 text-xs text-admin-body">Last {points.length} months</p>
                </div>
                <div className="flex gap-4 text-xs text-admin-body">
                    <LegendItem label="Quoted" swatchClass="border border-admin-accent bg-admin-accent/40" />
                    {showsReceived && <LegendItem label="Received" swatchClass={receivedBarClass} />}
                </div>
            </div>

            {isEmpty ? (
                <p className="flex h-72 items-center justify-center text-sm text-admin-body">
                    Nothing quoted or received in this period.
                </p>
            ) : (
                <div className="mt-4 flex gap-3">
                    <div aria-hidden="true" className="flex w-14 shrink-0 flex-col-reverse justify-between pt-20 pb-6 text-right">
                        {ticks.map((tick) => (
                            <span key={tick} className="h-0 text-[10px] leading-0 text-admin-label tabular-nums">
                                {formatCompactMoney(tick, currency)}
                            </span>
                        ))}
                    </div>
                    <div className="relative min-w-0 flex-1 pt-20" onMouseLeave={() => setHoveredIndex(null)}>
                        <Tooltip
                            point={points[activeIndex]}
                            position={currentIndex === 0 ? 50 : (activeIndex / currentIndex) * 100}
                            currency={currency}
                        />
                        <div aria-hidden="true" className="absolute inset-x-0 top-20 bottom-6 flex flex-col justify-between">
                            {ticks.map((tick) => (
                                <div key={tick} className="h-0 border-t border-admin-line" />
                            ))}
                        </div>
                        <ul className="relative flex h-54">
                            {points.map((point, index) => (
                                <li key={point.key} className="flex-1">
                                    <button
                                        type="button"
                                        aria-label={describePoint(point, currency)}
                                        onMouseEnter={() => setHoveredIndex(index)}
                                        onFocus={() => setHoveredIndex(index)}
                                        onBlur={() => setHoveredIndex(null)}
                                        className="group flex size-full cursor-default flex-col rounded-lg"
                                    >
                                        <span
                                            className={`relative flex w-full flex-1 items-end justify-center gap-0.5 rounded-t-lg transition-colors duration-200 ${
                                                index === activeIndex ? 'bg-white/[0.03]' : ''
                                            }`}
                                        >
                                            {index === currentIndex && (
                                                <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-admin-accent/70" />
                                            )}
                                            <span
                                                className={`relative w-1/4 max-w-5 rounded-t ${point.quoted > 0 ? quotedBarClass : ''}`}
                                                style={heightOf(point.quoted)}
                                            />
                                            {point.received !== null && (
                                                <span
                                                    className={`relative w-1/4 max-w-5 rounded-t ${receivedBarClass}`}
                                                    style={heightOf(point.received)}
                                                />
                                            )}
                                        </span>
                                        <span
                                            className={`flex h-6 w-full items-end justify-center text-[10px] ${
                                                index === currentIndex ? 'font-bold text-admin-accent-light' : 'text-admin-label'
                                            }`}
                                        >
                                            {point.label}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
        </section>
    )
}
