'use client'

import { useMemo } from 'react'
import {
  buildDayColumns,
  buildSlotKeyMatrix,
  buildSlotRows,
  toGridSpec,
  type GridSpecDTO,
  type SlotCoord,
} from '@/lib/slots'
import { cn } from '@/lib/utils'

/**
 * 시간표의 레이아웃 원시 컴포넌트.
 *
 * 스크롤·고정 축·격자 구조만 담당하고 칸의 생김새는 호출한 쪽이 정한다.
 * 참여 화면(선택)과 결과 화면(히트맵)이 이 골격을 공유하므로 두 화면의
 * 격자가 서로 어긋날 수 없다.
 *
 * 세로 스크롤을 페이지에 맡기지 않고 이 컨테이너 안에서 처리한다.
 * `overflow-x` 를 켠 요소는 세로 방향도 스크롤 컨테이너가 되어버려서
 * 날짜 헤더를 sticky 로 고정하는 것이 불가능하기 때문이다.
 *
 * 행을 `display: contents` 로 두면 `role="row"` 를 유지하면서도 모든 칸이
 * 바깥 CSS 그리드에 직접 배치된다 — 접근성과 레이아웃을 동시에 만족시킨다.
 */

export type CellDescriptor = {
  className?: string
  /** 스크린리더에 읽힐 문장. 칸마다 반드시 의미가 있어야 한다. */
  label: string
  children?: React.ReactNode
  tabIndex?: number
  ariaSelected?: boolean
}

export type CellRenderer = (coord: SlotCoord & { slotKey: string }) => CellDescriptor

type Props = {
  spec: GridSpecDTO
  renderCell: CellRenderer
  containerRef?: React.Ref<HTMLDivElement>
  /** 격자 엘리먼트 ref. 드래그 엔진이 네이티브 리스너를 붙이는 대상이다. */
  gridRef?: React.Ref<HTMLDivElement>
  gridProps?: React.HTMLAttributes<HTMLDivElement>
  className?: string
}

const AXIS_WIDTH = '3.25rem'
/** 최소 44px — 터치 목표 크기 기준 */
const CELL_MIN_WIDTH = '2.75rem'
const CELL_HEIGHT = '2.75rem'

const dayFormatter = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  timeZone: 'UTC',
})
const weekdayFormatter = new Intl.DateTimeFormat('ko-KR', {
  weekday: 'short',
  timeZone: 'UTC',
})

export function ScheduleGrid({
  spec,
  renderCell,
  containerRef,
  gridRef,
  gridProps,
  className,
}: Props) {
  const { days, rows, slotKeys } = useMemo(() => {
    const gridSpec = toGridSpec(spec)
    return {
      days: buildDayColumns(gridSpec),
      rows: buildSlotRows(gridSpec),
      slotKeys: buildSlotKeyMatrix(gridSpec),
    }
  }, [spec])

  return (
    <div
      ref={containerRef}
      // 드래그 이동(panning)이 스크롤시킬 대상을 찾는 표식
      data-schedule-scroll=""
      /* scroll-snap 을 쓰지 않는다. 날짜 단위로 붙는 느낌은 있었지만, 끌어서
         이동할 때 스냅이 scrollLeft 를 가장 가까운 지점으로 되돌려 가로 이동이
         아예 먹히지 않았다. 얻는 것보다 잃는 게 크다. */
      className={cn(
        'relative overflow-auto overscroll-contain rounded-2xl border bg-card',
        className
      )}
    >
      <div
        {...gridProps}
        ref={gridRef}
        role="grid"
        aria-label="시간표"
        aria-rowcount={rows.length}
        aria-colcount={days.length}
        className={cn('grid w-max min-w-full', gridProps?.className)}
        /* gridProps 의 style 을 반드시 병합한다. 예전에는 이 style 이 spread 뒤에
           와서 호출한 쪽이 넘긴 touch-action 을 조용히 덮어썼다. */
        style={{
          gridTemplateColumns: `${AXIS_WIDTH} repeat(${days.length}, minmax(${CELL_MIN_WIDTH}, 1fr))`,
          ...gridProps?.style,
        }}
      >
        <div role="row" className="contents">
          {/* 좌상단 모서리 — 두 축이 만나므로 가장 위에 있어야 한다 */}
          <div className="sticky top-0 left-0 z-30 border-r border-b bg-card" />
          {days.map((day) => (
            <div
              key={day.dayIndex}
              role="columnheader"
              className="sticky top-0 z-20 border-b bg-card px-1 py-2 text-center"
            >
              <div className="text-xs text-muted-foreground">
                {weekdayFormatter.format(day.date)}
              </div>
              <div className="tabular text-sm font-medium">{dayFormatter.format(day.date)}</div>
            </div>
          ))}
        </div>

        {rows.map((row) => (
          <div role="row" className="contents" key={row.rowIndex}>
            <div
              role="rowheader"
              className="sticky left-0 z-10 flex items-start justify-end border-r bg-card pr-1.5"
              style={{ height: CELL_HEIGHT }}
            >
              {/* 30분 단위에서는 라벨이 빽빽해지므로 정시만 표시한다.
                  라벨은 그 행이 "시작하는" 시각이므로 행 위쪽에 맞춘다.
                  위로 끌어올리면 첫 행 라벨이 컨테이너 밖으로 잘린다. */}
              {row.minuteOfDay % 60 === 0 && (
                <span className="tabular pt-1 text-[11px] leading-none text-muted-foreground">
                  {row.label}
                </span>
              )}
            </div>

            {days.map((day) => {
              const key = slotKeys[day.dayIndex][row.rowIndex]
              const cell = renderCell({
                dayIndex: day.dayIndex,
                rowIndex: row.rowIndex,
                slotKey: key,
              })
              return (
                <div
                  key={day.dayIndex}
                  role="gridcell"
                  data-slot-cell=""
                  data-day={day.dayIndex}
                  data-row={row.rowIndex}
                  aria-label={cell.label}
                  aria-selected={cell.ariaSelected}
                  tabIndex={cell.tabIndex}
                  className={cn(
                    'border-r border-b border-border/60 outline-none last:border-r-0',
                    // 정시 경계를 진하게 해서 시간을 눈으로 세기 쉽게 한다
                    row.minuteOfDay % 60 === 0 && 'border-t border-t-border',
                    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    cell.className
                  )}
                  style={{ height: CELL_HEIGHT }}
                >
                  {cell.children}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
