import Link from 'next/link'
import { ArrowRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { UserMenu } from '@/components/auth/UserMenu'
import { MyPlanners } from '@/components/planner/MyPlanners'
import { getSessionUser } from '@/lib/auth'

/**
 * 랜딩.
 *
 * 로그인 여부에 따라 필요한 것이 다르므로 화면을 나눈다.
 * - 이미 로그인한 사람은 "내 일정로 빨리 들어가기"가 목적이다. 소개는 필요 없다.
 * - 처음 온 사람은 "이게 뭐고 어떻게 흘러가는지"를 알아야 시작할 수 있다.
 *
 * 예전에는 겹침을 보여주는 데모 격자(HeroGrid)를 뒀지만, 로그인한 사용자에게는
 * 내 일정 목록이 훨씬 유용하고 처음 온 사람에게는 흐름 설명이 더 도움이 된다.
 */

/** 실제로 순서가 있는 흐름이므로 번호를 매긴다. */
const STEPS = [
  { title: '일정 방을 만들고 링크를 공유해요', body: '날짜와 시간 범위만 정하면 끝입니다.' },
  { title: '각자 가능한 시간을 칠해요', body: '손가락으로 쓸어서 여러 칸을 한 번에 고릅니다.' },
  {
    title: '겹치는 시간을 확인해요',
    body: '누가 언제 되는지 한눈에 보이고, 곡과 대화도 같은 방에서 정리됩니다.',
  },
]

export default async function Home() {
  const user = await getSessionUser()

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-10 pb-12">
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium tracking-wide text-primary">Jam Planner</p>
          <div className="-mt-2 -mr-2 flex items-center gap-0.5">
            <UserMenu />
            <ThemeToggle className="size-9 text-muted-foreground" />
          </div>
        </div>

        {user ? (
          <h1 className="mt-4 text-[2rem] leading-tight font-semibold tracking-tight">
            {user.name ? `${user.name} 님, ` : ''}어떤 방으로 갈까요?
          </h1>
        ) : (
          <>
            <h1 className="mt-4 text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance">
              모두 되는 시간,
              <br />한 번에.
            </h1>
            <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
              합주도 회의도, 날짜 정하는 게 제일 오래 걸립니다. 링크를 보내면 각자 가능한
              시간을 칠하고, 겹치는 시간이 바로 보입니다.
            </p>
          </>
        )}

        <Button asChild size="lg" className="mt-6 h-13 w-full text-base">
          <Link href="/planner/new">
            {user ? <Plus /> : null}
            {user ? '새 일정 방 만들기' : '시작하기'}
            {user ? null : <ArrowRight />}
          </Link>
        </Button>
      </div>

      {/* 로그인한 사람에게는 이 목록이 사실상 홈이다 */}
      <MyPlanners />

      {!user && (
        <ol className="mt-10 space-y-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3.5">
              <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-accent-foreground">
                {index + 1}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="font-medium">{step.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
