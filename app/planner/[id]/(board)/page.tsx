import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ParticipationPanel } from '@/components/planner/ParticipationPanel'
import { getSessionUser } from '@/lib/auth'
import { getMyParticipation, getPlannerSummary } from '@/lib/queries/planner'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) return { title: '일정을 찾을 수 없어요' }
  return {
    title: planner.title,
    description: planner.description ?? '가능한 시간을 골라 주세요.',
  }
}

export default async function ParticipatePage({ params }: Props) {
  const { id } = await params
  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  /* 로그인 덕분에 서버가 신원을 알기 때문에 내 선택을 첫 렌더에 복원한다.
     예전에는 토큰이 브라우저에만 있어 마운트 후 한 번 더 요청해야 했다. */
  const user = await getSessionUser()
  const me = user ? await getMyParticipation(id, user.id) : null

  return (
    <>
      {planner.description && (
        <p className="px-5 pt-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
          {planner.description}
        </p>
      )}
      <ParticipationPanel
        plannerId={planner.id}
        grid={planner.grid}
        closed={planner.closedAt !== null}
        me={me ? { participantId: me.participantId, name: me.name } : null}
        initialSlots={me?.slots ?? []}
        isLoggedIn={user !== null}
        profileName={user?.name ?? ''}
      />
    </>
  )
}
