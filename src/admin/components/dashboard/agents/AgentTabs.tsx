import { useRef, type KeyboardEvent } from 'react'
import type { IAgentTabsProps } from './props'

const TABS = [
    { key: 'work', label: 'Work' },
    { key: 'data', label: 'Data' },
    { key: 'skills', label: 'Skills' },
] as const

export const AgentTabs = ({ label, selected, onSelect }: IAgentTabsProps) => {
    const buttons = useRef<(HTMLButtonElement | null)[]>([])

    const move = (event: KeyboardEvent) => {
        const current = TABS.findIndex((tab) => tab.key === selected)
        const targets: Record<string, number> = {
            ArrowLeft: (current + TABS.length - 1) % TABS.length,
            ArrowRight: (current + 1) % TABS.length,
            Home: 0,
            End: TABS.length - 1,
        }
        if (!(event.key in targets)) return
        event.preventDefault()
        const next = targets[event.key]
        onSelect(TABS[next].key)
        buttons.current[next]?.focus()
    }

    return (
        <div className={`ai-tabs ${selected}`} role="tablist" aria-label={label} onKeyDown={move}>
            {TABS.map(({ key, label: text }, index) => (
                <button
                    key={key}
                    ref={(button) => {
                        buttons.current[index] = button
                    }}
                    type="button"
                    role="tab"
                    id={`ai-tab-${key}`}
                    aria-selected={key === selected}
                    aria-controls={`ai-view-${key}`}
                    tabIndex={key === selected ? 0 : -1}
                    onClick={() => onSelect(key)}
                >
                    {text}
                </button>
            ))}
            <i aria-hidden="true" />
        </div>
    )
}
