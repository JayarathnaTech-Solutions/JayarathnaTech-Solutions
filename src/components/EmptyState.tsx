import { Link } from 'react-router'
import { primaryButtonClass } from '../lib/ui'
import type { IEmptyStateProps } from '../types'

export const EmptyState = ({ icon, title, message, action }: IEmptyStateProps) => (
    <div className="mt-10 flex flex-col items-center rounded-2xl border border-ink/12 bg-white px-6 py-16 text-center">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-dusk">
            {icon}
        </svg>
        <h3 className="mt-4 text-xl font-semibold">{title}</h3>
        <p className="mt-2 max-w-sm text-dusk">{message}</p>
        {action && (
            <Link to={action.to} className={`mt-6 ${primaryButtonClass}`}>
                {action.label}
            </Link>
        )}
    </div>
)
