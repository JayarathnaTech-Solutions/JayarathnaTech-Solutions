import { Link } from 'react-router'
import { cardClass, cardTitleClass, colorsClass, textLinkClass } from './styles'
import type { IDashboardTask } from '../../../types'

export const AtAGlance = ({ tasks, showSettings }: { tasks: IDashboardTask[]; showSettings: boolean }) => (
    <section aria-labelledby="glance-title" className={cardClass}>
        <div className="flex items-center justify-between gap-3">
            <h3 id="glance-title" className={cardTitleClass}>
                At a glance
            </h3>
            {showSettings && (
                <Link to="/admin/settings" aria-label="Open settings" className={textLinkClass}>
                    Settings
                </Link>
            )}
        </div>
        <ul className="mt-2 divide-y divide-admin-line">
            {tasks.map((task) => (
                <li key={task.label}>
                    <Link
                        to={task.to}
                        className={`flex min-h-11 items-center justify-between gap-3 text-sm text-admin-body hover:bg-admin-raised/50 hover:text-white ${colorsClass}`}
                    >
                        {task.label}
                        <span className="font-semibold text-white tabular-nums">{task.count}</span>
                    </Link>
                </li>
            ))}
        </ul>
    </section>
)
