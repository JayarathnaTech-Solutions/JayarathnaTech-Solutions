import type { IFilterPillsProps } from '../types'

export const FilterPills = ({ options, active, onSelect }: IFilterPillsProps) => (
    <div className="flex flex-wrap gap-2">
        {options.map((option) => (
            <button
                key={option}
                type="button"
                aria-pressed={option === active}
                onClick={() => onSelect(option)}
                className={`h-10 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris ${
                    option === active ? 'bg-ink text-white' : 'text-ink ring-1 ring-ink/20 ring-inset hover:bg-ink/5'
                }`}
            >
                {option}
            </button>
        ))}
    </div>
)
