'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight, Lock, Settings2, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  plannerId: string
  title: string
  participantCount: number
  closed: boolean
  /** 서버가 세션으로 판정한 관리 권한 */
  canManage: boolean
  /** 로그인 상태 표시 영역 (Server Component 를 슬롯으로 받는다) */
  userSlot?: React.ReactNode
}

/** 참여 화면과 결과 화면을 오가는 상단 고정 헤더. */
export function PlannerHeader({
  plannerId,
  title,
  participantCount,
  closed,
  canManage,
  userSlot,
}: Props) {
  const pathname = usePathname()
  const base = `/planner/${plannerId}`

  const tabs = [
    { href: base, label: '시간' },
    { href: `${base}/result`, label: '결과' },
    { href: `${base}/songs`, label: '곡' },
    { href: `${base}/room`, label: '회의실' },
  ]

  return (
    <header className="pt-safe sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto w-full max-w-2xl px-3">
        <div className="flex h-14 items-center gap-1">
          <Button asChild variant="ghost" size="icon" className="-ml-1 size-10 shrink-0">
            <Link href="/" aria-label="홈으로">
              <ChevronLeft />
            </Link>
          </Button>

          <div className="min-w-0 flex-1">
            {/* 제목 자체를 관리 화면 진입점으로 쓴다. 톱니 아이콘만 두면
                "이름 수정"이나 "삭제"를 찾는 사람이 그 안에 있다는 걸 알기 어렵다. */}
            {canManage ? (
              <Link
                href={`${base}/manage`}
                className="flex items-center gap-1 text-base font-semibold"
              >
                <span className="truncate">{title}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            ) : (
              <h1 className="truncate text-base font-semibold">{title}</h1>
            )}
            <p className="tabular truncate text-xs text-muted-foreground">
              {participantCount > 0 ? `${participantCount}명 참여` : '아직 참여자가 없어요'}
              {closed && (
                <>
                  <span className="mx-1.5 text-border">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="size-3" />
                    마감
                  </span>
                </>
              )}
            </p>
          </div>

          {userSlot}

          {/* 만든 사람에게만 관리 화면을 안내한다 */}
          {canManage && (
            <Button asChild variant="ghost" size="icon" className="size-10 shrink-0">
              <Link href={`${base}/manage`} aria-label="일정 관리">
                <Settings2 />
              </Link>
            </Button>
          )}

          <Button asChild variant="ghost" size="icon" className="size-10 shrink-0">
            <Link href={`${base}/share`} aria-label="공유하기">
              <Share2 />
            </Link>
          </Button>
        </div>

        <nav aria-label="화면 전환" className="flex gap-1 pb-1">
          {tabs.map((tab) => {
            const active = pathname === tab.href
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-10 flex-1 items-center justify-center rounded-lg text-sm font-medium transition-colors',
                  active
                    ? 'text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                {tab.label}
                {active && (
                  <span className="absolute inset-x-3 -bottom-1 h-0.5 rounded-full bg-primary" />
                )}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
