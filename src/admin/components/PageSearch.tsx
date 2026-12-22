import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Search } from 'lucide-react'
import { useEscapeKey } from '../../lib/useEscapeKey'
import { navItemsFor } from '../adminNav'
import type { IAdminNavItem, StaffRole } from '../../types'

const isApple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
const shortcutKeys = [isApple ? '⌘' : 'Ctrl', 'K']

const useSearchShortcut = (onShortcut: () => void) => {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                onShortcut()
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [onShortcut])
}

export const PageSearch = ({ role }: { role: StaffRole }) => {
    const navigate = useNavigate()
    const inputRef = useRef<HTMLInputElement>(null)
    const [search, setSearch] = useState('')
    const [open, setOpen] = useState(false)
    const [focusInput] = useState(() => () => inputRef.current?.focus())

    const term = search.trim().toLowerCase()
    const startsWithTerm = (item: IAdminNavItem) => item.label.toLowerCase().startsWith(term)
    const matches = navItemsFor(role)
        .filter((item) => item.label.toLowerCase().includes(term))
        .sort((a, b) => Number(startsWithTerm(b)) - Number(startsWithTerm(a)))

    const close = () => {
        setSearch('')
        setOpen(false)
        inputRef.current?.blur()
    }

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        if (term === '' || matches.length === 0) return
        navigate(matches[0].to)
        close()
    }

    const handleBlur = (event: FocusEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }

    useSearchShortcut(focusInput)
    useEscapeKey(open, close)

    return (
        <form role="search" onSubmit={handleSubmit} onBlur={handleBlur} className="relative hidden w-56 sm:block">
            <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-admin-label"
            />
            <input
                ref={inputRef}
                type="search"
                aria-label="Search pages"
                placeholder="Search pages"
                autoComplete="off"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onFocus={() => setOpen(true)}
                className="h-8 w-full rounded-lg border border-admin-line-strong bg-admin-raised pr-16 pl-8 text-xs text-white transition-colors duration-200 placeholder:text-admin-label focus:border-admin-accent focus:outline-none"
            />
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 flex -translate-y-1/2 gap-1">
                {shortcutKeys.map((key) => (
                    <kbd
                        key={key}
                        className="rounded border border-admin-line-strong bg-admin-surface px-1 font-sans text-[10px] text-admin-label"
                    >
                        {key}
                    </kbd>
                ))}
            </span>
            {open && (
                <div className="absolute inset-x-0 top-full mt-1.5 rounded-lg border border-admin-line-strong bg-admin-raised p-1">
                    {matches.length === 0 ? (
                        <p className="px-2 py-1.5 text-xs text-admin-body">No pages found</p>
                    ) : (
                        matches.map(({ to, label, icon: Icon }) => (
                            <Link
                                key={to}
                                to={to}
                                onClick={close}
                                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-admin-body transition-colors duration-200 hover:bg-admin-line-strong hover:text-white"
                            >
                                <Icon size={14} aria-hidden="true" />
                                {label}
                            </Link>
                        ))
                    )}
                </div>
            )}
        </form>
    )
}
