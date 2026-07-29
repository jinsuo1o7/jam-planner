import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { RoomPanel } from '@/components/room/RoomPanel'
import { listMessages } from '@/lib/queries/message'
import { getPlannerSummary } from '@/lib/queries/planner'
import { getMyParticipation } from '@/lib/participant'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '회의실',
}

export default async function RoomPage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  // 대화는 누구나 볼 수 있고, 보내는 것은 참여 중인 사람만 할 수 있다.
  const me = await getMyParticipation(id)
  const initialMessages = await listMessages(id, me?.participantId ?? null)

  return (
    <QueryProvider>
      <RoomPanel
        plannerId={planner.id}
        initialMessages={initialMessages}
        canWrite={me !== null}
      />
    </QueryProvider>
  )
}
