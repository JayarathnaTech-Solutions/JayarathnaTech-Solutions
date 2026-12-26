import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { ArrowLeft } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEscapeKey } from '../lib/useEscapeKey'

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'

// Tab would otherwise walk out into the page hidden behind the panel.
const keepFocusInside = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return
    const panel = event.currentTarget
    const controls = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (control) => !control.matches(':disabled') && (control.checkVisibility?.() ?? true),
    )
    const first = controls[0]
    const last = controls[controls.length - 1]
    const active = document.activeElement

    if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last?.focus()
    } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first?.focus()
    }
}

export function SlidePanel({
    open,
    title,
    onClose,
    children,
    onBack,
    backLabel = 'Back',
    backRef,
    bodyRef,
}: {
    open: boolean
    title: string
    onClose: () => void
    children: ReactNode
    /** Given while there is a view under this one. */
    onBack?: () => void
    backLabel?: string
    backRef?: RefObject<HTMLButtonElement | null>
    /** The part that scrolls. */
    bodyRef?: RefObject<HTMLDivElement | null>
}) {
    const closeButtonRef = useRef<HTMLButtonElement>(null)

    useEscapeKey(open, onClose)

    useEffect(() => {
        if (!open) return
        const opener = document.activeElement
        closeButtonRef.current?.focus()
        return () => {
            // A line of a drawing can open the panel too.
            if ((opener instanceof HTMLElement || opener instanceof SVGElement) && opener.isConnected) opener.focus()
        }
    }, [open])

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <motion.div
                        className="absolute inset-0 bg-slate-950/50"
                        onClick={onClose}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    />
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-label={title}
                        // Focusable so a click on plain text leaves focus in the panel.
                        tabIndex={-1}
                        onKeyDown={keepFocusInside}
                        className="relative flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl outline-none"
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    >
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                            {onBack && (
                                <button
                                    ref={backRef}
                                    type="button"
                                    onClick={onBack}
                                    aria-label={backLabel}
                                    className="-my-2 -ml-3.5 mr-1 grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:text-slate-900"
                                >
                                    <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
                                </button>
                            )}
                            <h2 className="mr-auto text-lg font-semibold">{title}</h2>
                            <button
                                ref={closeButtonRef}
                                type="button"
                                onClick={onClose}
                                aria-label="Close"
                                className="-my-2 -mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:text-slate-900"
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6 6 18" />
                                </svg>
                            </button>
                        </div>
                        <div ref={bodyRef} className="relative flex-1 overflow-y-auto px-6 py-6">{children}</div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    )
}
