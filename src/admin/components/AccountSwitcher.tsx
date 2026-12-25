import { useState } from 'react'
import { ChevronDown, ChevronUp, UserPlus } from 'lucide-react'
import { addAccount, otherAccounts, switchAccount } from '../../lib/accounts'

const rowClass =
    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-admin-body transition-colors duration-200 hover:bg-admin-line-strong hover:text-white'

// Opens in place rather than floating: the sidebar is its own stacking layer,
// so a popover leaving it would be painted under the page.
export const AccountSwitcher = () => {
    const [open, setOpen] = useState(false)
    const Chevron = open ? ChevronDown : ChevronUp

    return (
        <div className="mt-2 border-t border-admin-line-strong pt-2">
            <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className={rowClass}>
                <span className="flex-1">Switch account</span>
                <Chevron size={14} aria-hidden="true" />
            </button>
            {open && (
                <ul className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
                    {otherAccounts().map((account) => (
                        <li key={account.slot}>
                            <button type="button" onClick={() => switchAccount(account.slot)} className={rowClass}>
                                <span className="min-w-0">
                                    <span className="block truncate font-semibold text-white">{account.name || account.email}</span>
                                    <span className="block truncate">{account.email}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                    <li>
                        <button type="button" onClick={() => addAccount()} className={rowClass}>
                            <UserPlus size={14} aria-hidden="true" />
                            Add another account
                        </button>
                    </li>
                </ul>
            )}
        </div>
    )
}
