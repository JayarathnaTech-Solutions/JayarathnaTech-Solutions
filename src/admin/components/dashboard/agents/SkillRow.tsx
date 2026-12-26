import { memo } from 'react'
import { ExternalLink } from 'lucide-react'
import { formatTokens } from './format'
import { skillName } from './skillName'
import type { ISkillRowProps } from './props'

// Memoised: an agent can have 150 rows, and the panel renders again every few seconds.
export const SkillRow = memo(({ skill, isOn, phase, isLocked, onToggle }: ISkillRowProps) => {
    const nameId = `ai-skill-${skill.id}-name`
    const aboutId = `ai-skill-${skill.id}-about`
    const onlyId = skill.only ? `ai-skill-${skill.id}-only` : undefined
    const isSaving = phase === 'saving' || phase === 'slow'

    const toggle = () => {
        if (!isLocked && !isSaving) onToggle(skill.id, !isOn)
    }

    const text = (
        <>
            <span id={nameId} className="ai-skill-name">
                {skillName(skill.id)}
            </span>
            <span className={isOn === null ? 'ai-switch blank' : 'ai-switch'} aria-hidden="true" />
            <span id={aboutId} className="ai-skill-about">
                {skill.about}
            </span>
        </>
    )

    return (
        <li className="ai-skill">
            {isOn === null ? (
                <div className="ai-skill-switch">{text}</div>
            ) : (
                <button
                    type="button"
                    role="switch"
                    className="ai-skill-switch"
                    title={skill.id}
                    aria-checked={isOn}
                    aria-labelledby={nameId}
                    aria-describedby={onlyId ? `${aboutId} ${onlyId}` : aboutId}
                    aria-busy={isSaving || isLocked || undefined}
                    onClick={toggle}
                >
                    {text}
                </button>
            )}
            <div className="ai-skill-foot">
                {onlyId && (
                    <span id={onlyId} className="ai-skill-only">
                        Laravel projects only
                    </span>
                )}
                {skill.repo ? (
                    <a
                        className="ai-skill-source"
                        href={`https://github.com/${skill.repo}`}
                        target="_blank"
                        rel="noreferrer"
                    >
                        <span>
                            {skill.repo}
                            {skill.stars !== undefined && `, ${formatTokens(skill.stars)} stars`}
                        </span>
                        <ExternalLink size={12} aria-hidden="true" />
                        <span className="sr-only">on GitHub, opens in a new tab</span>
                    </a>
                ) : (
                    <span className="ai-skill-source">Our own</span>
                )}
                {isSaving && (
                    <span className="ai-skill-saving">
                        {phase === 'slow' ? 'Still saving, check your connection' : 'Saving'}
                    </span>
                )}
            </div>
            {phase === 'failed' && (
                <p className="ai-skill-error" role="alert">
                    Not saved, so this skill is still {isOn ? 'on' : 'off'}. Try again.
                </p>
            )}
        </li>
    )
})
