import { ArrowRight, MessageSquareQuote, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { colorsClass } from './styles'

interface INoticeRowProps {
    overdueCount: number
    testimonialCount: number
}

// The one thing most worth doing next, money first.
const pickNotice = ({ overdueCount, testimonialCount }: INoticeRowProps) => {
    if (overdueCount > 0) {
        return {
            text: overdueCount === 1 ? '1 invoice is overdue' : `${overdueCount} invoices are overdue`,
            to: '/admin/invoices?status=overdue',
            icon: <TriangleAlert size={16} aria-hidden="true" className="shrink-0 text-admin-warning" />,
        }
    }
    if (testimonialCount > 0) {
        return {
            text:
                testimonialCount === 1
                    ? '1 testimonial is waiting for approval'
                    : `${testimonialCount} testimonials are waiting for approval`,
            to: '/admin/testimonials',
            icon: <MessageSquareQuote size={16} aria-hidden="true" className="shrink-0 text-admin-body" />,
        }
    }
    return null
}

export const NoticeRow = (props: INoticeRowProps) => {
    const notice = pickNotice(props)
    if (!notice) return null

    return (
        <Link
            to={notice.to}
            className={`flex min-h-11 items-center gap-3 rounded-xl border border-admin-line-strong bg-admin-surface px-4 py-2.5 text-sm font-medium text-white hover:bg-admin-raised ${colorsClass}`}
        >
            {notice.icon}
            {notice.text}
            <ArrowRight size={16} aria-hidden="true" className="ml-auto shrink-0 text-admin-body" />
        </Link>
    )
}
