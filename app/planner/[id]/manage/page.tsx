import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ManagePanel } from '@/components/planner/ManagePanel'
import { headers } from 'next/headers'
import { canManagePlanner } from '@/lib/participant'
import { getPlannerSummary, listParticipantNames } from '@/lib/queries/planner'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '방 관리',
}

/** 공유 링크는 요청 Host 에서 만든다 — 배포 도메인과 로컬을 모두 맞춘다. */
async function resolveOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  const h = await headers()
  const host = h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

export default async function ManagePage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  /*
   * 권한을 먼저 판정하고, 관리자일 때만 명단을 읽는다.
   *
   * ManagePanel 은 canManage 가 false 면 명단을 그리지 않지만, 그리지 않는 것과
   * 보내지 않는 것은 다르다 — 클라이언트 컴포넌트의 props 는 렌더 여부와 무관하게
   * 직렬화되어 브라우저로 간다. 예전에는 권한 없는 방문자에게도 전원의 participantId
   * 가 페이로드로 나갔고, 그 값은 신원 쿠키의 값 그 자체다.
   */
  const canManage = await canManagePlanner(id)
  const participants = canManage ? await listParticipantNames(id) : []

  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-1 px-3">
          <Button asChild variant="ghost" size="icon" className="-ml-1 size-10">
            <Link href={`/planner/${planner.id}`} aria-label="방으로 돌아가기">
              <ChevronLeft />
            </Link>
          </Button>
          <h1 className="truncate text-base font-semibold">방 관리</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-10">
        <ManagePanel
          plannerId={planner.id}
          title={planner.title}
          description={planner.description}
          confirmedSongs={planner.confirmedSongs}
          closed={planner.closedAt !== null}
          participants={participants}
          canManage={canManage}
          shareUrl={`${await resolveOrigin()}/planner/${planner.id}`}
        />
      </main>
    </div>
  )
}
