import Link from 'next/link'
import { ArrowRight, MessagesSquare, Music4, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { getSessionUser } from '@/lib/auth'

/**
 * 소개 화면.
 *
 * 로그인 여부와 무관하게 항상 같은 소개를 보여준다. 로그인한 사람의 "내 방 목록"은
 * `/rooms` 로 분리했다 — 로그인 직후 만들기 화면만 보이면 이미 참여 중인 방으로
 * 돌아가려던 사람이 길을 잃기 때문이다.
 *
 * 히어로는 이 서비스의 주장 그 자체다: "겹치는 시간이 눈에 보인다".
 * 기능을 나열하는 대신 겹침이 드러나는 격자 한 장을 먼저 보여준다.
 */

/** 행 × 열. 값은 "가능한 사람 수". 일요일 가운데가 전원 가능. */
const DEMO_GRID = [
  [1, 2, 1, 0],
  [0, 2, 3, 1],
  [1, 3, 4, 1],
  [2, 4, 4, 2],
  [2, 4, 4, 3],
  [1, 3, 4, 1],
  [0, 2, 2, 1],
]
const DEMO_DAYS = ['금', '토', '일', '월']
const TOTAL = 4

const HEAT = [
  'bg-heat-0 border border-border/70',
  'bg-heat-1',
  'bg-heat-2',
  'bg-heat-3',
  'bg-heat-5',
] as const

const STEPS = [
  { title: '방을 만들고 링크를 보내요', body: '날짜와 시간 범위만 정하면 끝입니다.' },
  { title: '각자 가능한 시간을 칠해요', body: '손가락으로 쓸어서 여러 칸을 한 번에 고릅니다.' },
  { title: '겹치는 시간이 바로 보여요', body: '누가 언제 되는지 색 진하기로 드러납니다.' },
]

const EXTRAS = [
  { icon: UsersRound, label: '누가 되는지' },
  { icon: Music4, label: '하고 싶은 곡' },
  { icon: MessagesSquare, label: '회의실 대화' },
]

function OverlapPreview() {
  return (
    <div className="relative">
      {/* 격자 뒤에 은은한 emerald 광을 깔아 "겹침"에 시선을 모은다 */}
      <div
        aria-hidden
        className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary/10 blur-2xl"
      />
      <div className="rounded-3xl border bg-card p-5 shadow-sm">
        <div className="grid grid-cols-4 gap-1.5">
          {DEMO_DAYS.map((day) => (
            <span key={day} className="pb-1 text-center text-xs font-medium text-muted-foreground">
              {day}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {DEMO_GRID.flatMap((row, r) =>
            row.map((count, c) => (
              <span
                key={`${r}-${c}`}
                className={`h-6 rounded-md ${HEAT[count]} ${
                  count === TOTAL ? 'ring-2 ring-primary/30' : ''
                }`}
              />
            ))
          )}
        </div>

        <p className="mt-4 flex items-center gap-2 border-t pt-4 text-sm">
          <span className="bg-heat-5 ring-primary/30 size-3.5 shrink-0 rounded ring-2" />
          <span className="font-medium">4명 모두 가능</span>
          <span className="tabular text-muted-foreground">일요일 20:00–21:30</span>
        </p>
      </div>
    </div>
  )
}

export default async function Home() {
  const user = await getSessionUser()
  // 로그인한 사람은 소개를 건너뛰고 자기 방 목록으로 갈 수 있게 안내한다.
  const ctaHref = user ? '/rooms' : '/signin?callbackUrl=%2Frooms'

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-10 pb-14">
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium tracking-wide text-primary">Jam Planner</p>
          <ThemeToggle className="-mt-2 -mr-2 size-9 text-muted-foreground" />
        </div>

        <h1 className="mt-5 text-[2.6rem] leading-[1.06] font-semibold tracking-tight text-balance">
          모두 되는 시간,
          <br />한 번에.
        </h1>

        <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
          합주도 회의도, 날짜 정하는 게 제일 오래 걸립니다. 링크를 보내면 각자 가능한 시간을
          칠하고, 겹치는 시간이 바로 보입니다.
        </p>
      </div>

      <div className="animate-in fade-in slide-in-from-bottom-3 mt-9 duration-700">
        <OverlapPreview />
      </div>

      <ol className="mt-11 space-y-6">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3.5">
            <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-accent-foreground">
              {index + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="font-medium">{step.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* 방 하나에 무엇이 모이는지 한 줄로 */}
      <div className="mt-10 flex items-center justify-between gap-2 rounded-2xl border bg-card px-4 py-3.5">
        {EXTRAS.map(({ icon: Icon, label }) => (
          <span key={label} className="flex min-w-0 flex-col items-center gap-1.5">
            <Icon className="size-4 text-primary" />
            <span className="truncate text-xs text-muted-foreground">{label}</span>
          </span>
        ))}
      </div>

      <Button asChild size="lg" className="mt-9 h-13 w-full text-base">
        <Link href={ctaHref}>
          {user ? '내 방으로 가기' : '시작하기'}
          <ArrowRight />
        </Link>
      </Button>

      {!user && (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          카카오 계정으로 로그인해요. 링크를 받았다면 그 링크로 바로 들어가도 됩니다.
        </p>
      )}
    </main>
  )
}
