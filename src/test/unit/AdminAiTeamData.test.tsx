import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getCountFromServer, getDocs, onSnapshot } from 'firebase/firestore'
import { Dashboard } from '../../admin/pages/Dashboard'
import { useAuth } from '../../admin/AuthContext'
import { toDay } from '../../lib/invoices'
import { useAgentTeam } from '../../lib/useAgentTeam'
import { buildPacket, buildStaffMember } from '../support/factories'
import { fakePacketListeners } from '../support/packetListeners'
import { mockReducedMotion } from '../support/browserFakes'
import { renderAtRoute } from '../support/render'
import type { AgentKey, IAgentJob } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/useAgentTeam', () => ({ useAgentTeam: jest.fn() }))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db: unknown, name: string) => name),
    doc: jest.fn((_db: unknown, path: string, id: string) => `${path}/${id}`),
    query: jest.fn((name: string) => name),
    getDocs: jest.fn(),
    getCountFromServer: jest.fn(),
    onSnapshot: jest.fn(),
}))

const NOW = new Date(2026, 11, 26, 15, 40)
const at = (hours: number, minutes: number) => new Date(2026, 11, 26, hours, minutes)

const job = (id: string, agent: AgentKey, overrides: Partial<IAgentJob> = {}): IAgentJob => ({
    id,
    agent,
    title: `Job ${id}`,
    status: 'done',
    startedAt: at(12, 0).toISOString(),
    endedAt: at(12, 20).toISOString(),
    activeSeconds: 20 * 60,
    tokensByDay: { [toDay(NOW)]: 100_000 },
    cacheByDay: { [toDay(NOW)]: 2_000_000 },
    model: 'claude',
    ...overrides,
})

const running = (id: string, agent: AgentKey) =>
    job(id, agent, { status: 'working', startedAt: at(15, 30).toISOString(), endedAt: null })

const jobsAre = (jobs: IAgentJob[]) =>
    jest.mocked(useAgentTeam).mockReturnValue({ jobs, limits: null, error: false, retry: jest.fn() })

let listeners = fakePacketListeners()

const send = (...args: Parameters<typeof listeners.send>) => act(() => listeners.send(...args))
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms))
const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })

const renderDashboard = async () => {
    const view = renderAtRoute(<Dashboard />, '/admin')
    await act(async () => {})
    return view
}

const team = () => screen.getByRole('region', { name: 'AI team' })
const card = (name: string) => within(team()).getByRole('button', { name: new RegExp(`^${name}`) })
const line = (name: string) => within(team()).getByRole('button', { name: new RegExp(`^Data ${name}`) })
const panel = () => screen.getByRole('dialog')
const rows = () => within(within(panel()).getByRole('list', { name: 'Newest first' })).getAllByRole('button')
const dots = () => document.querySelectorAll('.ai-packet')

const openData = async (user: ReturnType<typeof setup>, name = 'Kavindu') => {
    await user.click(line(name))
}

beforeEach(() => {
    jest.useFakeTimers({ now: NOW })
    listeners = fakePacketListeners()
    jest.mocked(onSnapshot).mockImplementation(listeners.onSnapshot as never)
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin' }) })
    jest.mocked(getDocs).mockResolvedValue({ docs: [] } as never)
    jest.mocked(getCountFromServer).mockResolvedValue({ data: () => ({ count: 0 }) } as never)
})

afterEach(() => {
    jest.useRealTimers()
    mockReducedMotion(false)
})

describe('packet listeners on the Dashboard', () => {
    it('listens to the running jobs only', async () => {
        jobsAre([running('r1', 'kavindu'), job('d1', 'tharindu')])

        await renderDashboard()

        expect(listeners.opened).toEqual(['r1'])
    })

    it('listens to the open job while it is open, without doubling a running one', async () => {
        jobsAre([running('r1', 'kavindu'), job('d1', 'tharindu')])
        const user = setup()
        await renderDashboard()
        await openData(user, 'Kavindu')
        await user.keyboard('{Escape}')
        await openData(user, 'Tharindu')

        await user.keyboard('{Escape}')

        expect(listeners.opened).toEqual(['r1', 'd1'])
        expect(listeners.closed).toEqual(['d1'])
    })

    it('keeps the team working when the packets are refused', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        act(() => listeners.fail('r1'))

        await openData(user)

        expect(within(panel()).getByRole('alert')).toHaveTextContent('The data did not load')
        expect(card('Kavindu')).toBeInTheDocument()
        expect(screen.queryByText('The AI team figures did not load')).not.toBeInTheDocument()
    })
})

