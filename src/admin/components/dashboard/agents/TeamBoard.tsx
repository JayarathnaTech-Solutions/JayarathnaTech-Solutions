import { useRef, useState, type CSSProperties } from 'react'
import { AgentCard } from './AgentCard'
import { TeamRing } from './TeamRing'
import type { IAgentView, ILinePick, ITeamBoardProps } from './props'

export const TeamBoard = (props: ITeamBoardProps) => {
    const { team, hasJobs, now, intro, openIndex, lostSince, store, onOpen, onOpenToday } = props
    const [pointed, setPointed] = useState<number | null>(null)
    const [focused, setFocused] = useState<number | null>(null)
    const [line, setLine] = useState<ILinePick | null>(null)
    const [isMiddleHot, setIsMiddleHot] = useState(false)
    const cards = useRef<(HTMLButtonElement | null)[]>([])

    // The panel returns focus to whatever had it, so the card takes it first:
    // a clicked circle can't, and some browsers don't focus a clicked button.
    const open = (index: number, view: IAgentView = 'work') => {
        cards.current[index]?.focus()
        onOpen(index, view)
    }

    // A line reached with the keyboard keeps focus, to be returned to.
    const openLine = (index: number, byKey: boolean) => {
        setLine(null)
        if (byKey) onOpen(index, 'data')
        else open(index, 'data')
    }

    return (
        <div className={`ai-board${intro ? ' ai-intro' : ''}`}>
            <TeamRing
                team={team}
                hasJobs={hasJobs}
                now={now}
                intro={intro}
                hotIndex={line?.index ?? pointed ?? focused}
                openIndex={openIndex}
                line={line}
                isMiddleHot={isMiddleHot}
                lostSince={lostSince}
                store={store}
                onOpen={open}
                onPoint={setPointed}
                onPickLine={setLine}
                onOpenLine={openLine}
                onPointMiddle={setIsMiddleHot}
                onOpenToday={onOpenToday}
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
