import type { ReactNode } from 'react'
import { adminFieldLabelClass, adminPrimaryButtonClass, adminSecondaryButtonClass, inputClass } from '../../../lib/ui'

interface TextInputProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    type?: 'text' | 'email' | 'tel' | 'date' | 'number'
    placeholder?: string
    /** A datalist to suggest values from. */
    listId?: string
}

interface TextAreaProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    placeholder?: string
}

interface SelectInputProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    options: { value: string; label: string }[]
}

interface FormFooterProps {
    problem: string | null
    saving: boolean
    submitLabel: string
    onCancel: () => void
}

const Labelled = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
    <div>
        <label htmlFor={id} className={adminFieldLabelClass}>
            {label}
        </label>
        {children}
    </div>
)

export const TextInput = ({ id, label, value, onChange, type = 'text', placeholder, listId }: TextInputProps) => (
    <Labelled id={id} label={label}>
        <input
            id={id}
            type={type}
            value={value}
            placeholder={placeholder}
            list={listId}
            step={type === 'number' ? 'any' : undefined}
            min={type === 'number' ? 0 : undefined}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        />
    </Labelled>
)

export const TextArea = ({ id, label, value, onChange, placeholder }: TextAreaProps) => (
    <Labelled id={id} label={label}>
        <textarea
            id={id}
            rows={3}
            value={value}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        />
    </Labelled>
)

export const SelectInput = ({ id, label, value, onChange, options }: SelectInputProps) => (
    <Labelled id={id} label={label}>
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    </Labelled>
)

export const FormFooter = ({ problem, saving, submitLabel, onCancel }: FormFooterProps) => (
    <>
        {problem && (
            <p role="alert" className="text-sm text-admin-danger">
                {problem}
            </p>
        )}
        <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onCancel} className={adminSecondaryButtonClass}>
                Cancel
            </button>
            <button type="submit" disabled={saving} className={adminPrimaryButtonClass}>
                {saving ? 'Saving…' : submitLabel}
            </button>
        </div>
    </>
)
