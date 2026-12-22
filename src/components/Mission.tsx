import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { missionItems } from '../lib/missionItems'
import { itemTransition, staggerItem } from '../lib/motion'
import { containerClass } from '../lib/ui'

export const Mission = () => (
    <section className={`${containerClass} py-20 sm:py-28`}>
        <SectionHeading title="Our mission" />

        <StaggerGroup className="mt-12 grid gap-x-8 gap-y-10 md:grid-cols-3">
            {missionItems.map((item) => (
                <motion.div
                    key={item.title}
                    variants={staggerItem}
                    transition={itemTransition}
                    className="border-t border-ink/20 pt-5"
                >
                    <h3 className="text-xl font-semibold tracking-[-0.01em]">{item.title}</h3>
                    <p className="mt-3 text-dusk">{item.description}</p>
                </motion.div>
            ))}
        </StaggerGroup>
    </section>
)
