'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { expandRect, type SlotCoord } from '@/lib/slots'

/**
 * 시간표 드래그/터치 선택 엔진.
 *
 * ## 스크롤과 칠하기의 충돌을 "모드"로 해결한다
 * 한 손가락 드래그는 스크롤일 수도 칠하기일 수도 있다. 예전에는 140ms 홀드로
 * 의도를 추측했는데, 누르는 동안 손가락이 조금씩 움직이는 게 자연스러워서
 * 자꾸 스크롤로 새고 "드래그가 안 된다"는 결과가 됐다.
 *
 * 그래서 추측을 버리고 호출한 쪽이 모드를 정한다.
 * - `paintMode: true`  — 누르면 바로 칠한다. 격자에 `touch-action: none` 을
 *   **처음부터** 걸어 두므로 브라우저가 스크롤로 가로채지 않는다.
 *   (`touch-action` 은 제스처가 시작될 때의 값으로 굳는다. 도중에 바꾸는 방식은
 *   통하지 않는다 — 이게 예전 구현이 실패한 두 번째 이유였다.)
 * - `paintMode: false` — 칠하지 않는다. 네이티브 스크롤이 그대로 살아 있고,
 *   탭으로 한 칸씩만 토글한다.
 *
 * 탭 한 번은 두 모드에서 모두 한 칸을 토글한다.
 *
 * ## 성능
 * 드래그 중에는 React 상태를 건드리지 않는다. 미리보기는 각 칸의
 * `data-preview` 속성만 직접 바꿔서 표현하고, 손을 뗄 때 한 번만 커밋한다.
 * `pointermove` 는 requestAnimationFrame 으로 합친다.
 */

/** 이 거리 안에서 손을 떼면 드래그가 아니라 탭으로 본다 */
const TAP_SLOP_PX = 8

type Options = {
  /** 항상 최신 선택 상태를 가리키는 ref */
  selectedRef: React.RefObject<Set<string>>
  keyAt: (coord: SlotCoord) => string
  onCommit: (next: Set<string>) => void
  /** 드래그로 칠할 수 있는 모드인지 */
  paintMode: boolean
  disabled?: boolean
}

function coordFromPoint(x: number, y: number): SlotCoord | null {
  const el = document.elementFromPoint(x, y)
  const cell = el?.closest<HTMLElement>('[data-slot-cell]')
  if (!cell) return null
  const dayIndex = Number(cell.dataset.day)
  const rowIndex = Number(cell.dataset.row)
  if (Number.isNaN(dayIndex) || Number.isNaN(rowIndex)) return null
  return { dayIndex, rowIndex }
}

