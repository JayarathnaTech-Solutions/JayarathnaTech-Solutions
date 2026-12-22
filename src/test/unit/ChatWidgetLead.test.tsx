import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChatWidget } from '../../components/ChatWidget'
import { sendContactEmail } from '../../lib/contactEmail'
import { renderAtRoute } from '../support/render'

jest.mock('../../lib/contactEmail', () => ({ sendContactEmail: jest.fn() }))

const chatUntilAskedForDetails = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Open chat' }))
    for (const question of ['Do you build shops?', 'How much is one?']) {
        await user.type(screen.getByPlaceholderText('Ask about our services...'), question)
        await user.click(screen.getByRole('button', { name: 'Send message' }))
    }
    await user.type(await screen.findByPlaceholderText('Your name'), 'Jane Doe')
    await user.type(screen.getByPlaceholderText('Your email'), 'jane@example.com')
}

describe('ChatWidget contact details', () => {
    beforeEach(() => {
        sessionStorage.clear()
        // jsdom has no scrolling.
        Element.prototype.scrollTo = jest.fn() as never
        globalThis.fetch = jest.fn<typeof fetch>(
            async () => ({ ok: true, json: async () => ({ reply: 'Yes, we do.' }) }) as Response,
        )
    })

    it('emails the visitor’s details with the conversation', async () => {
        jest.mocked(sendContactEmail).mockResolvedValue()
        const user = userEvent.setup()
        renderAtRoute(<ChatWidget />, '/')
        await chatUntilAskedForDetails(user)

        await user.click(screen.getByRole('button', { name: 'Send my info' }))

        expect(await screen.findByText(/we’ve got your info/i)).toBeInTheDocument()
        const sent = Object.fromEntries(jest.mocked(sendContactEmail).mock.calls[0][0])
        expect(sent).toMatchObject({
            name: 'Jane Doe',
            email: 'jane@example.com',
            message: expect.stringContaining('Do you build shops?'),
        })
    })

    it('keeps the details on screen when the email fails', async () => {
        jest.mocked(sendContactEmail).mockRejectedValue(new Error('network down'))
        const user = userEvent.setup()
        renderAtRoute(<ChatWidget />, '/')
        await chatUntilAskedForDetails(user)

        await user.click(screen.getByRole('button', { name: 'Send my info' }))

        expect(await screen.findByRole('button', { name: 'Send my info' })).toBeEnabled()
        expect(screen.getByPlaceholderText('Your name')).toHaveValue('Jane Doe')
    })
})
