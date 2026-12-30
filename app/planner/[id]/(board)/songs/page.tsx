import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { SongsPanel } from '@/components/songs/SongsPanel'
import { getPlannerSummary } from '@/lib/queries/planner'
import { canManagePlanner, getMyParticipation } from '@/lib/participant'
import { listSongs } from '@/lib/queries/song'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '곡 제안',
}

export default async function SongsPage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  // 목록은 누구나 볼 수 있고, 제안·투표는 참여 중인 사람만 할 수 있다.
  const [me, canManage] = await Promise.all([getMyParticipation(id), canManagePlanner(id)])
  const initialSongs = await listSongs(id, me?.participantId ?? null)

  return (
    <QueryProvider>
      <SongsPanel
        plannerId={planner.id}
        confirmedSongs={planner.confirmedSongs}
        closed={planner.closedAt !== null}
        initialSongs={initialSongs}
        canWrite={me !== null}
        canManage={canManage}
      />
    </QueryProvider>
  )
}
