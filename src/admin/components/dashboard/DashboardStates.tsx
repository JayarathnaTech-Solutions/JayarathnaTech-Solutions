import { adminCardClass } from '../../../lib/ui'
import { colorsClass, gridClass } from './styles'

const Block = ({ className }: { className: string }) => <div className={`${adminCardClass} min-w-0 ${className}`} />

export const DashboardLoading = ({ showsMoney }: { showsMoney: boolean }) => (
    <div role="status" className="space-y-4 motion-safe:animate-pulse sm:space-y-6">
        <span className="sr-only">Loading the dashboard</span>
        {showsMoney ? (
            <div className={`${gridClass} xl:grid-cols-3`}>
                <Block className="h-48 xl:h-96" />
                <Block className="h-96 xl:col-span-2" />
            </div>
        ) : (
            <Block className="h-96" />
        )}
        <div className={`${gridClass} lg:grid-cols-2`}>
            <Block className="h-64" />
            <Block className="h-64" />
        </div>
        {showsMoney && <Block className="h-96" />}
    </div>
)

export const DashboardError = ({ onRetry }: { onRetry: () => void }) => (
    <div role="alert" className={`${adminCardClass} px-4 py-12 text-center`}>
        <p className="text-base font-semibold text-white">Could not load the dashboard</p>
        <p className="mt-1 text-sm text-admin-body">Check your internet connection, then try again.</p>
        <button
            type="button"
            onClick={onRetry}
            className={`mt-5 min-h-11 rounded-lg border border-admin-line-strong px-4 text-sm font-medium text-white hover:bg-admin-raised ${colorsClass}`}
        >
            Try again
        </button>
    </div>
)
