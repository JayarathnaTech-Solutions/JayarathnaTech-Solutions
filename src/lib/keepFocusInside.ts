import type { KeyboardEvent } from 'react'

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'

// Tab would otherwise walk out into the page hidden behind a dialog.
export const keepFocusInside = (event: KeyboardEvent<HTMLElement>) => {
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
