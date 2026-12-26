import { useCallback, useRef, useState } from 'react'
import type { IAgentView, IPanelView, IStackEntry } from './props'

/** The views of the AI team's panel, one on another. */
export const usePanelStack = () => {
    const [stack, setStack] = useState<IStackEntry[]>([])
    const opened = useRef(0)

    const keyed = (view: IPanelView): IStackEntry => ({ ...view, key: `view-${(opened.current += 1)}` })

    const open = (view: IPanelView) => {
        const entry = keyed(view)
        setStack([entry])
    }

    const push = (view: IPanelView, from: string, scroll: number) => {
        const entry = keyed(view)
        setStack((views) => [...views.slice(0, -1), { ...views[views.length - 1], from, scroll }, entry])
    }

    const back = useCallback(() => setStack((views) => views.slice(0, -1)), [])
    const close = useCallback(() => setStack([]), [])

    const setTab = (key: string, tab: IAgentView) =>
        setStack((views) => views.map((view) => (view.key === key && view.type === 'agent' ? { ...view, tab } : view)))

    return { stack, open, push, back, close, setTab }
}
