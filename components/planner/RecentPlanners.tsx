'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { ChevronRight, Lock, X } from 'lucide-react'
import { getRememberedPlanners } from '@/lib/actions/planner'
import type { PlannerCard } from '@/lib/queries/planner'
import {
  forgetPlanner,
  listRememberedPlanners,
  type RememberedPlanner,
} from '@/lib/storage'

/**
 * 랜딩의 "최근 일정".
 *
 * 로그인이 없으므로 서버는 "내가 만든 일정"을 알 수 없다. 브라우저에 남아 있는
 * 일정 id 로 목록을 만들어, 링크를 따로 보관하지 않아도 다시 들어올 수 있게 한다.
 * 이미 삭제된 일정은 서버가 걸러내므로 목록에서 자동으로 사라진다.
 */

const noopSubscribe = () => () => {}
const EMPTY: RememberedPlanner[] = []
const getServerSnapshot = () => EMPTY

export function RecentPlanners() {
  // 하이드레이션 렌더까지는 빈 배열, 그 뒤 클라이언트 값으로 바뀐다.
  const remembered = useSyncExternalStore(noopSubscribe, listRememberedPlanners, getServerSnapshot)

  const [planners, setPlanners] = useState<PlannerCard[] | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (remembered.length === 0) return

    let cancelled = false
    void (async () => {
      const result = await getRememberedPlanners(remembered.map((entry) => entry.id))
      if (!cancelled) setPlanners(result)
    })()

    return () => {
      cancelled = true
    }
  }, [remembered])

  // 기억된 것이 없으면 서버·클라이언트 모두 아무것도 그리지 않는다.
  if (remembered.length === 0) return null
  // 불러오는 동안에는 자리만 비워 둔다 (스켈레톤이 깜빡이지 않게).
  if (planners === null) return null

  const adminIds = new Set(remembered.filter((entry) => entry.isAdmin).map((entry) => entry.id))
  const visible = planners.filter((planner) => !hidden.has(planner.id))
  if (visible.length === 0) return null

  function forget(id: string) {
    forgetPlanner(id)
    setHidden((current) => new Set(current).add(id))
  }

  return (
    <section className="mt-9">
      <h2 className="text-sm font-medium text-muted-foreground">최근 일정</h2>

      <ul className="mt-2.5 space-y-2">
        {visible.map((planner) => (
          <li key={planner.id} className="flex items-center gap-1">
            <Link
              href={`/planner/${planner.id}`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm transition-colors hover:bg-accent"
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
                  {adminIds.has(planner.id) && (
                    <>
                      <span className="mx-1.5 text-border">·</span>
                      <span className="text-primary">내가 만든</span>
                    </>
                  )}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>

            <button
              type="button"
              onClick={() => forget(planner.id)}
              aria-label={`${planner.title} 목록에서 지우기`}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-xs text-muted-foreground">
        이 기기에만 저장된 목록이에요. 다른 기기에서는 공유 링크로 들어가야 합니다.
      </p>
    </section>
  )
}
