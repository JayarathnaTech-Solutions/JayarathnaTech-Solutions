import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { connectCommand } from '../../../lib/agentComputers'
import { adminPrimaryButtonClass } from '../../../lib/ui'
import type { IConnectCommandProps, ShellKind } from '../../../types'

const TABS: { id: ShellKind; label: string }[] = [
  { id: 'unix', label: 'Linux / Mac' },
  { id: 'windows', label: 'Windows' },
]

export const ConnectCommand = ({ code, name }: IConnectCommandProps) => {
  const [shell, setShell] = useState<ShellKind>('unix')
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const copyRef = useRef<HTMLButtonElement>(null)
  const command = connectCommand(shell, code, name)

  // The form that had focus is gone.
  useEffect(() => copyRef.current?.focus(), [])

  const choose = (next: ShellKind) => {
    setShell(next)
    setCopied(null)
  }

  const handleArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const next = shell === 'unix' ? 'windows' : 'unix'
    choose(next)
    event.currentTarget.querySelector<HTMLElement>(`#connect-tab-${next}`)?.focus()
  }

  const copy = () => {
    navigator.clipboard.writeText(command).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    )
  }

  return (
    <div>
      <div role="tablist" aria-label="System of that computer" onKeyDown={handleArrows} className="flex gap-1 border-b border-admin-line-strong">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`connect-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={shell === tab.id}
            aria-controls="connect-command"
            tabIndex={shell === tab.id ? 0 : -1}
            onClick={() => choose(tab.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${shell === tab.id ? 'border-admin-accent text-white' : 'border-transparent text-admin-body hover:text-white'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div id="connect-command" role="tabpanel" aria-labelledby={`connect-tab-${shell}`} className="mt-3">
        <code className="block rounded-lg border border-admin-line-strong bg-admin-bg p-3 font-mono text-xs break-all text-white select-all">{command}</code>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button ref={copyRef} type="button" onClick={copy} className={adminPrimaryButtonClass}>
          {copied === 'yes' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          Copy
        </button>
        <p role="status" className="text-sm text-admin-body">
          {copied === 'yes' && 'Copied.'}
          {copied === 'failed' && "Couldn't copy. Select the command and copy it."}
        </p>
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-admin-body">
        <li>Run it on that computer in a terminal{shell === 'windows' && ' (PowerShell)'}.</li>
        <li>Keep this panel open until it connects.</li>
        <li>Claude Code (signed in) and Node.js 20 or newer are needed there first.</li>
        <li>It works once and for about 10 minutes.</li>
        <li>A computer already in the list will not use it: run the update command there, or remove it from the list first.</li>
      </ul>
    </div>
  )
}
