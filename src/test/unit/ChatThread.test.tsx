import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, render, screen } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { ChatThread } from '../../components/ChatThread'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn(),
    query: jest.fn(),
    orderBy: jest.fn(),
    onSnapshot: jest.fn(),
}))

const LOG_HEIGHT = 900

const messagesSnapshot = (texts: string[]) => ({
    docs: texts.map((text, index) => ({
        id: `message${index}`,
        data: () => ({
            senderId: 'customer1',
            senderEmail: 'customer@example.com',
            senderName: 'Test Customer',
            senderRole: 'customer',
            text,
            createdAt: '2026-12-10T06:00:00.000Z',
        }),
    })),
})

// jsdom does no layout: it has no scrollIntoView and every height is 0.
const scrollIntoView = jest.fn()

const renderThread = () => {
    const listener: { push?: (snapshot: unknown) => void } = {}
    jest.mocked(onSnapshot).mockImplementation(((_query: unknown, onNext: (snapshot: unknown) => void) => {
        listener.push = onNext
        return () => {}
    }) as never)

    render(
        <ChatThread
            engagementId="eng1"
            senderId="admin1"
            senderEmail="admin@example.com"
            senderName="Test Admin"
            senderRole="admin"
        />,
    )

    return { receive: (texts: string[]) => act(() => listener.push?.(messagesSnapshot(texts))) }
}

describe('ChatThread', () => {
    beforeEach(() => {
        Element.prototype.scrollIntoView = scrollIntoView
        jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(LOG_HEIGHT)
    })

    afterEach(() => {
        jest.restoreAllMocks()
        delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    // scrollIntoView also scrolls every parent, so opening an engagement
    // jumped the whole page down to the chat.
    it('never scrolls the page when messages load', () => {
        const thread = renderThread()

        thread.receive(['Hello'])

        expect(screen.getByText('Hello')).toBeInTheDocument()
        expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('shows the newest message inside the chat box', () => {
        const thread = renderThread()
        thread.receive(['Hello'])
        const log = screen.getByRole('log', { name: 'Messages' })
        log.scrollTop = 0

        thread.receive(['Hello', 'Any news?'])

        expect(log.scrollTop).toBe(LOG_HEIGHT)
    })

    it('renders an empty conversation', () => {
        const thread = renderThread()

        thread.receive([])

        expect(screen.getByText('No messages yet — say hello.')).toBeInTheDocument()
    })
})
