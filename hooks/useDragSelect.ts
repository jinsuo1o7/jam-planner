'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { expandRect, type SlotCoord } from '@/lib/slots'

/**
 * 시간표 드래그/터치 선택 엔진.
 *
 * ## 스크롤과 칠하기의 충돌
 * 격자에 `touch-action: none` 을 걸어버리면 모바일에서 시간표를 스크롤할 수
 * 없게 된다. 반대로 그냥 두면 드래그가 전부 스크롤로 먹힌다. 그래서 의도를
 * 구분한다.
 *
 * - 마우스/펜: 누르는 즉시 칠하기. 데스크톱은 스크롤과 겹치지 않는다.
 * - 터치: 누른 뒤 `HOLD_MS` 동안 큰 움직임이 없으면 칠하기로 전환한다.
 *   그 전에 움직이면 스크롤로 넘긴다. 짧게 탭하면 그 칸만 토글한다.
 *
 * ## 성능
 * 드래그 중에는 React 상태를 건드리지 않는다. 미리보기는 각 칸의
 * `data-preview` 속성만 직접 바꿔서 표현하고, 손을 뗄 때 한 번만 커밋한다.
 * `pointermove` 는 requestAnimationFrame 으로 합친다.
 */

/** 터치에서 칠하기로 전환되기까지의 시간 */
const HOLD_MS = 140
/** 이 거리 이상 움직이면 스크롤 의도로 본다 */
const SCROLL_SLOP_PX = 10

type Mode = 'idle' | 'pending' | 'painting' | 'scrolling'

