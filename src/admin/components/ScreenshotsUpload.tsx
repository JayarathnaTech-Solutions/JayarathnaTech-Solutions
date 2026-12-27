import { useId, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDown, ArrowUp, Trash2, Upload } from 'lucide-react'
import { toResizedUrl } from '../../lib/cloudinary'
import { MAX_SCREENSHOTS } from '../../lib/screenshots'
import { inputClass } from '../../lib/ui'
import type { IScreenshotsUploadProps } from '../../types'

const iconButtonClass =
    'grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 aria-disabled:opacity-30 aria-disabled:hover:bg-transparent'

export const ScreenshotsUpload = ({
    view,
    drafts,
    skipped,
    onAdd,
    onCaption,
    onMove,
    onRemove,
}: IScreenshotsUploadProps) => {
    const [dragActive, setDragActive] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const addRef = useRef<HTMLButtonElement>(null)
    const labelId = useId()
    const label = view === 'web' ? 'Web screenshots' : 'Mobile screenshots'

    // Reordering moves the row in the page, which drops focus, so put it back.
    const move = (event: MouseEvent<HTMLButtonElement>, key: string, step: -1 | 1) => {
        const button = event.currentTarget
        flushSync(() => onMove(key, step))
        button.focus()
    }

    const remove = (key: string) => {
        onRemove(key)
        addRef.current?.focus()
    }

    return (
        <div role="group" aria-labelledby={labelId}>
            <p id={labelId} className="mb-1.5 text-sm font-medium text-slate-600">
                {label}
            </p>

            {drafts.length > 0 && (
                <ul className="mb-2 space-y-2">
                    {drafts.map((draft, index) => {
                        const name = `${view} screenshot ${index + 1}`

                        return (
                            <li key={draft.key} className="rounded-lg border border-slate-200 p-2">
                                <div className="flex items-center gap-2">
                                    {draft.url ? (
                                        <img
                                            src={toResizedUrl(draft.url, 160)}
                                            alt=""
                                            loading="lazy"
                                            className="h-14 w-20 shrink-0 rounded bg-slate-100 object-contain"
                                        />
                                    ) : (
                                        // A failed row names the file in its error.
                                        !draft.error && (
                                            <span className="min-w-0 flex-1 truncate text-sm text-slate-500">
                                                {draft.fileName}
                                            </span>
                                        )
                                    )}
                                    <div className="ml-auto flex">
                                        <button
                                            type="button"
                                            aria-label={`Move ${name} earlier`}
                                            aria-disabled={index === 0}
                                            onClick={(event) => move(event, draft.key, -1)}
                                            className={iconButtonClass}
                                        >
                                            <ArrowUp size={18} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`Move ${name} later`}
                                            aria-disabled={index === drafts.length - 1}
                                            onClick={(event) => move(event, draft.key, 1)}
                                            className={iconButtonClass}
                                        >
                                            <ArrowDown size={18} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`Remove ${name}`}
                                            onClick={() => remove(draft.key)}
                                            className={iconButtonClass}
                                        >
                                            <Trash2 size={18} aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>

                                {draft.error ? (
                                    <p role="alert" className="mt-2 text-sm break-words text-red-600">
                                        {draft.fileName}: {draft.error}
                                    </p>
                                ) : (
                                    <>
                                        {!draft.url && (
                                            <div className="mt-2">
                                                <div
                                                    role="progressbar"
                                                    aria-label={draft.fileName}
                                                    aria-valuenow={draft.progress}
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
                                                >
                                                    <div
                                                        className="h-full bg-blue-500 transition-all"
                                                        style={{ width: `${draft.progress}%` }}
                                                    />
                                                </div>
                                                <p className="mt-1 text-xs text-slate-500">
                                                    Uploading&hellip; {draft.progress}%
                                                </p>
                                            </div>
                                        )}
                                        <input
                                            type="text"
                                            aria-label={`Caption for ${name}`}
                                            placeholder="Caption"
                                            value={draft.caption}
                                            onChange={(event) => onCaption(draft.key, event.target.value)}
                                            className={`mt-2 ${inputClass}`}
                                        />
                                    </>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}

            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                data-testid={`${view}-screenshot-files`}
                onChange={(event) => {
                    onAdd([...(event.target.files ?? [])])
                    // Picking the same file again must still count as a change.
                    event.target.value = ''
                }}
            />
            <button
                ref={addRef}
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => {
                    event.preventDefault()
                    setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(event) => {
                    event.preventDefault()
                    setDragActive(false)
                    onAdd([...event.dataTransfer.files])
                }}
                className={`flex w-full flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
                    dragActive ? 'border-blue-500 bg-blue-500/5' : 'border-slate-300 bg-slate-100 hover:border-slate-400'
                }`}
            >
                <Upload size={20} aria-hidden="true" className="text-slate-500" />
                <span className="text-sm text-slate-500">Add {view} pictures: drop them here or click to browse</span>
            </button>

            {skipped > 0 && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                    A project holds at most {MAX_SCREENSHOTS} screenshots. {skipped} {skipped === 1 ? 'file was' : 'files were'} not added.
                </p>
            )}
        </div>
    )
}
