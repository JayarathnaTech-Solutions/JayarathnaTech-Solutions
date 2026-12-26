import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { User } from 'firebase/auth'
import { useAuth } from '../../admin/AuthContext'
import { AdminWork } from '../../admin/pages/Work'
import { toDay } from '../../lib/invoices'
import { useAgentTeam } from '../../lib/useAgentTeam'
import { useWork } from '../../lib/useWork'
import { buildStaffMember, buildWorkItem } from '../support/factories'
import { renderAtRoute } from '../support/render'
import type { AgentKey, IAgentJob, IWorkItem, StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))
jest.mock('../../lib/useWork', () => ({ useWork: jest.fn() }))
jest.mock('../../lib/useAgentTeam', () => ({ useAgentTeam: jest.fn() }))

const NOW = new Date(2026, 11, 26, 15, 40)

/** A local time `daysAgo` days before the fixed today. */
const at = (hours: number, minutes: number, daysAgo = 0) => new Date(2026, 11, 26 - daysAgo, hours, minutes)

const finishedJob = (agent: AgentKey, ended: Date, title: string, overrides: Partial<IAgentJob> = {}): IAgentJob => ({
    id: `${title}-${ended.getTime()}`,
    agent,
    title,
    status: 'done',
    startedAt: new Date(ended.getTime() - 41 * 60_000).toISOString(),
    endedAt: ended.toISOString(),
    activeSeconds: 41 * 60,
    tokensByDay: { [toDay(ended)]: 187_000 },
    cacheByDay: { [toDay(ended)]: 2_000_000 },
    model: 'claude',
    ...overrides,
})

const runningJob = (agent: AgentKey, started: Date, title: string, tokens = 0) =>
    finishedJob(agent, started, title, {
        status: 'working',
        startedAt: started.toISOString(),
        endedAt: null,
        activeSeconds: 0,
        tokensByDay: tokens ? { [toDay(started)]: tokens } : {},
    })

const retry = jest.fn()
const reload = jest.fn(async () => undefined)

const jobsAre = (jobs: IAgentJob[] | null, error = false) =>
    jest.mocked(useAgentTeam).mockReturnValue({ jobs, limits: null, error, retry })

const itemsAre = (items: IWorkItem[] | null, error = false) =>
    jest.mocked(useWork).mockReturnValue({ items, error, reload })

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

const task = buildWorkItem({ id: 'task', title: 'A task', project: 'Ticketing' })
const oldTask = buildWorkItem({ id: 'old', title: 'Old task', status: 'done' })

const jobs = () => [
    runningJob('kavindu', at(15, 28), 'Build the ring', 312_000),
    runningJob('ruwan', at(15, 37), 'Review the pull request'),
    finishedJob('nethmi', at(14, 31), 'Test the phone size'),
    finishedJob('tharindu', at(16, 10, 1), 'Write the rules'),
    finishedJob('isuru', at(9, 0, 7), 'Too old'),
]

const renderWork = () => renderAtRoute(<AdminWork />, '/admin/work')
const titles = () => screen.queryAllByRole('article').map((card) => card.getAttribute('aria-label'))
const job = (title: string) => screen.getByRole('article', { name: title })
const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms))

