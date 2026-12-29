import { colorsClass } from './styles'
import type { Currency } from '../../../types'

interface ICurrencySwitchProps {
    currencies: Currency[]
    currency: Currency
    onChange: (currency: Currency) => void
}

export const CurrencySwitch = ({ currencies, currency, onChange }: ICurrencySwitchProps) => (
    <div
        role="group"
        aria-label="Currency"
        className="inline-flex h-11 rounded-lg border border-admin-line-strong bg-admin-surface p-0.5 lg:h-9"
    >
        {currencies.map((option) => (
            <button
                key={option}
                type="button"
                aria-pressed={option === currency}
                onClick={() => onChange(option)}
                className={`h-full min-w-11 rounded-md px-3 text-xs ${colorsClass} ${
                    option === currency ? 'bg-admin-line-strong font-semibold text-white' : 'font-medium text-admin-body hover:text-white'
                }`}
            >
                {option}
            </button>
        ))}
    </div>
)
