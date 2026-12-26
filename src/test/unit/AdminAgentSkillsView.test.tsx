import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { AgentPanel } from '../../admin/components/dashboard/agents/AgentPanel'
import { usePanelStack } from '../../admin/components/dashboard/agents/usePanelStack'
import { skillName } from '../../admin/components/dashboard/agents/skillName'
import { summariseTeam } from '../../lib/agentMetrics'
import { skillsOf } from '../../lib/agentSkills'
import { createPacketStore } from '../../lib/useAgentPackets'
import { useAgentSkills } from '../../lib/useAgentSkills'
import type { AgentKey } from '../../types'

jest.mock('../../lib/useAgentSkills', () => ({ useAgentSkills: jest.fn() }))

const NOW = new Date(2026, 11, 26, 15, 40)
const team = summariseTeam([], [], NOW)
const summaryOf = (key: AgentKey) => team.agents.find((agent) => agent.agent === key)!

const SKILLS = skillsOf('dilini')
const TOTAL = SKILLS.length

let off: ReadonlySet<string> | null
let error: boolean
const retry = jest.fn()
const setSkills = jest.fn<(ids: string[], isOn: boolean) => Promise<void>>()

interface IDeferred {
    resolve: () => void
    reject: () => void
}

/** One unanswered write per call, in order. */
let writes: IDeferred[]

const store = createPacketStore()

/** Opens and closes the panel as the team view does, on the agent it is given. */
const Harness = ({ agent }: { agent: AgentKey | null }) => {
    const { stack, open, push, back, close, setTab } = usePanelStack()

    useEffect(() => {
        if (agent) open({ type: 'agent', index: team.agents.indexOf(summaryOf(agent)), tab: 'work' })
        else close()
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only another agent opens anew.
    }, [agent])

    return (
        <AgentPanel
            team={team}
            stack={stack}
            now={NOW}
            sentBackUnknown={false}
            store={store}
            lostSince={null}
            onPush={push}
            onBack={back}
            onTab={setTab}
            onClose={close}
        />
    )
}

const panel = (key: AgentKey | null) => <Harness agent={key} />

const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })

const openSkills = async () => {
    const view = render(panel('dilini'))
    const user = setup()
    await user.click(screen.getByRole('tab', { name: 'Skills' }))
    return { user, update: () => view.rerender(panel('dilini')), show: (key: AgentKey | null) => view.rerender(panel(key)) }
}

const switchOf = (id: string) => screen.getByRole('switch', { name: skillName(id) })
const rowOf = (id: string) => switchOf(id).closest('li')!
const count = () => screen.getByRole('status')
const [first, second] = SKILLS.map((skill) => skill.id)
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms))
const answer = (write: number, how: keyof IDeferred = 'resolve') => act(async () => writes[write][how]())

