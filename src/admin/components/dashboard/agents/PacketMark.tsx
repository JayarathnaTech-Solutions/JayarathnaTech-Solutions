/** A filled dot is received, a hollow diamond is sent: the same everywhere. */
export const PacketMark = ({ direction }: { direction: 'in' | 'out' }) => (
    <i className={`ai-mark${direction === 'out' ? ' sent' : ''}`} aria-hidden="true" />
)
