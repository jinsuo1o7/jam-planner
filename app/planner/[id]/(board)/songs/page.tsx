import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { SongsPanel } from '@/components/songs/SongsPanel'
import { getPlannerSummary } from '@/lib/queries/planner'
import { listSongs } from '@/lib/queries/song'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '곡 제안',
}

export default async function SongsPage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  /* 신원은 브라우저에만 있으므로 서버는 "내 표" 를 모른 채 목록을 만든다.
     세션이 붙으면 클라이언트가 내 표까지 포함해 다시 읽는다. */
  const initialSongs = await listSongs(id, null)

  return (
    <QueryProvider>
      <SongsPanel
        plannerId={planner.id}
        closed={planner.closedAt !== null}
        initialSongs={initialSongs}
      />
    </QueryProvider>
  )
}
