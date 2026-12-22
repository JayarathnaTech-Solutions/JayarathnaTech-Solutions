export const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30'

// Public site. Admin and portal keep the blue controls above.
export const publicInputClass =
    'w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base text-ink placeholder:text-dusk/70 focus:border-iris focus:outline-none focus:ring-2 focus:ring-iris/30'

const pillButtonClass =
    'inline-flex h-12 items-center justify-center rounded-full px-7 text-base font-semibold transition-[background-color,transform] duration-200 hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris disabled:pointer-events-none disabled:opacity-60'

export const primaryButtonClass = `${pillButtonClass} bg-blush text-ink hover:bg-blush-light`

export const nightOutlineButtonClass = `${pillButtonClass} text-white ring-1 ring-white/30 ring-inset hover:bg-white/10`

export const lightOutlineButtonClass = `${pillButtonClass} text-ink ring-1 ring-ink/20 ring-inset hover:bg-ink/5`

export const textLinkClass =
    'font-medium text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink'

export const containerClass = 'mx-auto w-full max-w-7xl px-6'

// Admin dashboard.
export const adminLabelClass = 'text-[10px] font-bold uppercase tracking-widest text-admin-label'

export const adminCardClass = 'rounded-xl border border-admin-line bg-admin-surface'
