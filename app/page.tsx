import Link from 'next/link'
import { ArrowRight, Hand, Link2, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { UserMenu } from '@/components/auth/UserMenu'
import { MyPlanners } from '@/components/planner/MyPlanners'

/**
 * 랜딩. 히어로는 이 서비스의 주장 그 자체 — "겹치는 시간이 눈에 보인다" — 를
 * 시간표 조각으로 직접 보여준다. 기능 나열보다 한 장의 격자가 빠르다.
 */

const DEMO_DAYS = ['금', '토', '일', '월']
const DEMO_TIMES = ['19:00', '20:00', '21:00', '22:00']
const TOTAL_PEOPLE = 4

/** 행 × 열. 값은 "가능한 사람 수". 일요일 가운데가 전원 가능. */
const DEMO_GRID = [
  [1, 2, 1, 0],
  [0, 2, 3, 1],
  [1, 3, 4, 1],
  [2, 4, 4, 2],
  [2, 4, 4, 3],
  [1, 3, 4, 1],
  [0, 2, 2, 1],
  [0, 1, 1, 0],
]

const HEAT_CLASS = [
  'bg-heat-0 border border-border',
  'bg-heat-1',
  'bg-heat-2',
  'bg-heat-3',
  'bg-heat-5',
] as const

const POINTS = [
  { icon: UserRound, title: '로그인 없이', body: '이름만 입력하면 바로 참여합니다.' },
  { icon: Hand, title: '손가락으로 드래그', body: '가능한 시간을 쓸어서 한 번에 칠합니다.' },
  { icon: Link2, title: '링크 하나로', body: '주소를 보내는 것으로 초대가 끝납니다.' },
]

function HeroGrid() {
  return (
    <div className="rounded-3xl border bg-card p-5 shadow-sm">
      <div className="flex gap-2.5">
        <div className="tabular flex shrink-0 flex-col gap-[5px] pt-6 text-[11px] leading-none text-muted-foreground">
          {DEMO_GRID.map((_, row) => (
            <span key={row} className="flex h-5 items-center">
              {row % 2 === 0 ? DEMO_TIMES[row / 2] : ''}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-4 gap-[5px]">
            {DEMO_DAYS.map((day) => (
              <span
                key={day}
                className="pb-1 text-center text-xs font-medium text-muted-foreground"
              >
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-[5px]">
            {DEMO_GRID.flatMap((row, rowIndex) =>
              row.map((count, colIndex) => (
                <span
                  key={`${rowIndex}-${colIndex}`}
                  className={`h-5 rounded-[5px] ${HEAT_CLASS[count]} ${
                    count === TOTAL_PEOPLE ? 'ring-2 ring-primary/25' : ''
                  }`}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <p className="mt-4 flex items-center gap-2 border-t pt-4 text-sm">
        <span className="bg-heat-5 ring-primary/25 size-3.5 shrink-0 rounded-[4px] ring-2" />
        <span className="font-medium">4명 모두 가능</span>
        <span className="tabular text-muted-foreground">일요일 20:00–21:30</span>
      </p>
    </div>
  )
}

export default function Home() {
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

        <h1 className="mt-4 text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance">
          모두 되는 시간,
          <br />
          한 번에.
        </h1>

        <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
          합주도 회의도, 날짜 정하는 게 제일 오래 걸립니다. 링크를 보내면 각자 가능한 시간을
          칠하고, 겹치는 시간이 바로 보입니다.
        </p>

        <Button asChild size="lg" className="mt-7 h-13 w-full text-base">
          <Link href="/planner/new">
            일정 만들기
            <ArrowRight />
          </Link>
        </Button>
      </div>

      <MyPlanners />

      <div className="animate-in fade-in slide-in-from-bottom-3 mt-9 duration-700">
        <HeroGrid />
      </div>

      <ul className="mt-10 space-y-5">
        {POINTS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
              <Icon className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="font-medium">{title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}
