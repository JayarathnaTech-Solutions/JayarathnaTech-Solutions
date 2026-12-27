import type { RefObject } from 'react'
import type { IPacketStore } from '../../../../lib/useAgentPackets'
import type { IPacketRow } from '../../../../lib/packetView'
import type { sumPacketTotals } from '../../../../lib/packetView'
import type {
    AgentKey,
    IAgentJob,
    IAgentLimits,
    IAgentPackets,
    IAgentSkill,
    IAgentSummary,
    IAgentTeamSummary,
} from '../../../../types'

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
    /** The line under the pointer or with the keyboard. */
    line: ILinePick | null
    isMiddleHot: boolean
    /** When the connection dropped. */
    lostSince: Date | null
    store: IPacketStore
    onOpen: (index: number) => void
    onPoint: (index: number | null) => void
    onPickLine: (line: ILinePick | null) => void
    onOpenLine: (index: number, byKey: boolean) => void
    onPointMiddle: (pointed: boolean) => void
    onOpenToday: () => void
}

export interface ILinePick {
    index: number
    /** Picked with the keyboard. */
    byKey: boolean
}

export interface IRingTargetsProps {
    onOpen: ITeamRingProps['onOpen']
    onPoint: ITeamRingProps['onPoint']
    onPickLine: ITeamRingProps['onPickLine']
    onOpenLine: ITeamRingProps['onOpenLine']
}

export interface IRingUnderProps {
    team: IAgentTeamSummary
    hasJobs: boolean
    now: Date
    lostSince: Date | null
    /** What the pointed at part opens. */
    hint: string | null
}

export interface ITeamBoardProps {
    team: IAgentTeamSummary
    hasJobs: boolean
    now: Date
    intro: boolean
    openIndex: number | null
    lostSince: Date | null
    store: IPacketStore
    onOpen: (index: number, view: IAgentView) => void
    onOpenToday: () => void
}

export type IPanelView =
    | { type: 'today' }
    | { type: 'agent'; index: number; tab: IAgentView }
    | { type: 'job'; index: number; jobId: string }

export type IStackEntry = IPanelView & {
    /** Its own for every opening, so a panel used again starts afresh. */
    key: string
    /** Where it was left for the view above it. */
    scroll?: number
    from?: string
}

export interface IAgentPanelProps {
    /** Null while the figures are not there. */
    team: IAgentTeamSummary | null
    /** Empty while closed; the last one is on screen. */
    stack: IStackEntry[]
    now: Date
    /** Work items did not load, so "sent back" cannot be counted. */
    sentBackUnknown: boolean
    store: IPacketStore
    lostSince: Date | null
    onPush: (view: IPanelView, from: string, scroll: number) => void
    onBack: () => void
    onTab: (key: string, tab: IAgentView) => void
    onClose: () => void
}

/** Opens a view on top; `from` names what was pressed, to focus it on the way back. */
export type IOpenView = (view: IPanelView, from: string) => void

export interface IDataViewProps {
    summary: IAgentSummary
    index: number
    now: Date
    store: IPacketStore
    lostSince: Date | null
    bodyRef: RefObject<HTMLDivElement | null>
    /** False while another view is on top of it. */
    isOnTop: boolean
    onOpen: IOpenView
}

export interface IJobViewProps {
    job: IAgentJob
    now: Date
    store: IPacketStore
    lostSince: Date | null
    bodyRef: RefObject<HTMLDivElement | null>
}

export interface ITodayViewProps {
    team: IAgentTeamSummary
    onOpen: IOpenView
}

export interface ILiveLineProps {
    /** The jobs shown. */
    jobs: IAgentJob[]
    documents: IAgentPackets[]
    now: Date
    lostSince: Date | null
    isOffline: boolean
    className?: string
}

export interface ISkillsUsedProps {
    ids: string[]
    isRunning: boolean
}

export interface IPacketTotalsProps {
    /** Null while loading. */
    totals: ReturnType<typeof sumPacketTotals> | null
}

export interface IPacketRowProps {
    row: IPacketRow
    now: Date
    isOpen: boolean
    isNew: boolean
    /** Names the job in the details; left out inside a job. */
    jobTitle?: string
    onToggle: (key: string) => void
    onOpenJob?: (row: IPacketRow) => void
}

export interface IAgentBodyProps {
    summary: IAgentSummary
    index: number
    now: Date
    sentBackUnknown: boolean
    saves: ISkillSaves
    view: IAgentView
    store: IPacketStore
    lostSince: Date | null
    bodyRef: RefObject<HTMLDivElement | null>
    isOnTop: boolean
    onTab: (tab: IAgentView) => void
    onOpen: IOpenView
}

export interface IAgentFiguresProps {
    summary: IAgentSummary
    now: Date
    sentBackUnknown: boolean
    /** How many jobs are listed. */
    shown: number
    onMore: (isLastPage: boolean) => void
    onOpenJob: (job: IAgentJob) => void
}

export type IAgentView = 'work' | 'data' | 'skills'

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
    onOpen: (job: IAgentJob) => void
}

export interface ITeamFailedProps {
    onRetry: () => void
}

export interface IPlanLimitsProps {
    /** One per account, newest first. Undefined while loading, null when none are saved. */
    limits: IAgentLimits[] | null | undefined
    now: Date
}

export interface ILimitBarProps {
    name: string
    /** Shown instead of the name where there is little room. */
    shortName?: string
    /** Null when there is no figure to show. */
    percent: number | null
    /** Said in place of a missing figure. */
    missing: string
}
