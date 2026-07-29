import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CreatePlannerForm } from '@/components/planner/CreatePlannerForm'
import { requireSessionUser } from '@/lib/auth'

export const metadata: Metadata = {
  title: '새 일정',
  description: '날짜와 시간 범위를 정하면 공유 링크가 만들어집니다.',
}

export default async function NewPlannerPage() {
  // 만든 사람이 곧 관리자이므로 로그인이 필요하다.
  await requireSessionUser('/planner/new')

  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center gap-1 px-3">
          <Button asChild variant="ghost" size="icon" className="size-10 -ml-1">
            <Link href="/" aria-label="홈으로">
              <ChevronLeft />
            </Link>
          </Button>
          <h1 className="text-base font-semibold">새 일정</h1>
        </div>
      </header>

      <CreatePlannerForm />
    </div>
  )
}