describe('AI jobs on the Work page', () => {
    beforeEach(() => {
        jest.useFakeTimers({ now: NOW })
        retry.mockReset()
        jest.mocked(useAgentTeam).mockReset()
        signInAs('admin')
        itemsAre([task, oldTask])
        jobsAre(jobs())
    })

    afterEach(() => {
        jest.useRealTimers()
    })

    it('lists the working jobs first, newest start first, then the open items', () => {
        renderWork()

        expect(titles()).toEqual(['Review the pull request', 'Build the ring', 'A task'])
    })

    it('shows who is working, how long so far and the tokens so far', () => {
        renderWork()

        const card = job('Build the ring')

        expect(card).toHaveTextContent('KA')
        expect(card).toHaveTextContent('Kavindu, AI agent')
        expect(card).toHaveTextContent('Working, 12 min so far')
        expect(card).toHaveTextContent('312K tokens so far')
        expect(within(card).queryByRole('button')).not.toBeInTheDocument()
    })

    it('leaves the tokens out while there are none', () => {
        renderWork()

        expect(job('Review the pull request')).not.toHaveTextContent('tokens')
    })

    it('lists the jobs finished in the last 7 days under Done, newest finish first', async () => {
        const user = setup()
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Done' }))

        expect(titles()).toEqual(['Test the phone size', 'Write the rules', 'Old task'])
        expect(job('Test the phone size')).toHaveTextContent(/Took 41 min, finished 2:31\sPM.*187K tokens$/)
        expect(job('Write the rules')).toHaveTextContent(/finished Yesterday, 4:10\sPM/)
    })

    it('shows 6 finished jobs, then all of them, and moves focus to the next one', async () => {
        const user = setup()
        jobsAre(Array.from({ length: 8 }, (_, index) => finishedJob('isuru', at(14, 50 - index), `Job ${index}`)))
        renderWork()
        await user.click(screen.getByRole('button', { name: 'Done' }))

        await user.click(screen.getByRole('button', { name: 'Show all 8 AI jobs' }))

        expect(titles()).toHaveLength(9)
        expect(job('Job 6')).toHaveFocus()
        expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument()
    })

    it.each<StaffRole>(['ceo', 'developer', 'qa', 'uiux'])('never loads them for the %s', (role) => {
        signInAs(role)

        renderWork()

        expect(useAgentTeam).not.toHaveBeenCalled()
        expect(screen.queryByRole('article', { name: 'Build the ring' })).not.toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'AI job' })).not.toBeInTheDocument()
        expect(screen.getByText('Tasks, bugs, designs and releases.')).toBeInTheDocument()
    })

    it('tells the admin the page holds AI jobs too', () => {
        renderWork()

        expect(screen.getByText('Tasks, bugs, designs, releases and AI jobs.')).toBeInTheDocument()
    })

    it('shows new figures and a finished job as they arrive', async () => {
        // Like the real hook, the fake keeps the jobs in state, so a new list renders the page.
        let push: (next: IAgentJob[]) => void = () => {}
        jest.mocked(useAgentTeam).mockImplementation(() => {
            const [live, setLive] = useState<IAgentJob[] | null>(jobs())
            push = setLive
            return { jobs: live, limits: null, error: false, retry }
        })
        renderWork()
        await wait(60_000)

        await act(async () =>
            push([runningJob('kavindu', at(15, 28), 'Build the ring', 400_000), finishedJob('ruwan', at(15, 40), 'Review the pull request')]),
        )

        expect(titles()).toEqual(['Build the ring', 'A task'])
        expect(job('Build the ring')).toHaveTextContent('13 min so far')
        expect(job('Build the ring')).toHaveTextContent('400K tokens so far')
    })

    it('shows the items while the jobs are loading', () => {
        jobsAre(null)

        renderWork()

        expect(screen.getByText('Loading the AI team’s jobs')).toHaveAttribute('role', 'status')
        expect(titles()).toEqual(['A task'])
    })

    it('keeps the items working when the jobs cannot be read', async () => {
        const user = setup()
        jobsAre(null, true)
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Try again' }))

        expect(screen.getByRole('alert')).toHaveTextContent(
            'The AI team’s jobs did not load. The items below are not affected.',
        )
        expect(titles()).toEqual(['A task'])
        expect(retry).toHaveBeenCalledTimes(1)
        expect(reload).not.toHaveBeenCalled()
    })

    it('shows the jobs under the error when the items cannot be read', () => {
        itemsAre(null, true)

        renderWork()

        expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the work list')
        expect(titles()).toEqual(['Review the pull request', 'Build the ring'])
    })

    it('shows the jobs while the items are loading', () => {
        itemsAre(null)

        renderWork()

        expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
        expect(titles()).toEqual(['Review the pull request', 'Build the ring'])
    })

    it('shows only the jobs for the AI job kind', async () => {
        const user = setup()
        renderWork()

        await user.selectOptions(screen.getByLabelText('Kind'), 'AI job')

        expect(titles()).toEqual(['Review the pull request', 'Build the ring'])
    })

    it('hides the jobs for another kind', async () => {
        const user = setup()
        renderWork()

        await user.selectOptions(screen.getByLabelText('Kind'), 'task')

        expect(titles()).toEqual(['A task'])
    })

    it('hides the jobs on Mine', async () => {
        const user = setup()
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Mine' }))

        expect(titles()).toEqual([])
        expect(screen.getByText('Nothing here.')).toBeInTheDocument()
    })

    it('hides the jobs and their failure when a project is chosen', async () => {
        const user = setup()
        jobsAre(null, true)
        renderWork()

        await user.selectOptions(screen.getByLabelText('Project'), 'Ticketing')

        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(titles()).toEqual(['A task'])
    })

    it.each([
        ['Open', 'No AI agent is working now.'],
        ['Done', 'No AI jobs finished in the last 7 days.'],
    ])('says so when the AI job kind has nothing under %s', async (state, text) => {
        const user = setup()
        jobsAre([])
        renderWork()
        await user.selectOptions(screen.getByLabelText('Kind'), 'AI job')

        await user.click(screen.getByRole('button', { name: state }))

        expect(screen.getByText(text)).toBeInTheDocument()
    })

    it.each([
        ['the jobs are still loading', () => jobsAre(null)],
        ['the jobs did not load', () => jobsAre(null, true)],
        ['the items did not load', () => itemsAre(null, true)],
    ])('does not say there is nothing while %s', (_, arrange) => {
        itemsAre([])
        jobsAre([])
        arrange()

        renderWork()

        expect(screen.queryByText('Nothing here.')).not.toBeInTheDocument()
    })

    it('says there is nothing once both have loaded empty', () => {
        itemsAre([])
        jobsAre([])

        renderWork()

        expect(screen.getByText('Nothing here.')).toBeInTheDocument()
    })
})
