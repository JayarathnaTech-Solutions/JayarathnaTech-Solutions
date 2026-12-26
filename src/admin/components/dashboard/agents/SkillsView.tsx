import { useCallback } from 'react'
import { skillsOf } from '../../../../lib/agentSkills'
import { useAgentSkills } from '../../../../lib/useAgentSkills'
import { firstName } from './agentName'
import { RetryButton } from './RetryButton'
import { SkillRow } from './SkillRow'
import type { ISkillsViewProps } from './props'

/** The agent's skills and their switches. Mounting it starts the listener. */
export const SkillsView = ({ agent, saves, focusTarget }: ISkillsViewProps) => {
    const { off, error, setSkills, retry } = useAgentSkills()
    const skills = skillsOf(agent)
    const name = firstName(agent)
    const { save: startSave } = saves
    const toggle = useCallback(
        (id: string, isOn: boolean) => startSave({ ids: [id], isOn, setSkills }),
        [startSave, setSkills],
    )

    if (off === null && error) {
        return (
            <div className="ai-skills-failed" role="alert">
                <h3>The skills did not load</h3>
                <p>No skill was changed. Check your connection and try again.</p>
                <RetryButton onRetry={retry} focusTarget={focusTarget} />
            </div>
        )
    }

    const rows = skills.map((skill) => {
        const save = saves.rows[skill.id]
        const isPending = Boolean(save) && save.phase !== 'failed'
        return {
            skill,
            save,
            isPending,
            isOn: off === null ? null : isPending ? save.isOn : !off.has(skill.id),
        }
    })
    const bulk = saves.bulk[agent]
    const isSavingAll = bulk?.phase === 'saving' || bulk?.phase === 'slow'
    const onCount = rows.filter((row) => row.isOn).length
    const areAllOn = onCount === skills.length

    const turnAll = () => {
        if (isSavingAll) return
        const isOn = !areAllOn
        const ids = rows.filter((row) => row.isOn !== isOn).map((row) => row.skill.id)
        saves.save({ ids, isOn, setSkills, bulkAgent: agent })
    }

    const note = () => {
        if (bulk?.phase === 'slow') return 'Still saving, check your connection.'
        if (off !== null && onCount === 0) return `All skills are off, so ${name} works without them from the next job.`
        return `${name} uses the skills that are on, starting with the next job.`
    }

    return (
        <>
            {error && (
                <div className="ai-skills-stale" role="alert">
                    <p>This list may be out of date. Check your connection.</p>
                    <RetryButton onRetry={retry} focusTarget={focusTarget} />
                </div>
            )}
            <div className="ai-skills-head">
                <h3 role="status">{off === null ? 'Loading skills' : `${onCount} of ${skills.length} on`}</h3>
                {off !== null && (
                    <button type="button" className="ai-button" aria-disabled={isSavingAll || undefined} onClick={turnAll}>
                        {isSavingAll ? 'Saving' : areAllOn ? 'Turn all off' : 'Turn all on'}
                    </button>
                )}
            </div>
            {bulk?.phase === 'failed' && (
                <p className="ai-skill-error" role="alert">
                    Not saved, so nothing was changed. Try again.
                </p>
            )}
            <p className="ai-skills-note">{note()}</p>
            <ul>
                {rows.map(({ skill, save, isOn }) => (
                    <SkillRow
                        key={skill.id}
                        skill={skill}
                        isOn={isOn}
                        // A save of all is reported by the button, not row by row.
                        phase={save && !save.isBulk ? save.phase : undefined}
                        isLocked={isSavingAll}
                        onToggle={toggle}
                    />
                ))}
            </ul>
        </>
    )
}
