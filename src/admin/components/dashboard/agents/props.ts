import type { IAgentJob, IAgentLimits, IAgentSummary, IAgentTeamSummary } from '../../../../types'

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

export interface IAgentFiguresProps {
    summary: IAgentSummary
    now: Date
    sentBackUnknown: boolean
}

export interface IJobRowProps {
    job: IAgentJob
    now: Date
}

export interface ITeamFailedProps {
    onRetry: () => void
}

export interface IPlanLimitsProps {
    limits: IAgentLimits
    now: Date
}

export interface ILimitBarProps {
    name: string
    /** Null when the reading is too old to mean anything. */
    percent: number | null
}