export function useDragSelect({
  selectedRef,
  keyAt,
  onCommit,
  paintMode,
  disabled = false,
}: Options) {
  const [isPainting, setIsPainting] = useState(false)

  const activeRef = useRef(false)
  const movedRef = useRef(false)
  const anchorRef = useRef<SlotCoord | null>(null)
  const paintToRef = useRef(true)
  const startPointRef = useRef({ x: 0, y: 0 })
  const lastPointRef = useRef({ x: 0, y: 0 })
  const frameRef = useRef<number | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  /** 이동 모드에서 마우스로 끌어 스크롤할 때의 시작 상태 */
  const panRef = useRef<{ el: HTMLElement; left: number; top: number } | null>(null)
  /** 'day:row' → 칸 엘리먼트. 제스처 시작 때 한 번만 만든다. */
  const cellMapRef = useRef<Map<string, HTMLElement>>(new Map())
  /** 지금 미리보기 표시가 걸려 있는 칸들 */
  const previewedRef = useRef<Set<HTMLElement>>(new Set())

  const clearPreview = useCallback(() => {
    for (const el of previewedRef.current) el.removeAttribute('data-preview')
    previewedRef.current.clear()
  }, [])

  const buildCellMap = useCallback(() => {
    const map = new Map<string, HTMLElement>()
    const grid = gridRef.current
    if (!grid) return map
    for (const el of grid.querySelectorAll<HTMLElement>('[data-slot-cell]')) {
      map.set(`${el.dataset.day}:${el.dataset.row}`, el)
    }
    return map
  }, [])

  /** 앵커 → 현재 칸의 사각 범위를 미리보기로 칠한다. */
  const paintPreview = useCallback((current: SlotCoord) => {
    const anchor = anchorRef.current
    if (!anchor) return

    const next = new Set<HTMLElement>()
    const value = paintToRef.current ? 'on' : 'off'

    for (const coord of expandRect(anchor, current)) {
      const el = cellMapRef.current.get(`${coord.dayIndex}:${coord.rowIndex}`)
      if (!el) continue
      next.add(el)
      if (el.getAttribute('data-preview') !== value) el.setAttribute('data-preview', value)
    }

    for (const el of previewedRef.current) {
      if (!next.has(el)) el.removeAttribute('data-preview')
    }
    previewedRef.current = next
  }, [])

  const toggleSingle = useCallback(
    (coord: SlotCoord) => {
      const key = keyAt(coord)
      const next = new Set(selectedRef.current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      onCommit(next)
    },
    [keyAt, onCommit, selectedRef]
  )

  const reset = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    clearPreview()
    activeRef.current = false
    movedRef.current = false
    anchorRef.current = null
    pointerIdRef.current = null
    panRef.current = null
    setIsPainting(false)
  }, [clearPreview])

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || event.button !== 0) return
      const coord = coordFromPoint(event.clientX, event.clientY)
      if (!coord) return

      pointerIdRef.current = event.pointerId
      startPointRef.current = { x: event.clientX, y: event.clientY }
      lastPointRef.current = { x: event.clientX, y: event.clientY }
      activeRef.current = true
      movedRef.current = false
      anchorRef.current = coord

      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // 캡처를 못 잡아도 pointerup 으로 마무리된다
      }

      if (!paintMode) {
        /* 이동 모드에서 마우스로 끌면 스크롤한다.
           터치는 브라우저가 알아서 스크롤하므로 건드리지 않는다 — 여기서 또
           움직이면 두 번 스크롤된다. 반면 마우스 드래그는 브라우저가 스크롤로
           해석하지 않기 때문에(휠만 스크롤한다) 직접 옮겨줘야 한다. */
        if (event.pointerType !== 'touch') {
          const scroller = event.currentTarget.closest<HTMLElement>('[data-schedule-scroll]')
          if (scroller) {
            panRef.current = { el: scroller, left: scroller.scrollLeft, top: scroller.scrollTop }
            event.preventDefault()
          }
        }
        return
      }

      // 칠하기 모드: 지체 없이 시작한다. 앵커가 비어 있으면 칠하고, 차 있으면 지운다.
      setIsPainting(true)
      paintToRef.current = !selectedRef.current.has(keyAt(coord))
      cellMapRef.current = buildCellMap()
      paintPreview(coord)
    },
    [buildCellMap, disabled, keyAt, paintMode, paintPreview, selectedRef]
  )

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!activeRef.current) return
      if (pointerIdRef.current !== null && event.pointerId !== pointerIdRef.current) return

      lastPointRef.current = { x: event.clientX, y: event.clientY }

      const dx = event.clientX - startPointRef.current.x
      const dy = event.clientY - startPointRef.current.y
      if (Math.hypot(dx, dy) > TAP_SLOP_PX) movedRef.current = true

      if (!paintMode) {
        // 이동 모드(마우스): 시작 지점 기준으로 스크롤 위치를 옮긴다
        const pan = panRef.current
        if (pan) {
          pan.el.scrollLeft = pan.left - dx
          pan.el.scrollTop = pan.top - dy
        }
        return
      }

      // 프레임당 한 번만 갱신한다
      if (frameRef.current !== null) return
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null
        if (!activeRef.current) return
        const coord = coordFromPoint(lastPointRef.current.x, lastPointRef.current.y)
        if (coord) paintPreview(coord)
      })
    },
    [paintMode, paintPreview]
  )

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!activeRef.current) return
      if (pointerIdRef.current !== null && event.pointerId !== pointerIdRef.current) return

      const anchor = anchorRef.current

      if (anchor) {
        if (!movedRef.current) {
          // 제자리에서 떼었다 = 탭. 두 모드 모두 그 칸만 토글한다.
          toggleSingle(anchor)
        } else if (!paintMode) {
          /* 이동 모드에서 손가락이 움직였다 = 스크롤하려던 것.
             여기서 토글하면 스크롤할 때마다 칸이 바뀐다. 아무것도 하지 않는다. */
        } else {
          const current =
            coordFromPoint(lastPointRef.current.x, lastPointRef.current.y) ?? anchor
          const next = new Set(selectedRef.current)
          for (const coord of expandRect(anchor, current)) {
            const key = keyAt(coord)
            if (paintToRef.current) next.add(key)
            else next.delete(key)
          }
          onCommit(next)
        }
      }

      reset()
    },
    [keyAt, onCommit, paintMode, reset, selectedRef, toggleSingle]
  )

  const onPointerCancel = useCallback(() => reset(), [reset])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  return {
    isPainting,
    /** 격자 엘리먼트에 붙인다. */
    gridRef,
    gridProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      /* 칠하기 모드에서는 제스처가 시작되기 전부터 스크롤을 막아 두어야 한다.
         도중에 바꾸면 브라우저가 이미 스크롤로 판단해 버린다.
         이동 모드에서는 마우스로 끌 수 있다는 것을 커서로 알린다. */
      style:
        paintMode && !disabled
          ? { touchAction: 'none' as const }
          : !disabled
            ? { cursor: 'grab' as const }
            : undefined,
    } satisfies React.HTMLAttributes<HTMLDivElement>,
  }
}
