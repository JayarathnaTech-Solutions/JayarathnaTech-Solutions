import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { itemTransition, staggerItem } from '../lib/motion'
import { processSteps } from '../lib/processSteps'
import { containerClass } from '../lib/ui'

export const Process = () => (
    <section className="bg-white">
        <div className={`${containerClass} py-20 sm:py-28`}>
            <SectionHeading title="How a project runs" />

            <StaggerGroup className="mt-12 divide-y divide-ink/12 border-y border-ink/12">
                {processSteps.map((item) => (
                    <motion.div
                        key={item.step}
                        variants={staggerItem}
                        transition={itemTransition}
                        className="grid gap-2 py-7 sm:grid-cols-[4rem_1fr_2fr] sm:gap-8"
                    >
                        <span className="text-dusk tabular-nums">{item.step}</span>
                        <h3 className="text-2xl font-semibold tracking-[-0.02em]">{item.title}</h3>
                        <p className="max-w-xl text-dusk">{item.description}</p>
                    </motion.div>
                ))}
            </StaggerGroup>
        </div>
    </section>
)
