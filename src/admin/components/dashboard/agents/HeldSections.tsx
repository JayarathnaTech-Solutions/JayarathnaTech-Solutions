import { useRef, type ReactNode, type RefObject } from 'react'
import { useHoldPlace } from './useHoldPlace'

interface IHeldSectionsProps {
    /** What each child shows, as text that changes when the data does. */
    contents: string[]
    bodyRef: RefObject<HTMLDivElement | null>
    /** One element per entry of `contents`. */
    children: ReactNode
}

/** Sections above a packet list that may grow without moving what is being read. */
export const HeldSections = ({ contents, bodyRef, children }: IHeldSectionsProps) => {
    const sections = useRef<HTMLDivElement>(null)
    useHoldPlace(sections, bodyRef, contents)

    return <div ref={sections}>{children}</div>
}
