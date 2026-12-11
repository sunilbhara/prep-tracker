import type { CSSProperties } from 'react'

// One hue per A2Z step (OKLCH degrees). Purple (about 260 to 330) is left out on purpose;
// neighbouring steps get hues far apart so adjacent topics read as different.
const STEP_HUE: Record<number, number> = {
  1: 70, 2: 55, 3: 230, 4: 150, 5: 25, 6: 185, 7: 95, 8: 350, 9: 245,
  10: 120, 11: 5, 12: 165, 13: 75, 14: 215, 15: 140, 16: 200, 17: 105, 18: 35,
}

// Subtopics inside a step shift lightness a little, in the order they first appear.
const SHIFTS = [0, 0.05, -0.04, 0.09, -0.08, 0.03, -0.02, 0.07, -0.06]

/** CSS variables for .topic-title and .topic-text: hue by step, a small lightness step by subtopic. */
export function topicStyle(step: number, subtopicIndex: number): CSSProperties {
  return {
    '--th': STEP_HUE[step] ?? 200,
    '--ls': SHIFTS[subtopicIndex % SHIFTS.length],
  } as CSSProperties
}

/** Index of each subtopic within its step, in list order. */
export function subtopicIndex(problems: { step: number; topic: string }[]): Map<string, number> {
  const seen = new Map<number, string[]>()
  const out = new Map<string, number>()
  for (const p of problems) {
    const list = seen.get(p.step) ?? []
    if (!list.includes(p.topic)) {
      out.set(p.topic, list.length)
      list.push(p.topic)
      seen.set(p.step, list)
    }
  }
  return out
}
