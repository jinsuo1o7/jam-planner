import Link from 'next/link'
import { ChevronRight, Lock } from 'lucide-react'
import type { PlannerCard } from '@/lib/queries/planner'

/** 일정 방 카드 목록. 목록 화면과 다른 곳에서 함께 쓰도록 표현만 담당한다. */
export function PlannerCardList({ planners }: { planners: PlannerCard[] }) {
  return (
    <ul className="space-y-2.5">
      {planners.map((planner) => (
        <li key={planner.id}>
          <Link
            href={`/planner/${planner.id}`}
            className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent"
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-medium">
                {planner.title}
                {planner.closed && (
                  <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="마감" />
                )}
              </p>
              <p className="tabular mt-0.5 truncate text-sm text-muted-foreground">
                {planner.startDate} → {planner.endDate}
                <span className="mx-1.5 text-border">·</span>
                {planner.participantCount}명
                {planner.isOwner && (
                  <>
                    <span className="mx-1.5 text-border">·</span>
                    <span className="text-primary">내가 만든</span>
                  </>
                )}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
