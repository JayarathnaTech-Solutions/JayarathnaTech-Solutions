import { useState, type FormEvent } from 'react'
import { adminFieldLabelClass, inputClass } from '../../../lib/ui'
import { FormFooter } from '../billing/FormParts'
import { useSaving } from '../billing/useSaving'
import type { IWorkNoteFormProps } from '../../../types'

export const NoteForm = ({ move, onSend, onCancel }: IWorkNoteFormProps) => {
    const [note, setNote] = useState('')
    const { saving, problem, setProblem, save } = useSaving()

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        if (note.trim() === '') {
            setProblem('Say why.')
            return
        }
        void save(() => onSend(note.trim()))
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
                <label htmlFor="work-note" className={adminFieldLabelClass}>
                    Reason
                </label>
                <textarea
                    id="work-note"
                    rows={4}
                    maxLength={1000}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className={inputClass}
                />
            </div>
            <FormFooter problem={problem} saving={saving} submitLabel={move.label} onCancel={onCancel} />
        </form>
    )
}
