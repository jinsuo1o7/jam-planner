import Link from 'next/link'
import { ChevronRight, Lock } from 'lucide-react'
import { getSessionUser } from '@/lib/auth'
import { listMyPlanners } from '@/lib/queries/planner'

/**
 * 랜딩의 "내 일정".
 *
 * 로그인 이전에는 브라우저에 저장된 id 목록에 의존했기 때문에 기기를 바꾸면
 * 목록이 사라졌다. 이제 서버가 신원을 알기 때문에 어느 기기에서 열어도 같다.
 */
export async function MyPlanners() {
  const user = await getSessionUser()
  if (!user) return null

  const planners = await listMyPlanners(user.id)
  if (planners.length === 0) return null

  return (
    <section className="mt-9">
      <h2 className="text-sm font-medium text-muted-foreground">내 일정</h2>

      <ul className="mt-2.5 space-y-2">
        {planners.map((planner) => (
          <li key={planner.id}>
            <Link
              href={`/planner/${planner.id}`}
              className="flex items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm transition-colors hover:bg-accent"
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
    </section>
  )
}
