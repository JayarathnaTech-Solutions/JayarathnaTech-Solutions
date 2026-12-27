const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Exact under 1,000, then `249K`, then `1.1M`. */
export const formatTokens = (tokens: number) => {
    if (tokens < 1000) return String(tokens)
    const thousands = Math.round(tokens / 1000)
    return thousands < 1000 ? `${thousands}K` : `${(tokens / 1_000_000).toFixed(1)}M`
}

/** `Working`, from two copies `4 working`. */
export const formatWorking = (count: number) => (count > 1 ? `${count} working` : 'Working')

/** `41 min`, from an hour `1 h 12 min`. */
export const formatMinutes = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`
    const rest = minutes % 60
    return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`
}

export const formatDuration = (seconds: number) => formatMinutes(Math.round(seconds / 60))

export const formatSoFar = (startedAt: string, now: Date) =>
    `${formatMinutes(Math.max(0, Math.floor((now.getTime() - new Date(startedAt).getTime()) / 60_000)))} so far`

const clock = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

const dayName = (date: Date, now: Date) => {
    if (isSameDay(date, now)) return 'Today'
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    return isSameDay(date, yesterday) ? 'Yesterday' : `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

/** A time if today, else the day. */
export const formatWhen = (iso: string, now: Date) => {
    const date = new Date(iso)
    return isSameDay(date, now) ? clock(date) : dayName(date, now)
}

export const formatDayAndTime = (iso: string, now: Date) => {
    const date = new Date(iso)
    return `${dayName(date, now)}, ${clock(date)}`
}

/** The time, with the day in front when it isn't today. */
export const formatReadingTime = (iso: string, now: Date) =>
    isSameDay(new Date(iso), now) ? clock(new Date(iso)) : formatDayAndTime(iso, now)

/** With the seconds: `2:44:05 PM`. */
export const formatClock = (date: Date) =>
    date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })
