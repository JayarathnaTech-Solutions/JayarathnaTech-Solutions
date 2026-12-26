import { useLayoutEffect, useRef, type RefObject } from 'react'

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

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

interface ISection {
    height: number
    content: string
}

/**
 * Keeps the reader's line where it is when new content makes a child of
 * `sections` grow: when that child is out of view above, or a list below is
 * being read. Growth from the reader's own presses, with the same content, is
 * left to show. `contents` has one entry per child, and a child must be there
 * while it is still empty, or its first growth isn't seen.
 */
export const useHoldPlace = (
    sections: RefObject<HTMLElement | null>,
    bodyRef: RefObject<HTMLElement | null>,
    contents: string[],
) => {
    const before = useRef<ISection[] | null>(null)

    // One pass for all of them: they can grow at once, and each moves what is under it.
    useLayoutEffect(() => {
        const body = bodyRef.current
        if (!sections.current || !body) return
        const children = [...sections.current.children] as HTMLElement[]
        const now = children.map((child, index) => ({ height: child.offsetHeight, content: contents[index] }))
        const last = before.current
        before.current = now
        if (!last) return

        const top = body.getBoundingClientRect().top
        const growth = now.map(({ height }, index) => height - last[index].height)
        const isReading = isReadingBelow(body, sum(growth))
        const held = growth.filter((grown, index) => {
            if (grown <= 0 || now[index].content === last[index].content) return false
            const bottomBefore = children[index].getBoundingClientRect().bottom - sum(growth.slice(0, index + 1))
            return isReading || bottomBefore < top
        })
        if (held.length) body.scrollTop += sum(held)
    })
}
