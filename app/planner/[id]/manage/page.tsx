import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ManagePanel } from '@/components/planner/ManagePanel'
import { getSessionUser } from '@/lib/auth'
import { canManagePlanner } from '@/lib/participant'
import { getPlannerOwnerId, getPlannerSummary, listParticipantNames } from '@/lib/queries/planner'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = {
  title: '일정 관리',
}

export default async function ManagePage({ params }: Props) {
  const { id } = await params

  const planner = await getPlannerSummary(id)
  if (!planner) notFound()

  const [participants, canManage, ownerId, user] = await Promise.all([
    listParticipantNames(id),
    canManagePlanner(id),
    getPlannerOwnerId(id),
    getSessionUser(),
  ])

  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-1 px-3">
          <Button asChild variant="ghost" size="icon" className="-ml-1 size-10">
            <Link href={`/planner/${planner.id}`} aria-label="일정으로 돌아가기">
              <ChevronLeft />
            </Link>
          </Button>
          <h1 className="truncate text-base font-semibold">일정 관리</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-10">
        <ManagePanel
          plannerId={planner.id}
          title={planner.title}
          description={planner.description}
          closed={planner.closedAt !== null}
          participants={participants}
          canManage={canManage}
          claimable={ownerId === null}
          isLoggedIn={user !== null}
        />
      </main>
    </div>
  )
}
