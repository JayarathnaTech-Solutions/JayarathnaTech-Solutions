import type { Ref } from 'react'
import type { IAgentJob } from '../../../types'

export interface IAiJobCardProps {
    job: IAgentJob
    now: Date
    /** Set on the card that takes focus when the rest of the list is shown. */
    cardRef?: Ref<HTMLElement>
}

export interface IAiJobsSource {
    /** Null while loading. */
    jobs: IAgentJob[] | null
    error: boolean
    retry: () => void
}

export interface IWorkListProps {
    /** Only for the admin. */
    ai?: IAiJobsSource
}
