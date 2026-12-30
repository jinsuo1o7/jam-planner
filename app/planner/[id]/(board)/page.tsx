import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ParticipationPanel } from '@/components/planner/ParticipationPanel'
import { getMyAvailability, getPlannerSummary } from '@/lib/queries/planner'
import { getMyParticipation } from '@/lib/participant'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) return { title: '방을 찾을 수 없어요' }
  return {
    title: planner.title,
    description: planner.description ?? '가능한 시간을 골라 주세요.',
  }
}

export default async function ParticipatePage({ params }: Props) {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  /* 서버가 쿠키로 신원을 알기 때문에 내 선택을 첫 렌더에 복원한다. */
  const me = await getMyParticipation(id)
  const mySlots = me ? await getMyAvailability(id, me.participantId) : []

  return (
    <>
      {planner.description && (
        <p className="px-5 pt-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
          {planner.description}
        </p>
      )}
      {planner.confirmedSongs && (
        <div className="mx-4 mt-3 rounded-xl border bg-card px-3.5 py-2.5 text-sm">
          <span className="font-medium text-primary">확정 선곡</span>
          <p className="mt-1 leading-relaxed whitespace-pre-line text-muted-foreground">
            {planner.confirmedSongs}
          </p>
        </div>
      )}
      <ParticipationPanel
        plannerId={planner.id}
        grid={planner.grid}
        closed={planner.closedAt !== null}
        me={me}
        initialSlots={mySlots}
      />
    </>
  )
}
