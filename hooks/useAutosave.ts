'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

type Options<T> = {
  value: T
  /** 저장 요청. 실패는 예외 대신 false 로 알려준다. */
  save: (value: T) => Promise<boolean>
  delayMs?: number
  enabled?: boolean
}

/**
 * 값이 바뀌면 잠시 기다렸다가 한 번만 저장한다.
 *
 * 드래그로 수십 칸을 칠하면 상태가 연달아 바뀌므로 매번 저장하면 안 된다.
 * 저장이 진행 중일 때 값이 또 바뀌면, 끝난 뒤 최신 값으로 한 번 더 저장한다
 * (중간 값들은 건너뛴다).
 */
export function useAutosave<T>({ value, save, delayMs = 600, enabled = true }: Options<T>) {
  const [state, setState] = useState<SaveState>('idle')

  const latestRef = useRef(value)
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef(false)
  const dirtyRef = useRef(false)
  const mountedRef = useRef(false)
  const enabledRef = useRef(enabled)
  const saveRef = useRef(save)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const flush = useCallback(async () => {
    if (inFlightRef.current) {
      // 진행 중인 저장이 끝나면 다시 시도하도록 표시만 남긴다.
      dirtyRef.current = true
      return
    }

    inFlightRef.current = true
    setState('saving')

    try {
      let ok = await saveRef.current(latestRef.current)

      // 저장하는 동안 또 바뀌었다면 최신 값으로 한 번 더.
      while (ok && dirtyRef.current) {
        dirtyRef.current = false
        ok = await saveRef.current(latestRef.current)
      }

      setState(ok ? 'saved' : 'error')
    } catch {
      setState('error')
    } finally {
      inFlightRef.current = false
    }
  }, [])

  useEffect(() => {
    latestRef.current = value

    /* 막 활성화된 시점의 값은 이미 서버에 있는 상태다 (저장된 선택을 불러온 직후).
       그대로 저장하면 불필요한 왕복이 생기므로 건너뛴다. */
    const justEnabled = enabled && !enabledRef.current
    enabledRef.current = enabled

    // 첫 렌더의 초기값은 저장하지 않는다.
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (!enabled || justEnabled) return

    setState('pending')
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void flush()
    }, delayMs)

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [value, enabled, delayMs, flush])

  /** 오류 후 사용자가 직접 누르는 재시도 */
  const retry = useCallback(() => {
    dirtyRef.current = false
    void flush()
  }, [flush])

  return { state, retry }
}
