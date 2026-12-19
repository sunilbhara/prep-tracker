import { useProgress } from '../lib/data'
import { Activity } from './Activity'
import { Bar } from './Stats'

/** What keeps the streak visible: recent days, and how far along today's topics are. */
export function Momentum({ topics }: { topics: string[] }) {
  const progress = useProgress()
  const shown = (progress.data?.topics ?? []).filter((t) => topics.includes(t.topic)).slice(0, 3)

  return (
    <div className="grid gap-4 border-b border-border px-4 py-4 sm:grid-cols-[auto_1fr] sm:gap-8 md:px-6">
      <div className="overflow-x-auto">
        <p className="mb-2 text-[13px] font-medium">Last 16 weeks</p>
        <Activity />
      </div>
      {shown.length > 0 && (
        <div className="min-w-0">
          <p className="mb-2 text-[13px] font-medium">Today's topics</p>
          <ul className="flex flex-col gap-2.5 text-[13px]">
            {shown.map((t) => (
              <li key={t.topic}>
                <div className="flex justify-between gap-3">
                  <span className="truncate">{t.topic}</span>
                  <span className="num text-muted">
                    {t.done} / {t.total}
                  </span>
                </div>
                <Bar done={t.done} total={t.total} color="bg-success" className="mt-1" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
