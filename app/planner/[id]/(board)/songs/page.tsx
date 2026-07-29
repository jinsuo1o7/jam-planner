import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { SongsPanel } from '@/components/songs/SongsPanel'
import { getSessionUser } from '@/lib/auth'
import { getMyParticipation, getPlannerSummary } from '@/lib/queries/planner'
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
  const user = await getSessionUser()
  const me = user ? await getMyParticipation(id, user.id) : null
  const initialSongs = await listSongs(id, me?.participantId ?? null)

  return (
    <QueryProvider>
      <SongsPanel
        plannerId={planner.id}
        closed={planner.closedAt !== null}
        initialSongs={initialSongs}
        canWrite={me !== null}
        isLoggedIn={user !== null}
      />
    </QueryProvider>
  )
}
