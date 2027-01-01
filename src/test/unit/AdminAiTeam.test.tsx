import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getCountFromServer, getDocs, onSnapshot } from 'firebase/firestore'
import { Dashboard } from '../../admin/pages/Dashboard'
import { useAuth } from '../../admin/AuthContext'
import { AGENTS } from '../../lib/agentMetrics'
import { useAgentTeam } from '../../lib/useAgentTeam'
import { mockReducedMotion } from '../support/browserFakes'
import { buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'
import { toDay } from '../../lib/invoices'
import type { AgentKey, IAgentJob, IAgentLimits, StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/useAgentTeam', () => ({ useAgentTeam: jest.fn() }))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db: unknown, name: string) => name),
    query: jest.fn((name: string) => name),
    getDocs: jest.fn(),
    getCountFromServer: jest.fn(),
    doc: jest.fn((_db: unknown, path: string, id: string) => `${path}/${id}`),
    // The packet listeners have their own tests, in AdminAiTeamData.test.tsx.
    onSnapshot: jest.fn(() => () => {}),
}))

const NOW = new Date(2026, 11, 26, 15, 40)

/** A local time `daysAgo` days before the fixed today. */
const at = (hours: number, minutes: number, daysAgo = 0) => new Date(2026, 11, 26 - daysAgo, hours, minutes)

const buildJob = (agent: AgentKey, ended: Date, tokens: number, overrides: Partial<IAgentJob> = {}): IAgentJob => ({
    id: `${agent}-${ended.getTime()}`,
    agent,
    title: `Job of ${agent}`,
    status: 'done',
    startedAt: new Date(ended.getTime() - 41 * 60_000).toISOString(),
    endedAt: ended.toISOString(),
    activeSeconds: 41 * 60,
    tokensByDay: { [toDay(ended)]: tokens },
    cacheByDay: { [toDay(ended)]: 2_000_000 },
    model: 'claude',
    ...overrides,
})

const runningJob = (agent: AgentKey, started: Date, title = 'Build the ring') =>
    buildJob(agent, started, 0, {
        title,
        status: 'working',
        startedAt: started.toISOString(),
        endedAt: null,
        activeSeconds: 0,
        tokensByDay: {},
        cacheByDay: {},
    })

const dayOne = () => [
    buildJob('kavindu', at(14, 18), 249_000, { title: 'Build the work page' }),
    buildJob('tharindu', at(13, 20), 203_000),
    buildJob('nethmi', at(15, 36), 174_000),
]

const retry = jest.fn()

const teamIs = (jobs: IAgentJob[] | null, { limits = null as IAgentLimits | IAgentLimits[] | null | undefined, error = false } = {}) =>
    jest.mocked(useAgentTeam).mockReturnValue({ jobs, limits: limits && [limits].flat(), error, retry })

const limitsSavedAt = (saved: Date): IAgentLimits => ({ fiveHourPercent: 84, weeklyPercent: 41, savedAt: saved.toISOString() })

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

const DASHBOARD_COLLECTIONS = ['quotes', 'projects', 'testimonials', 'invoices', 'receipts', 'engagements', 'customers', 'expenses']

const storeAnswers = ({ workItems = [] as object[], refused = [] as string[] } = {}) => {
    jest.mocked(getDocs).mockImplementation(async (request) => {
        const name = request as unknown as string
        if (refused.includes(name)) throw new Error('permission-denied')
        const rows = name === 'workItems' ? workItems : []
        return { docs: rows.map((data, index) => ({ id: `w${index}`, data: () => data })) } as never
    })
    jest.mocked(getCountFromServer).mockResolvedValue({ data: () => ({ count: 0 }) } as never)
    // The rest of the Dashboard is live: each of its collections answers empty.
    jest.mocked(onSnapshot).mockImplementation(((name: unknown, _options: unknown, next: unknown, fail: (error: Error) => void) => {
        if (DASHBOARD_COLLECTIONS.includes(name as string)) {
            if (refused.includes(name as string)) fail(new Error('permission-denied'))
            else (next as (snapshot: unknown) => void)({ docs: [], empty: true, metadata: { fromCache: false } })
        }
        return () => {}
    }) as never)
}

const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })

// Lets the Dashboard's and the work items' reads settle.
const renderDashboard = async () => {
    renderAtRoute(<Dashboard />, '/admin')
    await act(async () => {})
}

