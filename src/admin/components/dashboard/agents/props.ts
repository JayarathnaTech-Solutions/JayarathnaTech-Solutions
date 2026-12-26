import type { RefObject } from 'react'
import type { AgentKey, IAgentJob, IAgentLimits, IAgentSkill, IAgentSummary, IAgentTeamSummary } from '../../../../types'

export interface IAgentCardProps {
    summary: IAgentSummary
    /** All agents' tokens today. */
    total: number
    now: Date
    isOpen: boolean
    onOpen: () => void
    onPoint: (pointed: boolean) => void
    onFocusChange: (focused: boolean) => void
    buttonRef: (button: HTMLButtonElement | null) => void
}

export interface ITeamRingProps {
    team: IAgentTeamSummary
    hasJobs: boolean
    now: Date
    /** First time on screen. */
    intro: boolean
    hotIndex: number | null
    openIndex: number | null
    onOpen: (index: number) => void
    onPoint: (index: number | null) => void
}

export interface ITeamBoardProps {
    team: IAgentTeamSummary
    hasJobs: boolean
    now: Date
    intro: boolean
    openIndex: number | null
    onOpen: (index: number) => void
}

export interface IAgentPanelProps {
    /** Null while closed. */
    summary: IAgentSummary | null
    now: Date
    /** Work items did not load, so "sent back" cannot be counted. */
    sentBackUnknown: boolean
    onClose: () => void
}

export interface IAgentBodyProps {
    summary: IAgentSummary
    now: Date
    sentBackUnknown: boolean
    saves: ISkillSaves
}

export interface IAgentFiguresProps {
    summary: IAgentSummary
    now: Date
    sentBackUnknown: boolean
    /** How many jobs are listed. */
    shown: number
    onMore: (isLastPage: boolean) => void
}

export type IAgentView = 'work' | 'skills'

export interface IAgentTabsProps {
    /** The agent's name. */
    label: string
    selected: IAgentView
    onSelect: (view: IAgentView) => void
}

export interface ISkillSave {
    /** Which write this is. */
    run: number
    isOn: boolean
    phase: 'saving' | 'slow' | 'failed'
    /** Part of "Turn all on/off". */
    isBulk: boolean
}

export interface ISkillSavesState {
    /** By skill id. */
    rows: Record<string, ISkillSave>
    bulk: Partial<Record<AgentKey, ISkillSave>>
}

export interface ISkillWrite {
    ids: string[]
    isOn: boolean
    setSkills: (ids: string[], isOn: boolean) => Promise<void>
    /** Set for "Turn all on/off". */
    bulkAgent?: AgentKey
}

export interface ISkillSaves extends ISkillSavesState {
    save: (write: ISkillWrite) => void
}

export interface ISkillsViewProps {
    agent: AgentKey
    saves: ISkillSaves
    /** Takes focus when a focused "Try again" goes away. */
    focusTarget: RefObject<HTMLDivElement | null>
}

export interface ISkillRowProps {
    skill: IAgentSkill
    /** Null until the switches have loaded. */
    isOn: boolean | null
    phase?: ISkillSave['phase']
    /** All are being saved. */
    isLocked: boolean
    /** Asks for the switch to be set to `isOn`. */
    onToggle: (id: string, isOn: boolean) => void
}

export interface IRetryButtonProps {
    onRetry: () => void
    focusTarget: RefObject<HTMLElement | null>
}

export interface IJobRowProps {
    job: IAgentJob
    now: Date
}

export interface ITeamFailedProps {
    onRetry: () => void
}

export interface IPlanLimitsProps {
    /** Undefined while loading, null when none are saved. */
    limits: IAgentLimits | null | undefined
    now: Date
}

export interface ILimitBarProps {
    name: string
    /** Null when there is no figure to show. */
    percent: number | null
    /** Said in place of a missing figure. */
    missing: string
}
