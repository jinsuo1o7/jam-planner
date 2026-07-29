import { notFound } from 'next/navigation'
import { PlannerHeader } from '@/components/layout/PlannerHeader'
import { getPlannerSummary } from '@/lib/queries/planner'

/**
 * 참여 화면과 결과 화면이 공유하는 껍데기.
 *
 * `(board)` 라우트 그룹 안에 두었기 때문에 `/share` 에는 이 헤더가 붙지 않는다
 * (공유 화면은 탭이 필요 없는 독립 화면이다).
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

  return (
    <div className="flex flex-1 flex-col">
      <PlannerHeader
        plannerId={planner.id}
        title={planner.title}
        participantCount={planner.participantCount}
        closed={planner.closedAt !== null}
      />
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">{children}</div>
    </div>
  )
}