const team = () => screen.getByRole('region', { name: 'AI team' })
const card = (name: string) => within(team()).getByRole('button', { name: new RegExp(`^${name}`) })
const figure = (label: string) => within(screen.getByRole('dialog')).getByText(label).parentElement

describe('AI team on the Dashboard', () => {
    beforeEach(() => {
        jest.useFakeTimers({ now: NOW })
        retry.mockReset()
        signInAs('admin')
        storeAnswers()
    })

    afterEach(() => {
        jest.useRealTimers()
        mockReducedMotion(false)
    })

    // The number on screen; screen readers get the real one beside it.
    const shownTotal = () => within(team()).getByTestId('ai-total-shown')
    const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms))

    it('gives screen readers the real total while the shown one is still counting up', async () => {
        teamIs(dayOne())

        await renderDashboard()

        expect(within(team()).getByText('626K')).not.toHaveAttribute('aria-hidden')
        expect(shownTotal()).toHaveAttribute('aria-hidden', 'true')
        expect(shownTotal()).not.toHaveTextContent('626K')
    })

    it('counts up to the total on first show', async () => {
        teamIs(dayOne())
        await renderDashboard()

        await wait(1500)

        expect(shownTotal()).toHaveTextContent('626K')
    })

    it('shows the final total at once with reduced motion', async () => {
        mockReducedMotion(true)
        teamIs(dayOne())

        await renderDashboard()

        expect(shownTotal()).toHaveTextContent('626K')
    })

    it('moves on from the old total when new figures arrive, without starting over', async () => {
        teamIs(dayOne())
        await renderDashboard()
        await wait(1500)
        teamIs([...dayOne(), buildJob('isuru', at(15, 0), 374_000)])

        // The next minute tick renders the new figures; one frame later the count has only begun.
        await wait(8_516)

        const shown = Number(shownTotal().textContent?.replace('K', ''))
        expect(shown).toBeGreaterThanOrEqual(626)
        expect(shown).toBeLessThan(1000)
    })

    it('ends on the new total', async () => {
        teamIs(dayOne())
        await renderDashboard()
        await wait(1500)
        teamIs([...dayOne(), buildJob('isuru', at(15, 0), 374_000)])
        await wait(10_000)

        await wait(2_000)

        expect(shownTotal()).toHaveTextContent('1.0M')
    })

    it('does not count up again after the connection comes back', async () => {
        teamIs(dayOne())
        await renderDashboard()
        await wait(1500)
        teamIs(dayOne(), { error: true })
        await wait(10_000)
        teamIs(dayOne())

        await wait(10_000)

        expect(shownTotal()).toHaveTextContent('626K')
    })

    it('shows the day one figures, with the ten agents in ring order', async () => {
        teamIs(dayOne())

        await renderDashboard()

        const agents = within(screen.getByRole('list', { name: 'Agents' })).getAllByRole('button')
        expect(agents.map((button) => button.textContent?.split(' ')[0])).toEqual(
            ['Ashen', 'Chamodi', 'Senuri', 'Kavindu', 'Tharindu', 'Ruwan', 'Nethmi', 'Isuru', 'Dilini', 'Sachini'],
        )
        expect(team()).toHaveTextContent('626K tokens in the last 7 days, 3 jobs on your computer')
        expect(within(team()).getByText('626K')).toBeInTheDocument()
        expect(team()).toHaveTextContent('6.0M read from cache')
        expect(card('Kavindu')).toHaveAccessibleName(/249K tokens today ?, 40% of the team.*249K tokens in 7 days.*2:18\sPM/)
        expect(card('Ashen')).toHaveAccessibleName(/Idle.*No jobs yet/)
        expect(within(team()).getByRole('status')).toHaveTextContent('Nobody is working now')
        expect(team()).toHaveTextContent(/Last job: Nethmi, 3:36\sPM/)
    })

    it('counts a resumed job from when it was resumed, on the card and in the panel', async () => {
        mockReducedMotion(true)
        teamIs([{ ...runningJob('ashen', at(9, 0), 'Running the team'), resumedAt: at(15, 33).toISOString() }])
        const user = setup()
        await renderDashboard()

        await user.click(card('Ashen'))

        expect(card('Ashen')).toHaveAccessibleName(/Working.*Running the team.*\b7 min so far/)
        expect(screen.getByRole('dialog')).toHaveTextContent(/Working now 7 min so far/)
    })

    it('shows who is working and counts the minutes up', async () => {
        teamIs([runningJob('kavindu', at(15, 28))])
        await renderDashboard()

        await act(async () => jest.advanceTimersByTime(60_000))

        expect(within(team()).getByRole('status')).toHaveTextContent('Kavindu is working')
        expect(card('Kavindu')).toHaveAccessibleName(/Working.*Build the ring.*13 min so far/)
    })

    it('counts several agents at work', async () => {
        teamIs([runningJob('kavindu', at(15, 0)), runningJob('nethmi', at(15, 0)), runningJob('isuru', at(15, 0))])

        await renderDashboard()

        expect(within(team()).getByRole('status')).toHaveTextContent('3 agents are working')
    })

    const copies = (agent: AgentKey, count: number) =>
        Array.from({ length: count }, (_, index) => runningJob(agent, at(15, index)))

    it.each([
        [1, /developer Working /, 'Tharindu is working'],
        [4, /developer 4 working /, '4 Tharindus are working'],
        [20, /developer 20 working /, '20 Tharindus are working'],
    ])('shows %i copies of one agent on the card and under the ring', async (count, name, headline) => {
        teamIs(copies('tharindu', count))

        await renderDashboard()

        expect(card('Tharindu')).toHaveAccessibleName(name)
        expect(within(team()).getByRole('status')).toHaveTextContent(headline)
    })

    it('badges the circle of an agent with several copies at work, and no other', async () => {
        teamIs([...copies('tharindu', 4), ...copies('kavindu', 1)])

        await renderDashboard()

        expect(within(team()).getByText('TH')).toHaveTextContent(/^TH×4$/)
        expect(within(team()).getByText('KA')).toHaveTextContent(/^KA$/)
    })

    it('says how many copies are at work in the agent’s panel', async () => {
        teamIs(copies('tharindu', 4))
        const user = setup()
        await renderDashboard()

        await user.click(card('Tharindu'))

        expect(screen.getByRole('dialog', { name: 'Tharindu' })).toHaveTextContent(/Backend developer, 4 working now/i)
    })

    it('says how many copies are at work in today by agent', async () => {
        // The list is only there on a day with tokens, which finished jobs bring.
        teamIs([...dayOne(), ...copies('tharindu', 4), ...copies('kavindu', 1)])
        const user = setup()
        await renderDashboard()

        await user.click(within(team()).getByRole('button', { name: /^\S+ tokens today/ }))

        const today = screen.getByRole('dialog')
        expect(within(today).getByRole('button', { name: /^Tharindu/ })).toHaveTextContent('4 working')
        expect(within(today).getByRole('button', { name: /^Kavindu/ })).toHaveTextContent('Working')
    })

    it('counts every copy when several agents are at work', async () => {
        teamIs([...copies('tharindu', 4), ...copies('nethmi', 2)])

        await renderDashboard()

        expect(within(team()).getByRole('status')).toHaveTextContent('6 agents are working')
    })

    it('starts a new day at midnight without a reload', async () => {
        jest.setSystemTime(at(23, 59))
        teamIs(dayOne())
        await renderDashboard()

        await act(async () => jest.advanceTimersByTime(120_000))

        expect(card('Kavindu')).toHaveAccessibleName(/0 tokens today.*249K tokens in 7 days.*Yesterday/)
        expect(team()).not.toHaveTextContent('read from cache')
        expect(team()).not.toHaveTextContent('Each tick is 5%')
    })

    it('says no jobs are recorded yet, and that the limits have no reading when none are saved', async () => {
        teamIs([])

        await renderDashboard()

        expect(within(team()).getByRole('status')).toHaveTextContent('No jobs recorded yet')
        expect(team()).toHaveTextContent('Figures appear when a team job ends')
        expect(screen.getByRole('img', { name: '5-hour limit: No reading yet' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'Weekly limit: No reading yet' })).toBeInTheDocument()
        expect(team()).not.toHaveTextContent('as of')
    })

    it('shows that it is loading', async () => {
        teamIs(null)

        await renderDashboard()

        expect(within(team()).getByRole('status')).toHaveTextContent('Loading the AI team')
        expect(within(team()).queryByRole('button')).not.toBeInTheDocument()
    })

    it('keeps the room for the limits while they load', async () => {
        jest.mocked(useAgentTeam).mockReturnValue({ jobs: null, limits: undefined, error: false, retry })

        await renderDashboard()

        expect(screen.getByRole('img', { name: '5-hour limit: Loading' })).toBeInTheDocument()
        expect(team()).not.toHaveTextContent('No reading yet')
    })

    it('reports a failed load without zeros and leaves the rest of the Dashboard working', async () => {
        teamIs(null, { error: true })

        await renderDashboard()

        expect(within(team()).getByRole('alert')).toHaveTextContent('The AI team figures did not load')
        expect(team()).not.toHaveTextContent('tokens')
        expect(screen.getByRole('group', { name: 'New quotes' })).toBeInTheDocument()
    })

    it('loads again on Try again', async () => {
        teamIs(null, { error: true })
        const user = setup()
        await renderDashboard()

        await user.click(screen.getByRole('button', { name: 'Try again' }))

        expect(retry).toHaveBeenCalledTimes(1)
    })

    it('still shows the team when the rest of the Dashboard fails', async () => {
        teamIs(dayOne())
        storeAnswers({ refused: ['quotes'] })

        await renderDashboard()

        expect(screen.getByRole('alert')).toHaveTextContent('Could not load the dashboard')
        expect(card('Kavindu')).toBeInTheDocument()
    })

    it.each<StaffRole>(['editor', 'ceo'])('shows nothing to the %s and starts no listener', async (role) => {
        signInAs(role)
        teamIs(dayOne())

        await renderDashboard()

        expect(screen.queryByRole('region', { name: 'AI team' })).not.toBeInTheDocument()
        expect(useAgentTeam).not.toHaveBeenCalled()
    })

    it('opens an agent by keyboard and shows the efficiency and jobs', async () => {
        teamIs([...dayOne(), runningJob('kavindu', at(15, 28))])
        storeAnswers({ workItems: [{ assignee: 'kavindu@jayarathnatechsolutions.com', sentBack: 2 }] })
        const user = setup()
        await renderDashboard()
        card('Kavindu').focus()

        await user.keyboard('{Enter}')

        const panel = screen.getByRole('dialog', { name: 'Kavindu' })
        expect(panel).toHaveTextContent(/Frontend developer, working now/i)
        expect(figure('Average tokens per job')).toHaveTextContent('249K')
        expect(figure('Average time per job')).toHaveTextContent('41 min')
        expect(figure('Jobs done')).toHaveTextContent('1')
        expect(figure('Sent back by QA')).toHaveTextContent('2')
        expect(panel).toHaveTextContent('From 1 finished job. 2.0M more tokens were read from cache.')
        const [running, finished] = within(panel).getAllByRole('listitem')
        expect(running).toHaveTextContent('Working now')
        expect(running).toHaveTextContent('12 min so far')
        expect(running).not.toHaveTextContent('tokens')
        expect(finished).toHaveTextContent(/Today, 2:18\sPM.*249K tokens.*41 min/)
    })

    it('gives focus back to the card when the panel closes with Escape', async () => {
        teamIs(dayOne())
        const user = setup()
        await renderDashboard()
        card('Tharindu').focus()
        await user.keyboard(' ')

        await user.keyboard('{Escape}')

        expect(card('Tharindu')).toHaveFocus()
    })

    it('opens from the circle on the ring, and gives focus to the card after closing', async () => {
        teamIs(dayOne())
        const user = setup()
        await renderDashboard()
        await user.click(within(team()).getByText(AGENTS[6].initials))

        await user.click(screen.getByRole('button', { name: 'Close' }))

        expect(card('Nethmi')).toHaveFocus()
    })

    it('says an agent with no jobs has none', async () => {
        teamIs(dayOne())
        const user = setup()
        await renderDashboard()

        await user.click(card('Sachini'))

        expect(screen.getByRole('dialog')).toHaveTextContent('No jobs yet')
        expect(figure('Average tokens per job')).toHaveTextContent('None yet')
        expect(figure('Jobs done')).toHaveTextContent('0')
    })

    it('shows Sent back by QA as unknown when the work items did not load', async () => {
        teamIs(dayOne())
        storeAnswers({ refused: ['workItems'] })
        const user = setup()
        await renderDashboard()

        await user.click(card('Kavindu'))

        expect(figure('Sent back by QA')).toHaveTextContent('Unknown')
        expect(figure('Jobs done')).toHaveTextContent('1')
    })

    it('shows 20 jobs, then the others on Show more', async () => {
        teamIs(Array.from({ length: 23 }, (_, index) => buildJob('kavindu', at(10, index), 1000)))
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))

        await user.click(screen.getByRole('button', { name: 'Show more' }))

        expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(23)
        expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
    })

    it('keeps focus in the panel when Show more goes away', async () => {
        teamIs(Array.from({ length: 23 }, (_, index) => buildJob('kavindu', at(10, index), 1000)))
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        screen.getByRole('button', { name: 'Show more' }).focus()

        await user.keyboard('{Enter}')

        expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    })

    it('names a job that never recorded an end on the card', async () => {
        teamIs([runningJob('isuru', at(8, 0), 'Check the build')])

        await renderDashboard()

        expect(card('Isuru')).toHaveTextContent('Check the build')
        expect(card('Isuru')).toHaveTextContent('Idle')
    })

    const accountsReadOn = (...days: number[]) =>
        days.map((day, index) => ({ ...limitsSavedAt(at(14, 31, day)), account: `claude${index}@example.com` }))

    it('keeps the newest account above the team, with its email', async () => {
        teamIs(dayOne(), { limits: accountsReadOn(0, 1) })

        await renderDashboard()

        const newest = screen.getByTitle('claude0@example.com')
        expect(screen.getByRole('list', { name: 'Plan limits by account' })).not.toContainElement(newest)
        expect(newest.compareDocumentPosition(card('Isuru'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('lists two other accounts under the team, then all of them', async () => {
        teamIs(dayOne(), { limits: accountsReadOn(0, 0, 0, 0) })
        const user = setup()
        await renderDashboard()
        const list = screen.getByRole('list', { name: 'Plan limits by account' })
        const before = within(list).getAllByRole('listitem').map((item) => item.getAttribute('aria-label'))

        await user.click(screen.getByRole('button', { name: 'Show all' }))

        expect(before).toEqual(['claude1@example.com', 'claude2@example.com'])
        expect(within(list).getAllByRole('listitem')).toHaveLength(3)
        expect(screen.getByRole('heading', { name: 'Other accounts' })).toBeInTheDocument()
    })

    it('lists no other accounts when there is only one', async () => {
        teamIs(dayOne(), { limits: accountsReadOn(0) })

        await renderDashboard()

        expect(screen.queryByRole('heading', { name: 'Other accounts' })).not.toBeInTheDocument()
    })

    it('leaves out an account with no reading for 14 days', async () => {
        const [fresh, old] = accountsReadOn(0, 0)
        teamIs(dayOne(), { limits: [fresh, { ...old, savedAt: '2020-01-01T00:00:00Z' }] })

        await renderDashboard()

        expect(screen.getByTitle('claude0@example.com')).toBeInTheDocument()
        expect(screen.queryByTitle('claude1@example.com')).not.toBeInTheDocument()
    })

    it('shows the limits with the time they were read', async () => {
        teamIs(dayOne(), { limits: limitsSavedAt(at(14, 31)) })

        await renderDashboard()

        expect(screen.getByRole('img', { name: '5-hour limit: 84% used' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'Weekly limit: 41% used' })).toBeInTheDocument()
        expect(team()).toHaveTextContent(/as of 2:31\sPM/)
    })

    it('shows 0% for a window whose reset time has passed, without a reload', async () => {
        const resets = { fiveHourResetsAt: at(15, 41).toISOString(), weeklyResetsAt: at(15, 41).toISOString() }
        teamIs(dayOne(), { limits: { ...limitsSavedAt(at(14, 31)), ...resets } })
        await renderDashboard()

        await wait(70_000)

        expect(screen.getByRole('img', { name: '5-hour limit: 0% used' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'Weekly limit: 0% used' })).toBeInTheDocument()
    })

    it('trusts an old 5-hour reading while its window has not reset', async () => {
        const limits = { ...limitsSavedAt(at(23, 0, 1)), fiveHourResetsAt: at(16, 0).toISOString() }
        teamIs(dayOne(), { limits })

        await renderDashboard()

        expect(screen.getByRole('img', { name: '5-hour limit: 84% used' })).toBeInTheDocument()
    })

    it('marks a limit high when the figure it shows is 80%', async () => {
        teamIs(dayOne(), { limits: { ...limitsSavedAt(at(14, 31)), fiveHourPercent: 79.6 } })

        await renderDashboard()

        expect(screen.getByRole('img', { name: '5-hour limit: 80% used' })).toHaveClass('high')
    })

    it('says the 5-hour limit may have reset once the reading is over 5 hours old', async () => {
        teamIs(dayOne(), { limits: limitsSavedAt(at(23, 0, 1)) })

        await renderDashboard()

        expect(screen.getByRole('img', { name: '5-hour limit: May have reset' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'Weekly limit: 41% used' })).toBeInTheDocument()
        expect(team()).toHaveTextContent(/as of Yesterday, 11:00\sPM/)
    })
})
