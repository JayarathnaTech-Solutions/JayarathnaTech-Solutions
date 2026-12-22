import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar } from '../../../components/Avatar'
import { timeAgo } from '../../../lib/format'
import { adminCardClass } from '../../../lib/ui'
import type { ContactMessage, IDashboardTask, Testimonial } from '../../../types'

interface CardProps {
    title: string
    viewAll?: { to: string; label: string }
    children: ReactNode
}

interface PersonRowProps {
    name: string
    text: string
    date: string
    children?: ReactNode
}

const Card = ({ title, viewAll, children }: CardProps) => (
    <section className={`${adminCardClass} p-4`}>
        <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">{title}</h2>
            {viewAll && (
                <Link
                    to={viewAll.to}
                    aria-label={viewAll.label}
                    className="text-xs font-medium text-admin-accent transition-colors duration-200 hover:text-admin-accent-light"
                >
                    View all
                </Link>
            )}
        </div>
        {children}
    </section>
)

const EmptyText = ({ children }: { children: ReactNode }) => <p className="mt-4 text-sm text-admin-body">{children}</p>

const PersonRow = ({ name, text, date, children }: PersonRowProps) => (
    <li className="flex items-start gap-3">
        <Avatar label={name} />
        <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium text-white">{name}</p>
                <span className="shrink-0 text-xs text-admin-label">{timeAgo(date)}</span>
            </div>
            <p className="truncate text-sm text-admin-body">{text}</p>
            {children}
        </div>
    </li>
)

export const TaskCounts = ({ tasks }: { tasks: IDashboardTask[] }) => (
    <Card title="At a glance">
        <ul className="mt-2 divide-y divide-admin-line">
            {tasks.map((task) => (
                <li key={task.label}>
                    <Link
                        to={task.to}
                        className="flex items-center justify-between py-2.5 text-sm text-admin-body transition-colors duration-200 hover:text-white"
                    >
                        {task.label}
                        <span className="font-semibold text-white tabular-nums">{task.count}</span>
                    </Link>
                </li>
            ))}
        </ul>
    </Card>
)

export const RecentMessages = ({ messages }: { messages: ContactMessage[] }) => (
    <Card title="Recent messages" viewAll={{ to: '/admin/inbox', label: 'View all messages' }}>
        {messages.length === 0 ? (
            <EmptyText>No messages yet.</EmptyText>
        ) : (
            <ul className="mt-4 space-y-4">
                {messages.map((message) => (
                    <PersonRow key={message.id} name={message.name} text={message.message} date={message.createdAt} />
                ))}
            </ul>
        )}
    </Card>
)

export const PendingTestimonials = ({ testimonials }: { testimonials: Testimonial[] }) => (
    <Card title="Pending testimonials" viewAll={{ to: '/admin/testimonials', label: 'View all testimonials' }}>
        {testimonials.length === 0 ? (
            <EmptyText>No pending testimonials.</EmptyText>
        ) : (
            <ul className="mt-4 space-y-4">
                {testimonials.map((testimonial) => (
                    <PersonRow
                        key={testimonial.id}
                        name={testimonial.clientName}
                        text={testimonial.message}
                        date={testimonial.createdAt}
                    >
                        {testimonial.rating && (
                            <p className="mt-0.5 text-xs text-admin-warning">{testimonial.rating} out of 5 stars</p>
                        )}
                    </PersonRow>
                ))}
            </ul>
        )}
    </Card>
)
