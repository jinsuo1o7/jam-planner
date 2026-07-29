import type { Metadata } from 'next'
import Link from 'next/link'
import { CalendarPlus, Inbox } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { UserMenu } from '@/components/auth/UserMenu'
import { PlannerCardList } from '@/components/planner/PlannerCardList'
import { requireSessionUser } from '@/lib/auth'
import { listMyPlanners } from '@/lib/queries/planner'

export const metadata: Metadata = {
  title: '내 일정 방',
}

/**
 * 로그인 후 첫 화면.
 *
 * 로그인 직후 "새 일정 만들기"만 보이면 이미 참여 중인 방으로 돌아가려던 사람이
 * 길을 잃는다. 그래서 목록이 주인공이고, 만들기는 그 옆에 둔다.
 */
export default async function RoomsPage() {
  const user = await requireSessionUser('/rooms')
  const planners = await listMyPlanners(user.id)

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-10 pb-12">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium tracking-wide text-primary">Jam Planner</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {user.name ? `${user.name} 님의 방` : '내 일정 방'}
          </h1>
        </div>
        <div className="-mt-2 -mr-2 flex shrink-0 items-center gap-0.5">
          <UserMenu callbackUrl="/rooms" />
          <ThemeToggle className="size-9 text-muted-foreground" />
        </div>
      </div>

      {planners.length > 0 ? (
        <>
          <p className="tabular mt-6 text-sm text-muted-foreground">{planners.length}개</p>
          <div className="mt-2.5">
            <PlannerCardList planners={planners} />
          </div>
        </>
      ) : (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed px-6 py-14 text-center">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Inbox className="size-5" />
          </div>
          <p className="mt-4 font-medium">아직 참여한 방이 없어요</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            방을 만들어 링크를 공유하거나, 받은 링크로 들어가면 여기에 쌓입니다.
          </p>
        </div>
      )}

      <Button asChild size="lg" className="mt-6 h-13 w-full text-base">
        <Link href="/planner/new">
          <CalendarPlus />새 방 만들기
        </Link>
      </Button>
    </main>
  )
}