type Options = {
  /** 항상 최신 선택 상태를 가리키는 ref */
  selectedRef: React.RefObject<Set<string>>
  keyAt: (coord: SlotCoord) => string
  onCommit: (next: Set<string>) => void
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

export function useDragSelect({ selectedRef, keyAt, onCommit, disabled = false }: Options) {
  const [isPainting, setIsPainting] = useState(false)

  const modeRef = useRef<Mode>('idle')
  const anchorRef = useRef<SlotCoord | null>(null)
  const paintToRef = useRef(true)
  const startPointRef = useRef({ x: 0, y: 0 })
  const lastPointRef = useRef({ x: 0, y: 0 })
  const holdTimerRef = useRef<number | null>(null)
  const frameRef = useRef<number | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  /** 'day:row' → 칸 엘리먼트. 제스처 시작 때 한 번만 만든다. */
  const cellMapRef = useRef<Map<string, HTMLElement>>(new Map())
  /** 지금 미리보기 표시가 걸려 있는 칸들 */
  const previewedRef = useRef<Set<HTMLElement>>(new Set())

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }, [])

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
  const paintPreview = useCallback(
    (current: SlotCoord) => {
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

      // 범위에서 빠진 칸의 표시를 지운다
      for (const el of previewedRef.current) {
        if (!next.has(el)) el.removeAttribute('data-preview')
      }
      previewedRef.current = next
    },
    []
  )

  const beginPainting = useCallback(
    (coord: SlotCoord) => {
      modeRef.current = 'painting'
      setIsPainting(true)
      anchorRef.current = coord
      // 앵커가 비어 있으면 칠하기, 이미 차 있으면 지우기
      paintToRef.current = !selectedRef.current.has(keyAt(coord))
      cellMapRef.current = buildCellMap()
      paintPreview(coord)
    },
    [buildCellMap, keyAt, paintPreview, selectedRef]
  )

  const finish = useCallback(
    (commit: boolean) => {
      clearHoldTimer()
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }

      const anchor = anchorRef.current
      const wasPainting = modeRef.current === 'painting'

      if (commit && wasPainting && anchor) {
        const current = coordFromPoint(lastPointRef.current.x, lastPointRef.current.y) ?? anchor
        const next = new Set(selectedRef.current)
        for (const coord of expandRect(anchor, current)) {
          const key = keyAt(coord)
          if (paintToRef.current) next.add(key)
          else next.delete(key)
        }
        onCommit(next)
      }

      clearPreview()
      modeRef.current = 'idle'
      anchorRef.current = null
      pointerIdRef.current = null
      setIsPainting(false)
    },
    [clearHoldTimer, clearPreview, keyAt, onCommit, selectedRef]
  )

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || event.button !== 0) return
      const coord = coordFromPoint(event.clientX, event.clientY)
      if (!coord) return

      pointerIdRef.current = event.pointerId
      startPointRef.current = { x: event.clientX, y: event.clientY }
      lastPointRef.current = { x: event.clientX, y: event.clientY }

      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // 캡처를 못 잡아도 document 리스너로 계속 추적한다
      }

      if (event.pointerType === 'touch') {
        // 스크롤일지 칠하기일지 아직 모른다. 잠시 기다린다.
        modeRef.current = 'pending'
        anchorRef.current = coord
        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null
          if (modeRef.current === 'pending') beginPainting(coord)
        }, HOLD_MS)
        return
      }

      event.preventDefault()
      beginPainting(coord)
    },
    [beginPainting, disabled]
  )

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (modeRef.current === 'idle' || modeRef.current === 'scrolling') return
      if (pointerIdRef.current !== null && event.pointerId !== pointerIdRef.current) return

      lastPointRef.current = { x: event.clientX, y: event.clientY }

      if (modeRef.current === 'pending') {
        const dx = event.clientX - startPointRef.current.x
        const dy = event.clientY - startPointRef.current.y
        if (Math.hypot(dx, dy) > SCROLL_SLOP_PX) {
          // 손가락이 먼저 움직였다 → 스크롤에 양보한다
          clearHoldTimer()
          modeRef.current = 'scrolling'
          anchorRef.current = null
        }
        return
      }

      // painting: 프레임당 한 번만 갱신한다
      event.preventDefault()
      if (frameRef.current !== null) return
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null
        if (modeRef.current !== 'painting') return
        const coord = coordFromPoint(lastPointRef.current.x, lastPointRef.current.y)
        if (coord) paintPreview(coord)
      })
    },
    [clearHoldTimer, paintPreview]
  )

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== null && event.pointerId !== pointerIdRef.current) return

      // 짧게 탭한 경우: 아직 pending 이면 그 칸만 토글한다
      if (modeRef.current === 'pending') {
        const coord = anchorRef.current
        clearHoldTimer()
        if (coord) {
          const key = keyAt(coord)
          const next = new Set(selectedRef.current)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          onCommit(next)
        }
        modeRef.current = 'idle'
        anchorRef.current = null
        pointerIdRef.current = null
        return
      }

      finish(true)
    },
    [clearHoldTimer, finish, keyAt, onCommit, selectedRef]
  )

  const onPointerCancel = useCallback(() => finish(false), [finish])

  /**
   * 칠하는 중에는 브라우저 스크롤을 막아야 한다.
   *
   * `touch-action` 을 도중에 바꾸는 방법은 통하지 않는다 — 브라우저는 제스처가
   * 시작될 때의 값으로 판단을 굳힌다. 그래서 passive 가 아닌 touchmove 리스너를
   * 직접 붙여 preventDefault 한다. React 의 합성 이벤트로는 passive 여부를
   * 지정할 수 없으므로 네이티브로 등록한다.
   */
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return

    const blockScrollWhilePainting = (event: TouchEvent) => {
      if (modeRef.current === 'painting' && event.cancelable) event.preventDefault()
    }

    grid.addEventListener('touchmove', blockScrollWhilePainting, { passive: false })
    return () => grid.removeEventListener('touchmove', blockScrollWhilePainting)
  }, [])

  // 언마운트 중 남은 타이머/프레임 정리
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  return {
    isPainting,
    /** 격자 엘리먼트에 붙인다. 네이티브 touchmove 리스너가 여기에 등록된다. */
    gridRef,
    gridProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    } satisfies React.HTMLAttributes<HTMLDivElement>,
  }
}
