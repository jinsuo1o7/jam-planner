'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScheduleGrid, type CellRenderer } from '@/components/schedule/ScheduleGrid'
import { useDragSelect } from '@/hooks/useDragSelect'
import {
  buildDayColumns,
  buildSlotKeyMatrix,
  buildSlotRows,
  toGridSpec,
  type GridSpecDTO,
  type SlotCoord,
} from '@/lib/slots'

type Props = {
  spec: GridSpecDTO
  selected: Set<string>
  onChange: (next: Set<string>) => void
  disabled?: boolean
  /** true 면 드래그가 칠하기, false 면 네이티브 스크롤 */
  paintMode?: boolean
  className?: string
}

const labelFormatter = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  timeZone: 'UTC',
})

/** 가능한 시간을 드래그·탭·키보드로 고르는 시간표. */
export function SelectableGrid({
  spec,
  selected,
  onChange,
  disabled = false,
  paintMode = true,
  className,
}: Props) {
  const { matrix, dayLabels, rowLabels, dayCount, rowCount } = useMemo(() => {
    const gridSpec = toGridSpec(spec)
    const days = buildDayColumns(gridSpec)
    const rows = buildSlotRows(gridSpec)
    return {
      matrix: buildSlotKeyMatrix(gridSpec),
      dayLabels: days.map((d) => labelFormatter.format(d.date)),
      rowLabels: rows.map((r) => r.label),
      dayCount: days.length,
      rowCount: rows.length,
    }
  }, [spec])

  const keyAt = useCallback((coord: SlotCoord) => matrix[coord.dayIndex][coord.rowIndex], [matrix])

  // 드래그 엔진은 항상 최신 선택 상태를 읽어야 한다.
  const selectedRef = useRef(selected)
  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  const { gridProps, gridRef, isPainting } = useDragSelect({
    selectedRef,
    keyAt,
    onCommit: onChange,
    paintMode,
    disabled,
  })

  const [focused, setFocused] = useState<SlotCoord>({ dayIndex: 0, rowIndex: 0 })

  const focusCell = useCallback(
    (coord: SlotCoord) => {
      setFocused(coord)
      gridRef.current
        ?.querySelector<HTMLElement>(
          `[data-day="${coord.dayIndex}"][data-row="${coord.rowIndex}"]`
        )
        ?.focus()
    },
    [gridRef]
  )

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return

      const move = (dDay: number, dRow: number) => {
        event.preventDefault()
        focusCell({
          dayIndex: Math.min(dayCount - 1, Math.max(0, focused.dayIndex + dDay)),
          rowIndex: Math.min(rowCount - 1, Math.max(0, focused.rowIndex + dRow)),
        })
      }

      switch (event.key) {
        case 'ArrowRight':
          return move(1, 0)
        case 'ArrowLeft':
          return move(-1, 0)
        case 'ArrowDown':
          return move(0, 1)
        case 'ArrowUp':
          return move(0, -1)
        case ' ':
        case 'Enter': {
          event.preventDefault()
          const key = keyAt(focused)
          const next = new Set(selectedRef.current)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          onChange(next)
          return
        }
        default:
          return
      }
    },
    [dayCount, disabled, focused, focusCell, keyAt, onChange, rowCount]
  )

  const renderCell = useCallback<CellRenderer>(
    ({ dayIndex, rowIndex, slotKey }) => {
      const isSelected = selected.has(slotKey)
      const isFocused = focused.dayIndex === dayIndex && focused.rowIndex === rowIndex

      return {
        label: `${dayLabels[dayIndex]} ${rowLabels[rowIndex]} ${isSelected ? '가능' : '선택 안 됨'}`,
        ariaSelected: isSelected,
        tabIndex: disabled ? undefined : isFocused ? 0 : -1,
        className: [
          'transition-colors duration-75',
          isSelected ? 'bg-heat-4' : 'bg-card',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-accent',
        ].join(' '),
      }
    },
    [dayLabels, disabled, focused, rowLabels, selected]
  )

  return (
    <ScheduleGrid
      spec={spec}
      renderCell={renderCell}
      gridRef={gridRef}
      gridProps={{
        ...(disabled ? {} : gridProps),
        onKeyDown,
        // 칠하는 중에는 텍스트 선택이 끼어들지 않게 한다
        className: isPainting ? 'select-none' : undefined,
      }}
      className={className}
    />
  )
}
