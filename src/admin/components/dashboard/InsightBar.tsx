import { Link } from 'react-router'
import { Settings2, Sparkles } from 'lucide-react'

interface InsightBarProps {
    text: string
    to: string | null
    /** The gear leads to Settings, which only admins can open. */
    showSettings: boolean
}

export const InsightBar = ({ text, to, showSettings }: InsightBarProps) => (
    <div className="flex items-center gap-2.5 rounded-lg border border-admin-line-strong bg-admin-raised px-3 py-2.5 text-xs text-gray-300">
        <Sparkles size={14} aria-hidden="true" className="shrink-0 text-admin-accent-light" />
        <span className="flex-1">
            {to ? (
                <Link to={to} className="transition-colors duration-200 hover:text-white">
                    {text}
                </Link>
            ) : (
                text
            )}
        </span>
        {showSettings && (
            <Link
                to="/admin/settings"
                aria-label="Open settings"
                title="Settings"
                className="shrink-0 text-admin-label transition-colors duration-200 hover:text-white"
            >
                <Settings2 size={14} aria-hidden="true" />
            </Link>
        )}
    </div>
)
