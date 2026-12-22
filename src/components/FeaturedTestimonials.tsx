import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { EmptyState } from './EmptyState'
import { SectionHeading } from './SectionHeading'
import { StarRating } from './StarRating'
import { itemTransition, staggerItem } from '../lib/motion'
import { containerClass } from '../lib/ui'
import type { IFeaturedTestimonialsProps } from '../types'

export const FeaturedTestimonials = ({ testimonials }: IFeaturedTestimonialsProps) => (
    <section className={`${containerClass} py-20 sm:py-28`}>
        <SectionHeading title="What our clients say" />

        {testimonials === null ? (
            <div className="mt-12 grid gap-8 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="h-48 animate-pulse rounded-2xl bg-ink/10" />
                ))}
            </div>
        ) : testimonials.length === 0 ? (
            <EmptyState
                icon={
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
                    />
                }
                title="Testimonials coming soon"
                message="We're collecting feedback from our early clients — check back soon."
            />
        ) : (
            <StaggerGroup className="mt-12 grid gap-8 md:grid-cols-3">
                {testimonials.map((testimonial) => (
                    <motion.figure
                        key={testimonial.id}
                        variants={staggerItem}
                        transition={itemTransition}
                        className="flex flex-col rounded-2xl bg-white p-8"
                    >
                        <StarRating rating={testimonial.rating} />
                        <blockquote className="mt-5 flex-1 text-lg leading-relaxed">{testimonial.message}</blockquote>
                        <figcaption className="mt-6 font-semibold">{testimonial.clientName}</figcaption>
                    </motion.figure>
                ))}
            </StaggerGroup>
        )}
    </section>
)
