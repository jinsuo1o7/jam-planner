import { notFound } from 'next/navigation'
import { PlannerHeader } from '@/components/layout/PlannerHeader'
import { UserMenu } from '@/components/auth/UserMenu'
import { canManagePlanner } from '@/lib/participant'
import { getPlannerSummary } from '@/lib/queries/planner'

/**
 * 참여·결과·곡 화면이 공유하는 껍데기.
 *
 * `(board)` 라우트 그룹 안에 두었기 때문에 `/share` 와 `/manage` 에는 이 헤더가
 * 붙지 않는다 (각각 독립 화면이다).
 */
export default async function BoardLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>
  children: React.ReactNode
}) {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  const canManage = await canManagePlanner(id)

  return (
    <div className="flex flex-1 flex-col">
      <PlannerHeader
        plannerId={planner.id}
        title={planner.title}
        participantCount={planner.participantCount}
        closed={planner.closedAt !== null}
        canManage={canManage}
        userSlot={<UserMenu callbackUrl={`/planner/${planner.id}`} />}
      />
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">{children}</div>
    </div>
  )
}
