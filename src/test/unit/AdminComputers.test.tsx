import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deleteDoc, getDocs, onSnapshot, setDoc } from 'firebase/firestore'
import { ComputersSection } from '../../admin/components/computers/ComputersSection'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db, path) => path),
    doc: jest.fn((_db, path, id) => `${path}/${id}`),
    onSnapshot: jest.fn(),
    setDoc: jest.fn(),
    deleteDoc: jest.fn(),
    getDocs: jest.fn(),
}))

interface IListener {
    next: (snapshot: unknown) => void
    fail: (error: Error) => void
}

const listeners: Record<string, IListener> = {}
const unsubscribe = jest.fn()

beforeEach(() => {
    jest.mocked(onSnapshot).mockImplementation(((target: string, _options: unknown, next: IListener['next'], fail: IListener['fail']) => {
        listeners[target] = { next, fail }
        return unsubscribe
    }) as never)
    jest.mocked(getDocs).mockResolvedValue({ docs: [] } as never)
    jest.mocked(setDoc).mockResolvedValue(undefined)
    jest.mocked(deleteDoc).mockResolvedValue(undefined)
})

afterEach(() => {
    jest.useRealTimers()
})

const computer = (data: object = {}) => ({
    id: 'u1',
    data: () => ({ name: 'Office laptop', system: 'linux', version: 'v2', code: 'x', lastSeenAt: { toDate: () => new Date() }, ...data }),
})

const arrive = (docs: ReturnType<typeof computer>[], fromCache = false) =>
    act(() => listeners.agentComputers.next({ docs, metadata: { fromCache } }))

const publish = (version: string) =>
    act(() => listeners['agentBundle/current'].next({ exists: () => true, data: () => ({ version }) }))

const createCommand = async (name: string) => {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Connect a computer' }))
    await user.type(screen.getByLabelText('Computer name'), name)
    await user.click(screen.getByRole('button', { name: 'Create command' }))
    await screen.findByRole('tab', { name: 'Windows' })
    return user
}

const savedCode = () => String(jest.mocked(setDoc).mock.calls[0][0]).split('/')[1]

