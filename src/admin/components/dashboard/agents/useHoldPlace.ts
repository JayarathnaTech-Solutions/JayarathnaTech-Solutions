import { useLayoutEffect, useRef, type RefObject } from 'react'

/** Whether an open row was in view before what is above it grew. */
const hasOpenRowInView = (list: Element, body: HTMLElement, grown: number) => {
    const view = body.getBoundingClientRect()
    return [...list.querySelectorAll('[aria-expanded="true"]')].some((button) => {
        const row = (button.closest('li') ?? button).getBoundingClientRect()
        return row.bottom - grown > view.top && row.top - grown < view.bottom
    })
}

/** Whether someone is in a packet list below: a row of it under the mouse, with focus or open. */
const isReadingBelow = (body: HTMLElement, grown: number) =>
    [...body.querySelectorAll('.ai-packets')].some(
        (list) =>
            list.matches(':hover') || list.contains(document.activeElement) || hasOpenRowInView(list, body, grown),
    )

/**
 * Keeps the reader's line where it is when new content makes `section` grow:
 * when it is out of view above, or a list below it is being read. Growth from
 * the reader's own presses, with the same `content`, is left to show. `section`
 * must be there while it is still empty, or its first growth isn't seen.
 */
export const useHoldPlace = (
    section: RefObject<HTMLElement | null>,
    bodyRef: RefObject<HTMLElement | null>,
    content: string,
) => {
    const before = useRef<{ height: number; content: string } | null>(null)

    useLayoutEffect(() => {
        const element = section.current
        const body = bodyRef.current
        if (!element || !body) return
        const height = element.offsetHeight
        const grown = before.current ? height - before.current.height : 0
        if (grown > 0 && before.current?.content !== content) {
            const isAbove = element.getBoundingClientRect().bottom - grown < body.getBoundingClientRect().top
            if (isAbove || isReadingBelow(body, grown)) body.scrollTop += grown
        }
        before.current = { height, content }
    })
}
