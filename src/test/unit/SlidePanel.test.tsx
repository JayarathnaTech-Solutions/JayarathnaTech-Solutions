import { describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { SlidePanel } from '../../components/SlidePanel'

const Harness = () => {
    const [open, setOpen] = useState(false)
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>Open panel</button>
            <button type="button">Behind</button>
            <SlidePanel open={open} title="Details" onClose={() => setOpen(false)}>
                <input aria-label="Name" />
                <button type="button">Save</button>
                <button type="button" disabled>Delete</button>
            </SlidePanel>
        </>
    )
}

const openPanel = async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open panel' }))
    return user
}

describe('SlidePanel', () => {
    it('keeps Tab inside, going from the last control to the close button', async () => {
        const user = await openPanel()
        screen.getByRole('button', { name: 'Save' }).focus()

        await user.tab()

        expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    })

    it('keeps Shift+Tab inside, going from the close button to the last control', async () => {
        const user = await openPanel()

        await user.tab({ shift: true })

        expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()
    })

    it('brings Shift+Tab inside after a click on plain text', async () => {
        const user = await openPanel()
        await user.click(screen.getByRole('heading', { name: 'Details' }))

        await user.tab({ shift: true })

        expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()
    })

    it.each([
        ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
        ['the close button', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Close' }))],
    ])('returns focus to what opened it after %s', async (_way, close) => {
        const user = await openPanel()

        await close(user)

        expect(screen.getByRole('button', { name: 'Open panel' })).toHaveFocus()
    })
})

describe('SlidePanel with a way back', () => {
    it('has no back button unless it is given one', async () => {
        await openPanel()

        expect(screen.queryByRole('button', { name: /^Back/ })).not.toBeInTheDocument()
    })

    it('goes back on its button', async () => {
        const onBack = jest.fn()
        const user = userEvent.setup()
        render(
            <SlidePanel open title="Job" onClose={() => {}} onBack={onBack} backLabel="Back to Kavindu">
                Text
            </SlidePanel>,
        )

        await user.click(screen.getByRole('button', { name: 'Back to Kavindu' }))

        expect(onBack).toHaveBeenCalledTimes(1)
    })
})
