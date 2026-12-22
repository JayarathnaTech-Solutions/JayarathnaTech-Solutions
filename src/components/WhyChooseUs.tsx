import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { itemTransition, staggerItem } from '../lib/motion'
import { containerClass } from '../lib/ui'

const reasons = [
    {
        title: 'Faster time to market',
        description: 'Streamlined development gets your product to market quickly without cutting corners.',
    },
    {
        title: 'Scalable by design',
        description: 'Architecture built to grow with your business, from first launch to enterprise scale.',
    },
    {
        title: 'End-to-end ownership',
        description: 'From first sketch to production deployment, one team owns your entire product.',
    },
    {
        title: 'Transparent pricing',
        description: 'Clear scopes and honest quotes — no hidden fees or scope creep.',
    },
]

export const WhyChooseUs = () => (
    <section className="bg-night text-white">
        <div className={`${containerClass} py-20 sm:py-28`}>
            <SectionHeading title="Built for your business goals" />

            <StaggerGroup className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                {reasons.map((reason) => (
                    <motion.div
                        key={reason.title}
                        variants={staggerItem}
                        transition={itemTransition}
                        className="border-t border-white/25 pt-5"
                    >
                        <h3 className="text-xl font-semibold tracking-[-0.01em]">{reason.title}</h3>
                        <p className="mt-3 text-white/75">{reason.description}</p>
                    </motion.div>
                ))}
            </StaggerGroup>
        </div>
    </section>
)
