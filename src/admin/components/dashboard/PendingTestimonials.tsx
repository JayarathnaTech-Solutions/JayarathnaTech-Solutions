import { Link } from 'react-router'
import { Avatar } from '../../../components/Avatar'
import { timeAgo } from '../../../lib/format'
import { cardClass, cardTitleClass, noteClass, textLinkClass } from './styles'
import type { Testimonial } from '../../../types'

export const PendingTestimonials = ({ testimonials }: { testimonials: Testimonial[] }) => (
    <section aria-labelledby="testimonials-title" className={cardClass}>
        <div className="flex items-center justify-between gap-3">
            <h3 id="testimonials-title" className={cardTitleClass}>
                Pending testimonials
            </h3>
            <Link to="/admin/testimonials" aria-label="View all testimonials" className={textLinkClass}>
                View all
            </Link>
        </div>
        {testimonials.length === 0 ? (
            <p className="mt-4 text-sm text-admin-body">No pending testimonials.</p>
        ) : (
            <ul className="mt-2 divide-y divide-admin-line">
                {testimonials.map((testimonial) => (
                    <li key={testimonial.id} className="flex items-start gap-3 py-3">
                        <Avatar label={testimonial.clientName} />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-sm font-medium text-white" title={testimonial.clientName}>
                                    {testimonial.clientName}
                                </p>
                                <span className={`shrink-0 ${noteClass}`}>{timeAgo(testimonial.createdAt)}</span>
                            </div>
                            <p className="truncate text-sm text-admin-body" title={testimonial.message}>
                                {testimonial.message}
                            </p>
                            {testimonial.rating && <p className={noteClass}>{testimonial.rating} out of 5 stars</p>}
                        </div>
                    </li>
                ))}
            </ul>
        )}
    </section>
)