describe('the ring', () => {
    it('opens Data from a line by keyboard, moving round with the arrows', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        act(() => line('Ashen').focus())

        await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{Enter}')

        expect(within(panel()).getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true')
        expect(panel()).toHaveAccessibleName('Kavindu')
    })

    it('has one Tab stop for the lines and one for the middle', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        act(() => line('Ashen').focus())

        await user.tab()

        expect(within(team()).getByRole('button', { name: /^\S+ tokens today/ })).toHaveFocus()
    })

    it('gives focus back to the line after the keyboard', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        act(() => line('Ashen').focus())
        await user.keyboard('{Enter}')

        await user.keyboard('{Escape}')

        expect(line('Ashen')).toHaveFocus()
    })

    it('gives focus to the card after a click on a line', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await openData(user)

        await user.keyboard('{Escape}')

        expect(card('Kavindu')).toHaveFocus()
    })

    it('says what a line opens', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()

        await user.hover(line('Kavindu'))

        expect(team()).toHaveTextContent('See Kavindu’s data')
    })

    it('shows the key of the two marks while anyone works', async () => {
        jobsAre([running('r1', 'kavindu')])

        await renderDashboard()

        expect(team()).toHaveTextContent('ReceivedSent')
        expect(team()).not.toHaveTextContent('Each tick is 5%')
    })
})

describe('the dots', () => {
    beforeEach(() => {
        jobsAre([running('r1', 'kavindu')])
    })

    it('runs none for what was there on load', async () => {
        await renderDashboard()

        send('r1', ['1', '2'])
        await wait(1000)

        expect(dots()).toHaveLength(0)
    })

    it('runs one for each packet that arrives, then takes it away', async () => {
        await renderDashboard()
        send('r1', ['1'])
        send('r1', ['1', '2', '3'])

        await wait(700)
        const shown = dots().length
        await wait(3000)

        expect(shown).toBe(2)
        expect(dots()).toHaveLength(0)
    })

    it('runs at most 15 for one update', async () => {
        await renderDashboard()
        send('r1', [])
        send('r1', Array.from({ length: 40 }, (_, index) => String(index)))
        let most = 0

        for (let step = 0; step < 100; step++) {
            await wait(100)
            most = Math.max(most, document.querySelectorAll('.ai-packet').length)
        }

        expect(most).toBeLessThanOrEqual(15)
        expect(most).toBeGreaterThan(0)
    })

    it('keeps the mark still and lights the circle with reduced motion, then both go', async () => {
        mockReducedMotion(true)
        await renderDashboard()
        send('r1', ['1'])
        send('r1', ['1', '2'])
        await wait(100)
        const lit = document.querySelectorAll('.ai-glow.on').length

        await wait(1700)

        expect(lit).toBe(1)
        expect(dots()).toHaveLength(0)
        expect(document.querySelectorAll('.ai-glow.on')).toHaveLength(0)
    })
})

describe('the dots at the start and the end of a job', () => {
    const update = async (view: Awaited<ReturnType<typeof renderDashboard>>, jobs: IAgentJob[]) => {
        jobsAre(jobs)
        // The next tick of the clock renders what the hook now returns.
        await wait(10_000)
        return view
    }

    it('runs one for the brief of a job that begins while the page is open', async () => {
        jobsAre([])
        const view = await renderDashboard()
        await update(view, [{ ...running('r2', 'kavindu'), startedAt: at(15, 41).toISOString() }])

        send('r2', ['brief'])
        await wait(100)

        expect(dots()).toHaveLength(1)
    })

    it('runs one for the report that comes after the job is saved as done', async () => {
        jobsAre([running('r1', 'kavindu')])
        const view = await renderDashboard()
        send('r1', ['1'])
        await update(view, [job('r1', 'kavindu')])

        send('r1', ['1', 'report'])
        await wait(100)
        const shown = dots().length
        await wait(30_000)

        expect(shown).toBe(1)
        expect(listeners.opened).toEqual(['r1'])
        expect(listeners.closed).toEqual(['r1'])
    })
})

