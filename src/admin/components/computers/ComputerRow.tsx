import { Trash2 } from 'lucide-react'
import { computerCommand, useInstallState } from '../../../lib/agentComputers'
import { timeAgo } from '../../../lib/format'
import { adminIconButtonClass } from '../../../lib/ui'
import type { ComputerSystem, IComputerRowProps } from '../../../types'

const SYSTEM_NAMES: Record<ComputerSystem, string> = { linux: 'Linux', mac: 'Mac', windows: 'Windows' }

export const ComputerRow = ({ computer, latestVersion, onRemove }: IComputerRowProps) => {
  const install = useInstallState(computer)
  const isOlder = !install && latestVersion !== null && computer.version !== latestVersion

  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium break-words text-white">{computer.name}</p>
          <p className="mt-0.5 text-xs text-admin-body">
            {SYSTEM_NAMES[computer.system]} · Last used {computer.lastSeenAt ? timeAgo(computer.lastSeenAt) : 'never'}
          </p>
        </div>
        <button type="button" onClick={() => onRemove(computer)} aria-label={`Remove ${computer.name}`} className={`${adminIconButtonClass} shrink-0`}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {install === 'installing' && <p className="mt-2 text-xs text-admin-body">Installing…</p>}
      {install === 'stalled' && (
        <p className="mt-2 text-xs text-admin-body">
          <span className="font-semibold text-admin-warning">The install did not finish</span>. Run the same connect command again on that computer.
        </p>
      )}
      {isOlder && (
        <div className="mt-2 text-xs text-admin-body">
          <p>
            <span className="font-semibold text-admin-warning">Older version</span>. To update, run this on that computer:
          </p>
          <code className="mt-1 block rounded-lg border border-admin-line-strong bg-admin-bg p-2 font-mono break-all text-white select-all">
            {computerCommand(computer.system, 'update')}
          </code>
        </div>
      )}
    </li>
  )
}
