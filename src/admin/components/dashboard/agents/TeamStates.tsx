import { AGENTS } from '../../../../lib/agentMetrics'
import type { ITeamFailedProps } from './props'

/** The same size as the real board, so nothing jumps when the figures arrive. */
export const TeamLoading = () => (
    <div className="ai-board" aria-hidden="true">
        <div className="ai-ring">
            <div className="ai-ring-in">
                <svg width="400" height="472">
                    <circle className="ai-blank-ring" cx="200" cy="196" r="162" />
                </svg>
            </div>
        </div>
        <ul className="ai-cards">
            {AGENTS.map(({ key }) => (
                <li key={key}>
                    <div className="ai-card ai-blank" />
                </li>
            ))}
        </ul>
    </div>
)

export const TeamFailed = ({ onRetry }: ITeamFailedProps) => (
    <div className="ai-failed" role="alert">
        <div>
            <h3>The AI team figures did not load</h3>
            <p>The rest of the Dashboard is not affected. Check your connection and try again.</p>
        </div>
        <button type="button" className="ai-button" onClick={onRetry}>
            Try again
        </button>
    </div>
)
