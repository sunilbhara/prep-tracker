import { useQuery } from '@tanstack/react-query'
import { addDays, formatDay, planPosition } from '../lib/plan'
import { supabase } from '../lib/supabase'
import { todayIST } from '../lib/data'

/** Monday that starts a grid of `weeks` columns ending with the week of `today`. */
export function gridStart(today: string, weeks: number) {
  return addDays(today, 1 - planPosition(today).day - (weeks - 1) * 7)
}

const LEVELS = ['bg-border', 'bg-success/35', 'bg-success/65', 'bg-success']
const level = (n: number) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : 3)

/** One square per day, shaded by how much was logged. */
export function ActivityGrid({ days, today, weeks = 16 }: { days: string[]; today: string; weeks?: number }) {
  const count = new Map<string, number>()
  for (const d of days) count.set(d, (count.get(d) ?? 0) + 1)
  const start = gridStart(today, weeks)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const active = cells.filter((d) => count.has(d)).length

  return (
    <div
      role="img"
      aria-label={`${active} active days in the last ${weeks} weeks`}
      className="grid w-max grid-flow-col grid-rows-7 gap-[3px]"
    >
      {cells.map((d) => (
        <span
          key={d}
          title={`${formatDay(d)}: ${count.get(d) ?? 0} logged`}
          className={`h-3 w-3 rounded-[3px] ${d > today ? 'invisible' : LEVELS[level(count.get(d) ?? 0)]} ${d === today ? 'outline outline-1 outline-accent' : ''}`}
        />
      ))}
    </div>
  )
}

export function useActivity(weeks = 16) {
  const today = todayIST()
  return useQuery({
    // under 'attempts' so logging or undoing refreshes it
    queryKey: ['attempts', 'activity', today, weeks],
    queryFn: async () => {
      const { data, error } = await supabase.from('attempts').select('day').gte('day', gridStart(today, weeks))
      if (error) throw new Error(error.message)
      return (data as { day: string }[]).map((r) => r.day)
    },
  })
}

export function Activity({ weeks = 16 }: { weeks?: number }) {
  const q = useActivity(weeks)
  if (q.isError) return <p className="text-[13px] text-danger">Could not load activity: {q.error.message}</p>
  return <ActivityGrid days={q.data ?? []} today={todayIST()} weeks={weeks} />
}
