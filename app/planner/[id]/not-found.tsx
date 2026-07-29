import Link from 'next/link'
import { CalendarX } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function PlannerNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center px-5 py-20 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <CalendarX className="size-6" />
      </div>
      <h1 className="mt-5 text-xl font-semibold tracking-tight">일정을 찾을 수 없어요</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        링크가 잘못되었거나 만든 사람이 일정을 지웠을 수 있어요. 링크를 보내준 사람에게 다시
        확인해 주세요.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">새 일정 만들기</Link>
      </Button>
    </main>
  )
}