describe('the Data tab', () => {
    beforeEach(() => {
        jobsAre([running('r1', 'kavindu')])
    })

    const openWith = async (packetIds: string[] | null) => {
        const user = setup()
        await renderDashboard()
        await openData(user)
        send('r1', packetIds)
        return user
    }

    it('shows that it is loading, without zeros', async () => {
        const user = setup()
        await renderDashboard()

        await openData(user)

        expect(within(panel()).getByRole('status')).toHaveTextContent('Loading the data')
        expect(panel()).not.toHaveTextContent('in all')
    })

    it('shows the live line, the job, the totals and the rows', async () => {
        await openWith(['1', '2'])

        expect(within(panel()).getByRole('status')).toHaveTextContent('Live')
        expect(panel()).toHaveTextContent('From the job working now')
        expect(panel()).toHaveTextContent('2 files read, 0 changed.')
        expect(rows()).toHaveLength(2)
        expect(rows()[0]).toHaveTextContent(/file1\.tssrc\/lib 17 KB Received, file 3:30:05\sPM/)
    })

    it('says a job just started has nothing yet', async () => {
        await openWith(null)

        expect(panel()).toHaveTextContent('Nothing yet')
        expect(panel()).toHaveTextContent('Kavindu has just started.')
    })

    it('says an old job has no data, never zeros', async () => {
        jobsAre([job('r1', 'kavindu')])

        await openWith(null)

        expect(panel()).toHaveTextContent('No data for this job')
        expect(panel()).not.toHaveTextContent('Received')
    })

    it('says an agent without jobs has none', async () => {
        const user = setup()
        await renderDashboard()

        await openData(user, 'Sachini')

        expect(panel()).toHaveTextContent('No jobs yet')
    })

    it('does not say Live once the last change is 2 minutes old', async () => {
        const user = setup()
        await renderDashboard()
        send('r1', ['1'], { fields: { updatedAt: at(15, 37).toISOString() } })

        await openData(user)

        expect(within(panel()).getByRole('status')).not.toHaveTextContent('Live')
        expect(panel()).toHaveTextContent(/Last change 3:30:05\sPM/)
    })

    it('says the connection is lost after 10 seconds, and keeps the rows', async () => {
        await openWith(['1'])
        send('r1', ['1'], { fromCache: true })

        await wait(11_000)

        expect(within(panel()).getByRole('status')).toHaveTextContent('Connection lost')
        expect(team()).toHaveTextContent('Connection lost, waiting to connect')
        expect(team()).toHaveTextContent(/As of 3:40\sPM/)
        expect(rows()).toHaveLength(1)
    })

    it('filters to what was sent, and says when there is none', async () => {
        const user = await openWith(['1'])

        await user.click(within(panel()).getByRole('button', { name: 'Sent' }))

        expect(panel()).toHaveTextContent('Nothing sent yet.')
        expect(within(panel()).getByRole('button', { name: 'Sent' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('puts a new row straight in at the top when nothing is being read', async () => {
        await openWith(['1'])

        send('r1', ['1', '2'])

        expect(rows()).toHaveLength(2)
        expect(within(panel()).queryByRole('button', { name: /^Show \d+ new/ })).not.toBeInTheDocument()
        expect(panel()).toHaveTextContent('New')
    })

    it.each([
        ['the mouse is over the list', async (user: ReturnType<typeof setup>) => user.hover(rows()[0])],
        ['focus is in the list', async () => act(() => rows()[0].focus())],
        [
            'details are open',
            async (user: ReturnType<typeof setup>) => {
                await user.click(rows()[0])
                await user.unhover(rows()[0])
                act(() => rows()[0].blur())
            },
        ],
    ])('holds a new row back while %s', async (_case, read) => {
        const user = await openWith(['1'])
        await read(user)

        send('r1', ['1', '2'])

        expect(within(panel()).getByRole('button', { name: 'Show 1 new' })).toBeInTheDocument()
        expect(panel()).not.toHaveTextContent('file2.ts')
    })

    it('puts the waiting rows in on Show new and focuses the first', async () => {
        const user = await openWith(['1'])
        act(() => rows()[0].focus())
        send('r1', ['1', '2'])

        await user.click(within(panel()).getByRole('button', { name: 'Show 1 new' }))

        expect(rows()).toHaveLength(2)
        expect(rows()[0]).toHaveFocus()
        expect(within(panel()).queryByRole('button', { name: /^Show \d+ new/ })).not.toBeInTheDocument()
    })

    it('never drops a row it has shown', async () => {
        await openWith(['1'])

        const totals = { in: { count: 151, size: 1 }, out: { count: 0, size: 0 }, filesRead: 2, filesChanged: 0, skills: [] }

        send('r1', ['2'], { fields: { totals, packets: [buildPacket({ id: '2', at: at(15, 39).toISOString() })] } })

        expect(rows()).toHaveLength(2)
    })

    it('opens the details of a row, without the job inside a job', async () => {
        const user = await openWith(['1'])

        await user.click(rows()[0])

        expect(panel()).toHaveTextContent('FromThe project’s files')
        expect(panel()).toHaveTextContent('Namesrc/lib/file1.ts')
        expect(panel()).toHaveTextContent('TokensAbout 9K')
        expect(within(panel()).getByRole('button', { name: 'Job r1' })).toBeInTheDocument()
    })

    it('says when only the newest are kept', async () => {
        const totals = { in: { count: 400, size: 1 }, out: { count: 12, size: 1 }, filesRead: 1, filesChanged: 0, skills: [] }
        const user = setup()
        await renderDashboard()
        send('r1', ['1'], { fields: { totals } })

        await openData(user)

        expect(panel()).toHaveTextContent('Only the newest 150 are kept. This job received and sent 412 in all.')
    })
})

describe('the Data tab when the jobs it shows change', () => {
    const alpha = running('alpha', 'kavindu')
    const bravo = running('bravo', 'kavindu')
    const charlie = { ...running('charlie', 'kavindu'), startedAt: at(15, 41).toISOString() }

    // The next tick of the clock renders the new jobs.
    const jobsBecome = async (jobs: IAgentJob[]) => {
        jobsAre(jobs)
        await wait(10_000)
    }

    const openBoth = async () => {
        jobsAre([alpha, bravo])
        const user = setup()
        await renderDashboard()
        await openData(user)
        send('alpha', ['1', '2'])
        send('bravo', ['3', '4'])
        return user
    }

    const rowNames = () => rows().map((row) => row.querySelector('b')?.textContent).sort()

    it('drops the rows of a job that is no longer shown', async () => {
        await openBoth()

        await jobsBecome([alpha, job('bravo', 'kavindu')])

        expect(rowNames()).toEqual(['file1.ts', 'file2.ts'])
    })

    it('shows the next job’s rows alone and at once, also while a row was open', async () => {
        const user = await openBoth()
        await user.click(rows()[0])
        await jobsBecome([job('alpha', 'kavindu'), job('bravo', 'kavindu'), charlie])

        send('charlie', ['7', '8', '9'])

        expect(rowNames()).toEqual(['file7.ts', 'file8.ts', 'file9.ts'])
        expect(within(panel()).queryByRole('button', { name: /^Show \d+ new/ })).not.toBeInTheDocument()
        expect(panel().querySelector('.ai-details')).not.toBeInTheDocument()
    })

    it('drops the waiting rows of a job that left', async () => {
        await openBoth()
        act(() => rows()[0].focus())
        send('bravo', ['3', '4', '5'])

        await jobsBecome([alpha, job('bravo', 'kavindu')])

        expect(within(panel()).queryByRole('button', { name: /^Show \d+ new/ })).not.toBeInTheDocument()
    })

    it('moves focus from a dropped row to the list', async () => {
        await openBoth()
        const dropped = rows().find((row) => row.textContent?.includes('file3.ts'))!
        act(() => dropped.focus())

        await jobsBecome([alpha, job('bravo', 'kavindu')])

        expect(within(panel()).getByRole('list', { name: 'Newest first' })).toHaveFocus()
    })

    it('moves focus to the Data tab when no list is left', async () => {
        await openBoth()
        act(() => rows()[0].focus())

        await jobsBecome([job('alpha', 'kavindu'), job('bravo', 'kavindu'), charlie])

        expect(within(panel()).getByRole('tab', { name: 'Data' })).toHaveFocus()
    })
})

describe('rows the script changes after saving them', () => {
    const read = (id: string, overrides = {}) => buildPacket({ id, name: `src/lib/file${id}.ts`, ...overrides })
    const save = (jobId: string, ...packets: ReturnType<typeof read>[]) =>
        send(jobId, packets.map(({ id }) => id), { fields: { packets } })
    const unpriced = read('1', { tokens: undefined })

    const openData1 = async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await openData(user)
        return user
    }

    it('shows the estimate added later, with the row still open, focused and not new', async () => {
        const user = await openData1()
        save('r1', unpriced)
        await user.click(rows()[0])
        const row = rows()[0]

        save('r1', read('1', { tokens: 1200 }))

        expect(panel()).toHaveTextContent('TokensAbout 1K')
        expect(row).toHaveFocus()
        expect(row).toHaveAttribute('aria-expanded', 'true')
        expect(panel().querySelector('.ai-line.new')).not.toBeInTheDocument()
    })

    it('takes away a row taken back, and no longer holds new ones for its details', async () => {
        const user = await openData1()
        const brief = read('2', { direction: 'out', at: at(15, 31).toISOString() })
        save('r1', read('1'), brief)
        await user.click(rows()[0])

        save('r1', read('1'))
        const focused = document.activeElement
        act(() => (document.activeElement as HTMLElement).blur())
        // The pointer was on the row that went: move it on, then off the list.
        await user.hover(rows()[0])
        await user.unhover(rows()[0])
        save('r1', read('1'), read('3', { at: at(15, 32).toISOString() }))

        expect(focused).toBe(within(panel()).getByRole('list', { name: 'Newest first' }))
        expect(panel()).not.toHaveTextContent('file2.ts')
        expect(rows()).toHaveLength(2)
    })

    it('brings the job view and its largest up to date', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        await user.click(within(panel()).getByRole('button', { name: /^Job d1/ }))
        save('d1', unpriced, read('2', { direction: 'out' }))

        save('d1', read('1', { tokens: 1200 }))

        expect(panel()).toHaveTextContent('about 1K')
        expect(panel()).not.toHaveTextContent('file2.ts')
    })
})

describe('skills used', () => {
    const totals = (skills: string[]) => ({
        in: { count: 1, size: 1 },
        out: { count: 0, size: 0 },
        filesRead: 1,
        filesChanged: 0,
        skills,
    })
    const save = (jobId: string, skills: string[]) => send(jobId, ['1'], { fields: { totals: totals(skills) } })
    const nine = [
        'react-best-practices',
        'break-ui',
        'animate',
        'web-perf',
        'vue',
        'shadcn',
        'fix-layout-shift',
        'composition-patterns',
        'gone-skill',
    ]

    const openWith = async (skills: string[]) => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await openData(user)
        save('r1', skills)
        return user
    }

    const used = () => within(panel()).getByRole('list', { name: 'Skills used' })
    const skill = (name: string) => within(used()).getByRole('button', { name })

    it('lists each by name, and opens what it is for', async () => {
        const user = await openWith(['react-best-practices', 'gone-skill'])

        await user.click(skill('React best practices'))
        await user.click(skill('Gone skill'))

        expect(used()).toHaveTextContent('Vercel’s rules for fast React code'.replace('’', "'"))
        expect(used()).toHaveTextContent('No description')
        expect(skill('Gone skill')).toHaveAttribute('aria-expanded', 'true')
    })

    it('shows 5, then all of them, with focus on the first one added', async () => {
        const user = await openWith(nine)
        const before = within(used()).getAllByRole('button')

        await user.click(within(panel()).getByRole('button', { name: 'Show all 9' }))

        expect(before).toHaveLength(5)
        expect(within(used()).getAllByRole('button')).toHaveLength(9)
        expect(skill('Shadcn')).toHaveFocus()
    })

    it('takes new ones live, leaving an open one open and focused', async () => {
        const user = await openWith(['break-ui'])
        await user.click(skill('Break UI'))

        save('r1', ['break-ui', 'vue'])

        expect(within(used()).getAllByRole('button')).toHaveLength(2)
        expect(skill('Break UI')).toHaveFocus()
        expect(skill('Break UI')).toHaveAttribute('aria-expanded', 'true')
    })

    it('says there are none yet while the job runs', async () => {
        await openWith([])

        expect(panel()).toHaveTextContent('No skills used yet')
    })

    it('says there were none after the job ended, in its view', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        await user.click(within(panel()).getByRole('button', { name: /^Job d1/ }))

        save('d1', [])

        expect(panel()).toHaveTextContent('No skills used in this job')
    })

    it('says nothing of skills for a job without data', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await openData(user)

        send('d1', null)

        expect(panel()).not.toHaveTextContent('Skills used')
    })

    it('names a skill row in full in its details', async () => {
        jobsAre([running('r1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await openData(user)
        const packets = [buildPacket({ kind: 'skill', name: 'break-ui, web-perf' })]
        send('r1', ['1'], { fields: { packets } })

        await user.click(rows()[0])

        expect(rows()[0]).toHaveTextContent('Break UI and 1 more')
        expect(panel()).toHaveTextContent('NameBreak UI, Web performance')
    })
})

describe('views in the panel', () => {
    it('opens a job from the Work tab and comes back to the same place', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        await user.click(within(panel()).getByRole('button', { name: /^Job d1/ }))
        const title = panel().getAttribute('aria-label')
        const back = within(panel()).getByRole('button', { name: 'Back to Kavindu' })
        const hadFocus = document.activeElement === back

        await user.click(back)

        expect(title).toBe('Kavindu’s job')
        expect(hadFocus).toBe(true)
        expect(within(panel()).getByRole('tab', { name: 'Work' })).toHaveAttribute('aria-selected', 'true')
        expect(within(panel()).getByRole('button', { name: /^Job d1/ })).toHaveFocus()
    })

    it('lists a job in time order with what took the most tokens', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        await user.click(within(panel()).getByRole('button', { name: /^Job d1/ }))

        send('d1', ['1', '2'])

        expect(panel()).toHaveTextContent('What took the most tokens')
        expect(panel()).toHaveTextContent('about 9K')
        expect(within(within(panel()).getByRole('list', { name: 'Oldest first' })).getAllByRole('button')).toHaveLength(2)
    })

    it('opens today’s tokens from the middle, most first, and then an agent’s data with a way back', async () => {
        jobsAre([job('d1', 'kavindu'), job('d2', 'tharindu', { tokensByDay: { [toDay(NOW)]: 300_000 } })])
        const user = setup()
        await renderDashboard()
        await user.click(within(team()).getByRole('button', { name: /^\S+ tokens today/ }))
        const first = within(panel()).getAllByRole('listitem')[0].textContent
        await user.click(within(panel()).getByRole('button', { name: /^Kavindu/ }))
        const tab = within(panel()).getByRole('tab', { name: 'Data' }).getAttribute('aria-selected')

        await user.click(within(panel()).getByRole('button', { name: 'Back to Tokens today' }))

        expect(first).toContain('Tharindu')
        expect(tab).toBe('true')
        expect(panel()).toHaveAccessibleName('Tokens today')
        expect(within(panel()).getByRole('button', { name: /^Kavindu/ })).toHaveFocus()
    })

    it('says when nobody has used tokens today', async () => {
        jobsAre([])
        const user = setup()
        await renderDashboard()

        await user.click(within(team()).getByRole('button', { name: /^\S+ tokens today/ }))

        expect(panel()).toHaveTextContent('No tokens used today')
    })

    it('closes everything with Escape from a view on top', async () => {
        jobsAre([job('d1', 'kavindu')])
        const user = setup()
        await renderDashboard()
        await user.click(card('Kavindu'))
        await user.click(within(panel()).getByRole('button', { name: /^Job d1/ }))

        await user.keyboard('{Escape}')
        fireEvent.animationEnd(document.body)
        await wait(1000)

        expect(card('Kavindu')).toHaveFocus()
    })
})
