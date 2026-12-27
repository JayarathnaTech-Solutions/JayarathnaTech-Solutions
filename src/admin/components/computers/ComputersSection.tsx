import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Skeleton } from '../../../components/Skeleton'
import { computerCommand, removeComputer } from '../../../lib/agentComputers'
import { adminCardClass, adminPrimaryButtonClass } from '../../../lib/ui'
import { useAgentComputers } from '../../../lib/useAgentComputers'
import type { IAgentComputer } from '../../../types'
import { ComputerRow } from './ComputerRow'
import { ConnectComputer } from './ConnectComputer'

export const ComputersSection = () => {
  const { computers, latestVersion, hasFailed } = useAgentComputers()
  const [isConnecting, setIsConnecting] = useState(false)
  const [toRemove, setToRemove] = useState<IAgentComputer | null>(null)
  const [removed, setRemoved] = useState<IAgentComputer | null>(null)
  const [hasRemoveFailed, setHasRemoveFailed] = useState(false)
  const connectRef = useRef<HTMLButtonElement>(null)

  const confirmRemove = async () => {
    if (!toRemove) return
    setToRemove(null)
    setRemoved(null)
    setHasRemoveFailed(false)
    // The row and its button are about to go.
    connectRef.current?.focus()
    try {
      await removeComputer(toRemove.id)
      setRemoved(toRemove)
    } catch {
      setHasRemoveFailed(true)
    }
  }

  return (
    <section aria-labelledby="computers-title" className={`${adminCardClass} mt-6 max-w-lg p-6`}>
      <h2 id="computers-title" className="text-sm font-semibold text-white">
        Claude computers
      </h2>
      <p className="mt-1 text-sm text-admin-body">
        Computers where Claude Code has the team. The computer the team was set up on needs no connecting.
      </p>

      {hasFailed ? (
        <p role="alert" className="mt-4 text-sm text-admin-danger">
          Couldn't load the connected computers. Reload the page to try again.
        </p>
      ) : computers === null ? (
        <div role="status" aria-label="Loading computers" className="mt-4 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : computers.length === 0 ? (
        <p className="mt-4 text-sm text-admin-body">No computers connected yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-admin-line-strong">
          {computers.map((computer) => (
            <ComputerRow key={computer.id} computer={computer} latestVersion={latestVersion} onRemove={setToRemove} />
          ))}
        </ul>
      )}

      {hasRemoveFailed && (
        <p role="alert" className="mt-4 text-sm text-admin-danger">
          Couldn't remove that computer. Please try again.
        </p>
      )}
      <div role="status" className="text-sm break-words text-admin-body">
        {removed && (
          <div className="mt-4">
            <p>{removed.name} is removed. To delete the team's files from it, run this there:</p>
            <code className="mt-1 block rounded-lg border border-admin-line-strong bg-admin-bg p-2 font-mono text-xs break-all text-white select-all">
              {computerCommand(removed.system, 'remove')}
            </code>
          </div>
        )}
      </div>

      <button ref={connectRef} type="button" onClick={() => setIsConnecting(true)} className={`${adminPrimaryButtonClass} mt-4`}>
        <Plus size={16} aria-hidden="true" />
        Connect a computer
      </button>

      <ConnectComputer open={isConnecting} computers={computers ?? []} onClose={() => setIsConnecting(false)} />
      <ConfirmDialog
        open={toRemove !== null}
        title={`Remove ${toRemove?.name ?? 'computer'}?`}
        message={`It can no longer send its work or get updates. The team's files stay on it until you run this there: ${toRemove ? computerCommand(toRemove.system, 'remove') : ''}`}
        confirmLabel="Remove"
        onConfirm={confirmRemove}
        onCancel={() => setToRemove(null)}
      />
    </section>
  )
}
