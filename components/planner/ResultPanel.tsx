'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, Share2, Sparkles, UsersRound } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { HeatmapGrid } from '@/components/schedule/HeatmapGrid'
import { SlotDetail } from '@/components/schedule/SlotDetail'
import { findBestRuns } from '@/lib/result'
import {
  buildDayColumns,
  buildSlotKeyMatrix,
  buildSlotRows,
  formatMinuteOfDay,
  toGridSpec,
  type GridSpecDTO,
} from '@/lib/slots'
import type { ResultData } from '@/lib/queries/availability'

type Props = {
  plannerId: string
  grid: GridSpecDTO
  initialData: ResultData
}

const HEAT_SWATCHES = ['bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4', 'bg-heat-5'] as const

const runDayFormatter = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  timeZone: 'UTC',
})

export function ResultPanel({ plannerId, grid, initialData }: Props) {
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const { data } = useQuery({
    queryKey: ['result', plannerId],
    queryFn: async (): Promise<ResultData> => {
      const response = await fetch(`/api/planners/${plannerId}/summary`)
      if (!response.ok) throw new Error('failed to load result')
      return response.json()
    },
    initialData,
    // 다른 사람이 응답하는 동안 열어 둔 화면도 따라오게 한다
    refetchInterval: 15_000,
  })

  const { matrix, dayColumns, slotRows } = useMemo(() => {
    const spec = toGridSpec(grid)
    return {
      matrix: buildSlotKeyMatrix(spec),
      dayColumns: buildDayColumns(spec),
      slotRows: buildSlotRows(spec),
    }
  }, [grid])

  const total = data.participants.length
  const { max, runs } = useMemo(() => findBestRuns(matrix, data.bySlot), [matrix, data.bySlot])

  if (total === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <UsersRound className="size-6" />
        </div>
        <h2 className="mt-5 font-semibold">아직 응답이 없어요</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          링크를 공유하고 첫 응답을 기다려 주세요.
        </p>
        <div className="mt-6 flex gap-2">
          <Button asChild>
            <Link href={`/planner/${plannerId}`}>
              <CalendarCheck />내 시간 고르기
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/planner/${plannerId}/share`}>링크 공유</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-6">
      {/* 가장 많이 겹치는 시간을 먼저 결론으로 보여준다 */}
      {runs.length > 0 && (
        <section className="rounded-2xl border bg-card p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Sparkles className="size-4 text-primary" />
            {max === total ? `전원(${total}명) 가능한 시간` : `가장 많이 되는 시간 · ${max}명`}
          </p>
          <ul className="mt-2.5 space-y-1.5">
            {runs.map((run) => {
              const startLabel = formatMinuteOfDay(slotRows[run.startRow].minuteOfDay)
              const endMinute =
                slotRows[run.endRow].minuteOfDay + toGridSpec(grid).slotMinutes
              const endLabel = endMinute === 1440 ? '24:00' : formatMinuteOfDay(endMinute)
              return (
                <li
                  key={`${run.dayIndex}-${run.startRow}`}
                  className="tabular flex items-baseline gap-2 text-sm"
                >
                  <span className="font-medium">
                    {runDayFormatter.format(dayColumns[run.dayIndex].date)}
                  </span>
                  <span className="text-muted-foreground">
                    {startLabel}–{endLabel}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <HeatmapGrid
        spec={grid}
        bySlot={data.bySlot}
        total={total}
        activeKey={activeKey}
        onActivate={setActiveKey}
        className="max-h-[min(55vh,30rem)]"
      />

      {/* 색상 강도 범례 */}
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span>0명</span>
        <div className="flex gap-1">
          <span className="bg-heat-0 size-4 rounded-[4px] border" />
          {HEAT_SWATCHES.map((swatch) => (
            <span key={swatch} className={`${swatch} size-4 rounded-[4px]`} />
          ))}
        </div>
        <span>{total}명</span>
      </div>

      <SlotDetail
        slotKey={activeKey}
        spec={grid}
        participants={data.participants}
        bySlot={data.bySlot}
      />

      <div className="grid gap-2.5">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/planner/${plannerId}`}>
            <CalendarCheck />내 시간 고치기
          </Link>
        </Button>

        {/* 결과를 보다가 "아직 덜 모였네, 링크 다시 보내야지"가 되는 자리다.
            링크를 다시 찾는 경로가 헤더 아이콘 하나뿐이면 놓치기 쉽다. */}
        <Button asChild variant="outline" className="h-11">
          <Link href={`/planner/${plannerId}/share`}>
            <Share2 />
            링크 다시 공유하기
          </Link>
        </Button>
      </div>
    </div>
  )
}