describe('Skills in the agent panel', () => {
    beforeEach(() => {
        jest.useFakeTimers({ now: NOW })
        off = new Set()
        error = false
        writes = []
        retry.mockReset()
        setSkills.mockReset()
        setSkills.mockImplementation(
            () => new Promise<void>((resolve, reject) => writes.push({ resolve, reject: () => reject(new Error('denied')) })),
        )
        jest.mocked(useAgentSkills).mockReset()
        jest.mocked(useAgentSkills).mockImplementation(() => ({ off, error, setSkills, retry }))
    })

    afterEach(() => {
        jest.useRealTimers()
    })

    it('opens on Work and does not listen to the skills there', () => {
        render(panel('dilini'))

        expect(screen.getByRole('tab', { name: 'Work' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tabpanel', { name: 'Work' })).toHaveTextContent('Efficiency')
        expect(useAgentSkills).not.toHaveBeenCalled()
    })

    it.each<[string, AgentKey | null]>([['the same agent', 'dilini'], ['another agent', 'sachini']])(
        'starts on Work again when %s is opened next',
        async (_, next) => {
            const { show } = await openSkills()
            show(null)

            show(next)

            expect(screen.getByRole('tab', { name: 'Work' })).toHaveAttribute('aria-selected', 'true')
        },
    )

    it.each([
        ['{ArrowRight}', 'Data'],
        ['{ArrowLeft}', 'Skills'],
        ['{End}', 'Skills'],
        ['{ArrowRight}{ArrowRight}', 'Skills'],
        ['{ArrowRight}{ArrowRight}{ArrowRight}', 'Work'],
        ['{End}{Home}', 'Work'],
    ])('moves and selects with %s', async (keys, name) => {
        render(panel('dilini'))
        const user = setup()
        screen.getByRole('tab', { name: 'Work' }).focus()

        await user.keyboard(keys)

        const tab = screen.getByRole('tab', { name })
        expect(tab).toHaveFocus()
        expect(tab).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tabpanel', { name })).toHaveAttribute('id', tab.getAttribute('aria-controls'))
    })

    it('goes from Close to the selected tab, the view, the button, then each switch and link', async () => {
        const { user } = await openSkills()
        screen.getByRole('button', { name: 'Close' }).focus()
        const stops: (Element | null)[] = []

        for (let step = 0; step < 5; step += 1) {
            await user.tab()
            stops.push(document.activeElement)
        }

        expect(stops).toEqual([
            screen.getByRole('tab', { name: 'Skills' }),
            screen.getByRole('tabpanel', { name: 'Skills' }),
            screen.getByRole('button', { name: 'Turn all off' }),
            switchOf(first),
            within(rowOf(first)).getByRole('link'),
        ])
    })

    it('keeps Tab inside the panel from the last control', async () => {
        const { user } = await openSkills()
        const links = screen.getAllByRole('link')
        links[links.length - 1].focus()

        await user.tab()

        expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    })

    it('shows each skill with its state, source and id', async () => {
        off = new Set([second])

        await openSkills()

        expect(count()).toHaveTextContent(`${TOTAL - 1} of ${TOTAL} on`)
        expect(switchOf(first)).toBeChecked()
        expect(switchOf(second)).not.toBeChecked()
        expect(switchOf(first)).toHaveAttribute('title', first)
        expect(switchOf(first)).toHaveAccessibleDescription(SKILLS[0].about)
        const link = within(rowOf(first)).getByRole('link')
        expect(link).toHaveAttribute('href', `https://github.com/${SKILLS[0].repo}`)
        expect(link).toHaveAccessibleName(/, \d+K stars.*on GitHub, opens in a new tab/)
        expect(screen.getByText('Dilini uses the skills that are on, starting with the next job.')).toBeInTheDocument()
    })

    it('calls our own skill that, without a link', async () => {
        render(panel('senuri'))

        await setup().click(screen.getByRole('tab', { name: 'Skills' }))

        const row = switchOf('pinterest-references').closest('li')!
        expect(row).toHaveTextContent('Our own')
        expect(within(row).queryByRole('link')).not.toBeInTheDocument()
    })

    it('shows the names while loading, without saying on or off', async () => {
        off = null

        await openSkills()

        expect(count()).toHaveTextContent('Loading skills')
        expect(screen.getByText(skillName(first))).toBeInTheDocument()
        expect(screen.queryByRole('switch')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /turn all/i })).not.toBeInTheDocument()
    })

    it('replaces the list when the skills did not load', async () => {
        off = null
        error = true

        await openSkills()

        expect(screen.getByRole('alert')).toHaveTextContent('The skills did not load')
        expect(screen.queryByText(skillName(first))).not.toBeInTheDocument()
    })

    it('tries again and keeps focus in the panel when the button goes', async () => {
        off = null
        error = true
        const { user, update } = await openSkills()
        retry.mockImplementation(() => {
            error = false
        })
        await user.click(screen.getByRole('button', { name: 'Try again' }))

        update()

        expect(retry).toHaveBeenCalledTimes(1)
        expect(screen.getByRole('tabpanel', { name: 'Skills' })).toHaveFocus()
    })

    it('keeps the list and says it may be out of date when the listener fails later', async () => {
        const { update } = await openSkills()
        error = true

        update()

        expect(screen.getByRole('alert')).toHaveTextContent('This list may be out of date')
        expect(switchOf(first)).toBeChecked()
    })

    it('asks again from the out of date notice', async () => {
        error = true
        const { user } = await openSkills()

        await user.click(screen.getByRole('button', { name: 'Try again' }))

        expect(retry).toHaveBeenCalledTimes(1)
    })

    it('moves the switch and the count at once, and says it is saving', async () => {
        const { user } = await openSkills()

        await user.click(switchOf(first))

        expect(setSkills).toHaveBeenCalledWith([first], false)
        expect(switchOf(first)).not.toBeChecked()
        expect(switchOf(first)).toHaveAttribute('aria-busy', 'true')
        expect(rowOf(first)).toHaveTextContent('Saving')
        expect(count()).toHaveTextContent(`${TOTAL - 1} of ${TOTAL} on`)
    })

    it('writes once however often a saving switch is tapped', async () => {
        const { user } = await openSkills()

        await user.tripleClick(switchOf(first))

        expect(setSkills).toHaveBeenCalledTimes(1)
        expect(switchOf(first)).toHaveFocus()
    })

    it.each(['{Enter}', ' '])('switches with the %j key', async (key) => {
        const { user } = await openSkills()
        switchOf(first).focus()

        await user.keyboard(key)

        expect(setSkills).toHaveBeenCalledWith([first], false)
    })

    it('stops saying saving once saved', async () => {
        const { user, update } = await openSkills()
        await user.click(switchOf(first))
        off = new Set([first])

        await answer(0)
        update()

        expect(switchOf(first)).not.toBeChecked()
        expect(rowOf(first)).not.toHaveTextContent('Saving')
        expect(switchOf(first)).not.toHaveAttribute('aria-busy')
    })

    it.each<[string[], string]>([[[], 'on'], [[first], 'off']])(
        'moves a rejected switch back and says so (off: %j)',
        async (ids, state) => {
            off = new Set(ids)
            const { user } = await openSkills()
            await user.click(switchOf(first))

            await answer(0, 'reject')

            expect(switchOf(first).getAttribute('aria-checked')).toBe(String(state === 'on'))
            expect(within(rowOf(first)).getByRole('alert')).toHaveTextContent(
                `Not saved, so this skill is still ${state}. Try again.`,
            )
        },
    )

    it('drops the message on the next tap of that switch', async () => {
        const { user } = await openSkills()
        await user.click(switchOf(first))
        await answer(0, 'reject')

        await user.click(switchOf(first))

        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('says it is still saving after 10 seconds and leaves the switch', async () => {
        const { user } = await openSkills()
        await user.click(switchOf(first))

        await wait(10_000)

        expect(rowOf(first)).toHaveTextContent('Still saving, check your connection')
        expect(switchOf(first)).not.toBeChecked()
    })

    it('keeps two rows saving at once apart', async () => {
        const { user } = await openSkills()
        await user.click(switchOf(first))
        await user.click(switchOf(second))
        off = new Set([second])

        await answer(0, 'reject')

        expect(switchOf(first)).toBeChecked()
        expect(switchOf(second)).not.toBeChecked()
        expect(rowOf(second)).toHaveTextContent('Saving')
    })

    it('remembers a write that is still waiting after a look at Work', async () => {
        const { user } = await openSkills()
        await user.click(switchOf(first))
        await user.click(screen.getByRole('tab', { name: 'Work' }))

        await user.click(screen.getByRole('tab', { name: 'Skills' }))

        expect(switchOf(first)).not.toBeChecked()
        expect(switchOf(first)).toHaveAttribute('aria-busy', 'true')
    })

    it('reports a write rejected while the panel was closed', async () => {
        const { user, show } = await openSkills()
        await user.click(switchOf(first))
        show(null)
        await answer(0, 'reject')
        show('dilini')

        fireEvent.click(screen.getByRole('tab', { name: 'Skills' }))

        expect(within(rowOf(first)).getByRole('alert')).toHaveTextContent('Not saved')
    })

    it.each<[string, string[], string[], boolean]>([
        ['Turn all off', [], SKILLS.map((skill) => skill.id), false],
        ['Turn all on', [first, second], [first, second], true],
    ])('sends only the ids that change on %s', async (name, ids, sent, isOn) => {
        off = new Set(ids)
        const { user } = await openSkills()

        await user.click(screen.getByRole('button', { name }))

        expect(setSkills).toHaveBeenCalledWith(sent, isOn)
        expect(count()).toHaveTextContent(`${isOn ? TOTAL : 0} of ${TOTAL} on`)
    })

    it('says who works without skills when all are off', async () => {
        off = new Set(SKILLS.map((skill) => skill.id))

        await openSkills()

        expect(screen.getByText('All skills are off, so Dilini works without them from the next job.')).toBeInTheDocument()
    })

    it('ignores every tap while saving all, without dropping focus', async () => {
        const { user } = await openSkills()
        await user.click(screen.getByRole('button', { name: 'Turn all off' }))
        const saving = screen.getByRole('button', { name: 'Saving' })

        await user.click(saving)
        await user.click(switchOf(first))
        saving.focus()

        expect(setSkills).toHaveBeenCalledTimes(1)
        expect(saving).toHaveAttribute('aria-disabled', 'true')
        expect(saving).toHaveFocus()
    })

    it('says saving all is taking long after 10 seconds', async () => {
        const { user } = await openSkills()
        await user.click(screen.getByRole('button', { name: 'Turn all off' }))

        await wait(10_000)

        expect(screen.getByText('Still saving, check your connection.')).toBeInTheDocument()
    })

    it('puts everything back when saving all is rejected', async () => {
        const { user } = await openSkills()
        await user.click(screen.getByRole('button', { name: 'Turn all off' }))

        await answer(0, 'reject')

        expect(count()).toHaveTextContent(`${TOTAL} of ${TOTAL} on`)
        expect(screen.getByRole('alert')).toHaveTextContent('Not saved, so nothing was changed. Try again.')
    })

    it('ends with all on when one row is still saving off', async () => {
        const { user, update } = await openSkills()
        await user.click(switchOf(first))
        await user.click(screen.getByRole('button', { name: 'Turn all on' }))
        off = new Set()

        await answer(0)
        await answer(1)
        update()

        expect(setSkills).toHaveBeenLastCalledWith([first], true)
        expect(switchOf(first)).toBeChecked()
        expect(screen.queryByText('Saving')).not.toBeInTheDocument()
    })
})

describe('skillName', () => {
    it.each([
        ['ui-ux-pro-max', 'UI UX pro max'],
        ['emil-design-eng', 'Emil design engineering'],
        ['javascript-typescript-jest', 'JavaScript TypeScript Jest'],
        ['audit-xls', 'Audit Excel'],
        ['nextjs-gha', 'Next.js GitHub Actions'],
        ['ai-sdk-essentials', 'AI SDK essentials'],
        ['pr-writer', 'PR writer'],
        ['sql-code-review', 'SQL code review'],
        ['tdd-with-pest', 'TDD with Pest'],
        ['a11y-audit', 'Accessibility audit'],
    ])('reads %s as words', (id, name) => {
        expect(skillName(id)).toBe(name)
    })
})
