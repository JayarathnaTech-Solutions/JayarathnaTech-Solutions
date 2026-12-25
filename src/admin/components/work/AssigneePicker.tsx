import { WORK_ROLES } from '../../../lib/workFlow'
import { useStaffList } from '../../useStaffList'
import { SelectInput } from '../billing/FormParts'
import type { IAssigneePickerProps } from '../../../types'

// Its own component so the staff list is only read for those the rules let read it.
export const AssigneePicker = ({ assignee, assigneeName, onChange }: IAssigneePickerProps) => {
    const staff = useStaffList()
    // Someone without a login or without the Work page would never see the item.
    const options = (staff ?? [])
        .filter((member) => member.email?.includes('@') && WORK_ROLES.includes(member.role))
        .map((member) => ({ value: member.email, label: member.name || member.email }))
    // Keeps the current person selectable while the list loads, or once they've left.
    const current =
        assignee && !options.some((option) => option.value === assignee)
            ? [{ value: assignee, label: assigneeName || assignee }]
            : []

    return (
        <SelectInput
            id="work-assignee"
            label="Assignee"
            value={assignee}
            onChange={(value) => onChange(value, options.find((option) => option.value === value)?.label ?? '')}
            options={[{ value: '', label: 'Nobody' }, ...current, ...options]}
        />
    )
}
