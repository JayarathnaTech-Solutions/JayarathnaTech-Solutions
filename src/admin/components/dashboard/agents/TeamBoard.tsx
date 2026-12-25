import { useRef, useState, type CSSProperties } from 'react'
import { AgentCard } from './AgentCard'
import { TeamRing } from './TeamRing'
import type { ITeamBoardProps } from './props'

export const TeamBoard = ({ team, hasJobs, now, intro, openIndex, onOpen }: ITeamBoardProps) => {
    const [pointed, setPointed] = useState<number | null>(null)
    const [focused, setFocused] = useState<number | null>(null)
    const cards = useRef<(HTMLButtonElement | null)[]>([])

    // The panel returns focus to whatever had it, so the card takes it first:
    // a clicked circle can't, and some browsers don't focus a clicked button.
    const open = (index: number) => {
        cards.current[index]?.focus()
        onOpen(index)
    }

    return (
        <div className={`ai-board${intro ? ' ai-intro' : ''}`}>
            <TeamRing
                team={team}
                hasJobs={hasJobs}
                now={now}
                intro={intro}
                hotIndex={pointed ?? focused}
                openIndex={openIndex}
                onOpen={open}
                onPoint={setPointed}
            />
            <ul className="ai-cards" role="list" aria-label="Agents">
                {team.agents.map((summary, index) => (
                    <li key={summary.agent} style={{ '--index': index } as CSSProperties}>
                        <AgentCard
                            summary={summary}
                            total={team.tokensToday}
                            now={now}
                            isOpen={openIndex === index}
                            onOpen={() => open(index)}
                            onPoint={(isPointed) => setPointed(isPointed ? index : null)}
                            onFocusChange={(isFocused) => setFocused(isFocused ? index : null)}
                            buttonRef={(button) => {
                                cards.current[index] = button
                            }}
                        />
                    </li>
                ))}
            </ul>
        </div>
    )
}
