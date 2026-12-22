import { Circle, G, Rect, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import type { ISeal } from '../types'

const FONT_SIZE = 76
const LETTER_WIDTH = 60
const HEIGHT = 132
const PADDING = 44
const SPECK_COUNT = 420
const PAPER_SHARE = 0.45

const styles = StyleSheet.create({
    // Drawn first, in light ink, so prices stay readable across the stamp.
    layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
})

// The worn ink of a rubber stamp. Seeded, not Math.random(): the same document
// must print the same way every time.
const buildSpecks = (width: number) => {
    let seed = 7
    const next = () => {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
    }

    return Array.from({ length: SPECK_COUNT }, () => ({
        x: next() * width,
        y: next() * HEIGHT,
        radius: 0.5 + next() ** 3 * 3.2,
    }))
}

// react-pdf ignores opacity on drawings, so the ink is mixed with paper white.
const lighten = (color: string) => {
    const channels = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
    return `#${channels.map((channel) => Math.round(channel + (255 - channel) * PAPER_SHARE).toString(16).padStart(2, '0')).join('')}`
}

/** A tilted, worn rubber stamp in the middle of every page. */
export const PdfSeal = ({ seal }: { seal: ISeal }) => {
    const width = seal.text.length * LETTER_WIDTH + PADDING * 2
    const ink = lighten(seal.color)
    const diagonal = Math.max(width, 420)

    return (
        <View style={styles.layer} fixed>
            <Svg width={360} height={300} viewBox={`${-diagonal / 2} ${-diagonal * 0.42} ${diagonal} ${diagonal * 0.84}`}>
                <G transform="rotate(-20)">
                    <Rect
                        x={-width / 2 + 5}
                        y={-HEIGHT / 2 + 5}
                        width={width - 10}
                        height={HEIGHT - 10}
                        rx={16}
                        fill="none"
                        stroke={ink}
                        strokeWidth={9}
                    />
                    <Text
                        x={0}
                        y={FONT_SIZE * 0.36}
                        textAnchor="middle"
                        style={{ fontSize: FONT_SIZE, fontFamily: 'Helvetica-Bold', letterSpacing: 4 }}
                        fill={ink}
                    >
                        {seal.text}
                    </Text>
                    {buildSpecks(width).map((speck, index) => (
                        <Circle
                            key={index}
                            cx={speck.x - width / 2}
                            cy={speck.y - HEIGHT / 2}
                            r={speck.radius}
                            fill="#ffffff"
                        />
                    ))}
                </G>
            </Svg>
        </View>
    )
}
