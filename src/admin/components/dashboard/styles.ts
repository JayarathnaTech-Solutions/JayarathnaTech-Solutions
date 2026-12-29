import { adminCardClass } from '../../../lib/ui'

// `relative` keeps screen-reader-only text from widening the page.
export const cardClass = `${adminCardClass} relative min-w-0 p-4 sm:p-5`

export const cardTitleClass = 'text-base font-semibold text-white'

export const noteClass = 'text-xs text-admin-body'

export const rowClass = 'flex min-h-11 items-center gap-2.5'

export const gridClass = 'grid grid-cols-1 gap-4 sm:gap-6'

export const colorsClass = 'transition-colors duration-150 motion-reduce:transition-none'

// The negative margin grows the touch target without moving the layout.
export const textLinkClass = `-my-2.5 inline-flex min-h-11 items-center text-xs font-medium text-admin-accent-light hover:text-white ${colorsClass}`

// Without this, Windows high contrast removes the fills that carry the figures.
export const paintedClass = 'forced-color-adjust-none'
