import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SlidePanel } from '../../../components/SlidePanel'
import { createConnectCode, deleteConnectCode, isComputerName, MAX_COMPUTER_NAME, useInstallState } from '../../../lib/agentComputers'
import { adminFieldLabelClass, adminPrimaryButtonClass, inputClass } from '../../../lib/ui'
import type { IConnectCode, IConnectComputerProps } from '../../../types'
import { ConnectCommand } from './ConnectCommand'

const NAME_HELP = 'Use letters, digits, spaces, full stops, underscores and hyphens, up to 60 characters.'

// A code that cannot be deleted now stops working by itself.
const discard = (code: string) => {
  deleteConnectCode(code).catch(() => {})
}

export const ConnectComputer = ({ open, computers, onClose }: IConnectComputerProps) => {
  const [name, setName] = useState('')
  const [created, setCreated] = useState<IConnectCode | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isExpired, setIsExpired] = useState(false)
  const [problem, setProblem] = useState('')
  /** The code that is saved and not yet known to be used. */
  const pending = useRef<string | null>(null)
  /** Goes up on close, so a code that is saved afterwards is thrown away. */
  const attempt = useRef(0)
  const statusRef = useRef<HTMLParagraphElement>(null)

  const connected = created && computers.find((computer) => computer.code === created.code)
  const install = useInstallState(connected || undefined)
  const isWaiting = Boolean(created) && !connected && !isExpired

  const drop = () => {
    attempt.current += 1
    if (pending.current) discard(pending.current)
    pending.current = null
  }

  useEffect(() => drop, [])

  useEffect(() => {
    if (connected) pending.current = null
  }, [connected])

  // The Copy button that may have had focus is gone once the computer connects.
  const isConnected = Boolean(connected)
  useEffect(() => {
    if (isConnected) statusRef.current?.focus()
  }, [isConnected])

  useEffect(() => {
    if (!created || connected) return
    const timer = setTimeout(() => {
      setIsExpired(true)
      drop()
    }, created.expiresAt - Date.now())
    return () => clearTimeout(timer)
  }, [created, connected])

  const create = async () => {
    const trimmed = name.trim()
    if (!isComputerName(trimmed)) {
      setProblem(NAME_HELP)
      return
    }
    const current = attempt.current
    setProblem('')
    setIsCreating(true)
    try {
      const next = await createConnectCode(trimmed)
      if (current !== attempt.current) return discard(next.code)
      pending.current = next.code
      setName(trimmed)
      setIsExpired(false)
      setCreated(next)
    } catch {
      if (current === attempt.current) setProblem("Couldn't create the command. Check that this computer's date and time are right and try again.")
    } finally {
      if (current === attempt.current) setIsCreating(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    create()
  }

  const close = () => {
    drop()
    setName('')
    setCreated(null)
    setIsCreating(false)
    setIsExpired(false)
    setProblem('')
    onClose()
  }

  return (
    <SlidePanel open={open} title="Connect a computer" onClose={close}>
      {!created && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="computerName" className={adminFieldLabelClass}>
              Computer name
            </label>
            <input
              id="computerName"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={MAX_COMPUTER_NAME}
              aria-describedby="computerName-help"
              aria-invalid={problem === NAME_HELP}
              placeholder="Office laptop"
              className={inputClass}
            />
            <p id="computerName-help" className="mt-1.5 text-xs text-admin-body">
              {NAME_HELP}
            </p>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-admin-danger">
              {problem}
            </p>
          )}
          <button type="submit" disabled={isCreating} className={adminPrimaryButtonClass}>
            {isCreating ? 'Creating…' : 'Create command'}
          </button>
        </form>
      )}

      {isWaiting && created && <ConnectCommand key={created.code} code={created.code} name={name} />}

      {/* Always in the page, so that what appears in it is read out. */}
      <p ref={statusRef} tabIndex={-1} role="status" className="mt-5 text-sm break-words text-white">
        {isWaiting && 'Waiting for that computer'}
        {connected && install === 'installing' && `Installing the team on ${connected.name}…`}
        {connected && install === 'stalled' && `The install on ${connected.name} did not finish. Run the same connect command again on that computer.`}
        {connected && !install && `${connected.name} is connected. Open a new Claude Code session there and type /team.`}
        {isExpired && !connected && 'The time ran out, and that command no longer works. A computer already in the list needs the update command instead, or remove it from the list first.'}
      </p>

      {isExpired && !connected && (
        <div className="mt-4 space-y-3">
          {problem && (
            <p role="alert" className="text-sm text-admin-danger">
              {problem}
            </p>
          )}
          <button type="button" autoFocus onClick={create} disabled={isCreating} className={adminPrimaryButtonClass}>
            {isCreating ? 'Creating…' : 'Create a new command'}
          </button>
        </div>
      )}
    </SlidePanel>
  )
}
