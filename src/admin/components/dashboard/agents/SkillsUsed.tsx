import { useLayoutEffect, useRef, useState } from 'react'
import { aboutSkill } from '../../../../lib/agentSkills'
import { skillName } from '../../../../lib/skillName'
import { useHoldPlace } from './useHoldPlace'
import type { ISkillsUsedProps } from './props'

const AT_FIRST = 5

/** The skills the job read, by name; each opens to what it is for. */
export const SkillsUsed = ({ ids, isRunning, bodyRef }: ISkillsUsedProps) => {
    const [open, setOpen] = useState<Set<string>>(() => new Set())
    const [isAll, setIsAll] = useState(false)
    const section = useRef<HTMLDivElement>(null)
    const list = useRef<HTMLUListElement>(null)
    const shown = isAll ? ids : ids.slice(0, AT_FIRST)

    useHoldPlace(section, bodyRef, ids.join())

    // "Show all" goes away when pressed, and focus would fall to the page.
    useLayoutEffect(() => {
        if (isAll) list.current?.querySelectorAll('button')[AT_FIRST]?.focus()
    }, [isAll])

    const toggle = (id: string) => {
        const next = new Set(open)
        if (!next.delete(id)) next.add(id)
        setOpen(next)
    }

    return (
        <div ref={section} className="ai-used">
            <h3>Skills used</h3>
            {ids.length === 0 ? (
                <p className="ai-none">{isRunning ? 'No skills used yet' : 'No skills used in this job'}</p>
            ) : (
                <ul ref={list} role="list" aria-label="Skills used">
                    {shown.map((id) => (
                        <li key={id}>
                            <button type="button" className="ai-line" aria-expanded={open.has(id)} onClick={() => toggle(id)}>
                                {skillName(id)}
                            </button>
                            {open.has(id) && <p className="ai-details">{aboutSkill(id)}</p>}
                        </li>
                    ))}
                </ul>
            )}
            {ids.length > shown.length && (
                <button type="button" className="ai-button ai-more" onClick={() => setIsAll(true)}>
                    Show all {ids.length}
                </button>
            )}
        </div>
    )
}