describe('ComputersSection', () => {
    it('is loading, not empty, until the server answers', () => {
        render(<ComputersSection />)

        arrive([], true)

        expect(screen.getByRole('status', { name: 'Loading computers' })).toBeInTheDocument()
        expect(screen.queryByText(/no computers connected/i)).not.toBeInTheDocument()
    })

    it('says so when there are none', () => {
        render(<ComputersSection />)

        arrive([])

        expect(screen.getByText(/no computers connected/i)).toBeInTheDocument()
    })

    it('shows a failed read as an error, not as an empty list', () => {
        render(<ComputersSection />)

        act(() => listeners.agentComputers.fail(new Error('denied')))

        expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t load/i)
        expect(screen.queryByText(/no computers connected/i)).not.toBeInTheDocument()
    })

    it('lists a computer with its system and last use', () => {
        render(<ComputersSection />)

        arrive([computer()])

        expect(screen.getByRole('listitem')).toHaveTextContent(/Office laptop.*Linux.*Last used just now/)
    })

    it('shows the update command for an older version', () => {
        render(<ComputersSection />)
        publish('v3')

        arrive([computer()])

        expect(screen.getByRole('listitem')).toHaveTextContent('Older version')
        expect(screen.getByRole('listitem')).toHaveTextContent('node ~/.claude/jayarathnatech-team/connect.mjs update')
    })

    it('does not call the published version older', () => {
        render(<ComputersSection />)
        publish('v2')

        arrive([computer()])

        expect(screen.queryByText('Older version')).not.toBeInTheDocument()
    })

    it('removes a computer after confirming and shows the command to run there', async () => {
        const user = userEvent.setup()
        render(<ComputersSection />)
        arrive([computer()])
        await user.click(screen.getByRole('button', { name: 'Remove Office laptop' }))

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))

        expect(deleteDoc).toHaveBeenCalledWith('agentComputers/u1' as never)
        expect(await screen.findByText('node ~/.claude/jayarathnatech-team/connect.mjs remove')).toBeInTheDocument()
    })

    it('says when a computer could not be removed', async () => {
        jest.mocked(deleteDoc).mockRejectedValue(new Error('denied'))
        const user = userEvent.setup()
        render(<ComputersSection />)
        arrive([computer()])
        await user.click(screen.getByRole('button', { name: 'Remove Office laptop' }))

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))

        expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t remove/i)
    })

    it('refuses a name the command cannot carry', async () => {
        const user = userEvent.setup()
        render(<ComputersSection />)
        await user.click(screen.getByRole('button', { name: 'Connect a computer' }))
        await user.type(screen.getByLabelText('Computer name'), 'a$b')

        await user.click(screen.getByRole('button', { name: 'Create command' }))

        expect(screen.getByRole('alert')).toHaveTextContent(/letters/i)
        expect(setDoc).not.toHaveBeenCalled()
    })

    it('shows the command and copies the chosen one', async () => {
        render(<ComputersSection />)
        const user = await createCommand('Laptop')
        await user.click(screen.getByRole('tab', { name: 'Windows' }))

        await user.click(screen.getByRole('button', { name: 'Copy' }))

        expect(await navigator.clipboard.readText()).toContain(`curl.exe -fsSL`)
        expect(await navigator.clipboard.readText()).toContain(`${savedCode()} test-api-key "Laptop"`)
        expect(screen.getByText('Copied.')).toBeInTheDocument()
    })

    it('says the computer is connected when it arrives with the code', async () => {
        render(<ComputersSection />)
        await createCommand('Laptop')
        expect(screen.getByText('Waiting for that computer')).toBeInTheDocument()

        arrive([computer({ name: 'Laptop', code: savedCode() })])

        expect(screen.getByText('Laptop is connected. Open a new Claude Code session there and type /team.')).toBeInTheDocument()
    })

    it('shows an installing computer without an update command', () => {
        render(<ComputersSection />)
        publish('v3')

        arrive([computer({ version: 'installing', connectedAt: { toDate: () => new Date() } })])

        expect(screen.getByRole('listitem')).toHaveTextContent('Installing')
        expect(screen.queryByText('Older version')).not.toBeInTheDocument()
        expect(screen.queryByText(/connect\.mjs update/)).not.toBeInTheDocument()
    })

    it('says the install did not finish 3 minutes after connecting', () => {
        jest.useFakeTimers()
        render(<ComputersSection />)
        arrive([computer({ version: 'installing', connectedAt: { toDate: () => new Date() } })])

        act(() => jest.advanceTimersByTime(3 * 60_000))

        expect(screen.getByRole('listitem')).toHaveTextContent(/did not finish.*same connect command again/i)
    })

    it('says connected only once the install has finished', async () => {
        render(<ComputersSection />)
        await createCommand('Laptop')
        const code = savedCode()

        arrive([computer({ name: 'Laptop', code, version: 'installing', connectedAt: { toDate: () => new Date() } })])

        expect(screen.getByText(/installing the team on Laptop/i)).toBeInTheDocument()
        expect(screen.queryByText(/is connected/)).not.toBeInTheDocument()
        arrive([computer({ name: 'Laptop', code })])
        expect(screen.getByText(/Laptop is connected/)).toBeInTheDocument()
    })

    it('says in the panel that an old unfinished install did not finish', async () => {
        render(<ComputersSection />)
        await createCommand('Laptop')

        arrive([computer({ name: 'Laptop', code: savedCode(), version: 'installing', connectedAt: { toDate: () => new Date(Date.now() - 4 * 60_000) } })])

        await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(/did not finish.*same connect command again/i))
    })

    it('says to keep the panel open and that Node is needed', async () => {
        render(<ComputersSection />)

        await createCommand('Laptop')

        expect(screen.getByText('Keep this panel open until it connects.')).toBeInTheDocument()
        expect(screen.getByRole('dialog')).toHaveTextContent('Node.js 20 or newer')
    })

    it('asks to check the date and time when the code is refused', async () => {
        jest.mocked(setDoc).mockRejectedValue(new Error('permission-denied'))
        const user = userEvent.setup()
        render(<ComputersSection />)
        await user.click(screen.getByRole('button', { name: 'Connect a computer' }))
        await user.type(screen.getByLabelText('Computer name'), 'Laptop')

        await user.click(screen.getByRole('button', { name: 'Create command' }))

        expect(await screen.findByRole('alert')).toHaveTextContent(/date and time are right.*try again/i)
        expect(screen.getByRole('button', { name: 'Create command' })).toBeEnabled()
    })

    it('deletes a code that is saved after the panel was closed', async () => {
        let save = () => {}
        jest.mocked(setDoc).mockReturnValue(new Promise<void>((resolve) => { save = resolve }))
        const user = userEvent.setup()
        render(<ComputersSection />)
        await user.click(screen.getByRole('button', { name: 'Connect a computer' }))
        await user.type(screen.getByLabelText('Computer name'), 'Laptop')
        await user.click(screen.getByRole('button', { name: 'Create command' }))
        await user.click(screen.getByRole('button', { name: 'Close' }))

        await act(async () => save())

        expect(deleteDoc).toHaveBeenCalledWith(`agentConnectCodes/${savedCode()}` as never)
    })

    it('says what a computer already in the list needs, in the steps and when time runs out', async () => {
        jest.useFakeTimers()
        render(<ComputersSection />)
        fireEvent.click(screen.getByRole('button', { name: 'Connect a computer' }))
        fireEvent.change(screen.getByLabelText('Computer name'), { target: { value: 'Laptop' } })
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create command' }))
        })
        expect(screen.getByRole('dialog')).toHaveTextContent(/already in the list.*update command.*remove it/i)
        expect(screen.getByRole('dialog')).toHaveTextContent('about 10 minutes')

        act(() => jest.advanceTimersByTime(10 * 60_000))

        expect(screen.getByText(/time ran out.*already in the list.*update command.*remove it/i)).toBeInTheDocument()
    })

    it('moves focus to the status line when the computer connects', async () => {
        render(<ComputersSection />)
        await createCommand('Laptop')

        arrive([computer({ name: 'Laptop', code: savedCode() })])

        expect(screen.getByText(/Laptop is connected/)).toHaveFocus()
    })

    it('deletes the code when closed before use', async () => {
        render(<ComputersSection />)
        const user = await createCommand('Laptop')

        await user.click(screen.getByRole('button', { name: 'Close' }))

        expect(deleteDoc).toHaveBeenCalledWith(`agentConnectCodes/${savedCode()}` as never)
    })

    it('offers a new command when the time runs out', async () => {
        jest.useFakeTimers()
        render(<ComputersSection />)
        fireEvent.click(screen.getByRole('button', { name: 'Connect a computer' }))
        fireEvent.change(screen.getByLabelText('Computer name'), { target: { value: 'Laptop' } })
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Create command' }))
        })

        act(() => jest.advanceTimersByTime(15 * 60_000))

        expect(screen.getByText(/time ran out/i)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Create a new command' })).toBeInTheDocument()
        await waitFor(() => expect(deleteDoc).toHaveBeenCalledWith(`agentConnectCodes/${savedCode()}` as never))
    })

    it('stops listening when it goes', () => {
        const { unmount } = render(<ComputersSection />)

        unmount()

        expect(unsubscribe).toHaveBeenCalledTimes(2)
    })
})
