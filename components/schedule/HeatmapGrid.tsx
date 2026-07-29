'use client'

import { useCallback, useMemo } from 'react'
import { ScheduleGrid, type CellRenderer } from '@/components/schedule/ScheduleGrid'
import { countAt, heatLevel } from '@/lib/result'
import {
  buildDayColumns,
  buildSlotKeyMatrix,
  buildSlotRows,
  toGridSpec,
  type GridSpecDTO,
} from '@/lib/slots'

type Props = {
  spec: GridSpecDTO
  bySlot: Record<string, number[]>
  total: number
  activeKey: string | null
  onActivate: (slotKey: string | null) => void
  className?: string
}

const HEAT_BG = [
  'bg-heat-0',
  'bg-heat-1',
  'bg-heat-2',
  'bg-heat-3',
  'bg-heat-4',
  'bg-heat-5',
] as const

const labelFormatter = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  timeZone: 'UTC',
})

/** 인원수를 색상 강도로 보여주는 읽기 전용 시간표. */
export function HeatmapGrid({
  spec,
  bySlot,
  total,
  activeKey,
  onActivate,
  className,
}: Props) {
  const { dayLabels, rowLabels, matrix } = useMemo(() => {
    const gridSpec = toGridSpec(spec)
    return {
      dayLabels: buildDayColumns(gridSpec).map((d) => labelFormatter.format(d.date)),
      rowLabels: buildSlotRows(gridSpec).map((r) => r.label),
      matrix: buildSlotKeyMatrix(gridSpec),
    }
  }, [spec])

  /* 칸마다 핸들러를 달면 수백~수천 개가 생긴다. 격자 하나에서 위임 처리하고,
     좌표는 data 속성에서 읽어 행렬로 되돌린다 (HTML 에 키를 심지 않는다). */
  const keyFromEvent = useCallback(
    (target: EventTarget | null): string | null => {
      const cell = (target as HTMLElement | null)?.closest<HTMLElement>('[data-slot-cell]')
      if (!cell) return null
      const day = Number(cell.dataset.day)
      const row = Number(cell.dataset.row)
      return matrix[day]?.[row] ?? null
    },
    [matrix]
  )

  const renderCell = useCallback<CellRenderer>(
    ({ dayIndex, rowIndex, slotKey }) => {
      const count = countAt(bySlot, slotKey)
      const level = heatLevel(count, total)
      const isActive = activeKey === slotKey

      return {
        label: `${dayLabels[dayIndex]} ${rowLabels[rowIndex]} ${count}명 가능`,
        tabIndex: -1,
        className: [
          HEAT_BG[level],
          'relative cursor-pointer',
          level >= 4 ? 'text-heat-strong-fg' : 'text-foreground/60',
          count === total && total > 0 ? 'ring-1 ring-inset ring-primary/30' : '',
          isActive ? 'outline-2 -outline-offset-2 outline-foreground' : '',
        ].join(' '),
        children:
          count > 0 ? (
            <span className="tabular pointer-events-none flex h-full items-center justify-center text-[11px] font-medium">
              {count}
            </span>
          ) : null,
      }
    },
    [activeKey, bySlot, dayLabels, rowLabels, total]
  )

  return (
    <ScheduleGrid
      spec={spec}
      renderCell={renderCell}
      gridProps={{
        onClick: (event) => onActivate(keyFromEvent(event.target)),
        // 데스크톱에서는 마우스를 올리기만 해도 상세가 따라온다
        onPointerOver: (event) => {
          if (event.pointerType !== 'mouse') return
          const key = keyFromEvent(event.target)
          if (key) onActivate(key)
        },
      }}
      className={className}
    />
  )
}
