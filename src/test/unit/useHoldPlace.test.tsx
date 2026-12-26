import { useRef } from 'react'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import { useHoldPlace } from '../../admin/components/dashboard/agents/useHoldPlace'

const BODY_HEIGHT = 600

interface IPanelProps {
    /** The height of the section above the list. */
    height: number
    content: string
    /** The same for a second section, under the first. */
    second?: { height: number; content: string }
    /** How far the panel is scrolled. */
    scrolled?: number
    isOpen?: boolean
    /** Where the row is before the section grows. */
    rowTop?: number
}

// jsdom has no layout, so each element says where it is through data attributes.
const Panel = ({ height, content, second = { height: 0, content: '' }, scrolled = 0, isOpen = false, rowTop = 300 }: IPanelProps) => {
    const body = useRef<HTMLDivElement>(null)
    const sections = useRef<HTMLDivElement>(null)
    useHoldPlace(sections, body, [content, second.content])

    return (
        <div ref={body} data-testid="body" data-top={0} data-height={BODY_HEIGHT}>
            <div ref={sections}>
                <div data-top={-scrolled} data-height={height} />
                <div data-top={height - scrolled} data-height={second.height} />
            </div>
            <ul className="ai-packets">
                <li data-top={rowTop + height + second.height - scrolled} data-height={80}>
                    <button type="button" aria-expanded={isOpen}>
                        Row
                    </button>
                </li>
            </ul>
        </div>
    )
}

const fakeLayout = () => {
    const read = (element: Element, name: string) => Number((element as HTMLElement).dataset[name] ?? 0)
    jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return read(this, 'height')
    })
    jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        return new DOMRect(0, read(this, 'top'), 0, read(this, 'height'))
    })
}

const growFrom = (before: IPanelProps, after: Partial<IPanelProps>, prepare?: () => void) => {
    fakeLayout()
    const { rerender } = render(<Panel {...before} />)
    prepare?.()
    rerender(<Panel {...before} {...after} />)
    return screen.getByTestId('body').scrollTop
}

describe('useHoldPlace', () => {
    afterEach(() => {
        jest.restoreAllMocks()
    })

    it('holds the place of an open row in view when the section above grows', () => {
        const moved = growFrom({ height: 100, content: 'a', isOpen: true }, { height: 156, content: 'a,b' })

        expect(moved).toBe(56)
    })

    it('holds it when the section was empty and appears', () => {
        const moved = growFrom({ height: 0, content: '', isOpen: true }, { height: 246, content: 'a' })

        expect(moved).toBe(246)
    })

    it('holds an open row low in view when two sections grow at once', () => {
        const before = { height: 100, content: 'a', second: { height: 0, content: '' }, isOpen: true, rowTop: 450 }

        const moved = growFrom(before, { height: 156, content: 'a,b', second: { height: 246, content: 'c' } })

        expect(moved).toBe(302)
    })

    it('holds what is read in the second section when the first one, out of view, grows', () => {
        const before = { height: 100, content: 'a', second: { height: 200, content: 'c' }, scrolled: 150 }

        const moved = growFrom(before, { height: 156, content: 'a,b' })

        expect(moved).toBe(56)
    })

    it('holds the place of a row with focus', () => {
        const moved = growFrom({ height: 100, content: 'a' }, { height: 156, content: 'a,b' }, () =>
            screen.getByRole('button').focus(),
        )

        expect(moved).toBe(56)
    })

    it.each([
        ['no row is being read', { height: 100, content: 'a' }, { height: 156, content: 'a,b' }],
        ['the open row is out of view', { height: 100, content: 'a', isOpen: true, rowTop: 700 }, { height: 156, content: 'a,b' }],
        ['the reader opened something in the section', { height: 100, content: 'a', isOpen: true }, { height: 156 }],
        ['the section gets smaller', { height: 156, content: 'a,b', isOpen: true }, { height: 100, content: 'a' }],
    ])('moves nothing when %s', (_case, before, after) => {
        const moved = growFrom(before, after)

        expect(moved).toBe(0)
    })

    it('moves nothing the first time it is shown', () => {
        fakeLayout()

        render(<Panel height={100} content="a" isOpen />)

        expect(screen.getByTestId('body').scrollTop).toBe(0)
    })
})
