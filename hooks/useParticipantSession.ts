'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocalValue } from '@/hooks/useLocalValue'
import { resumeParticipation, type JoinResult } from '@/lib/actions/participant'
import { rememberPlanner, removeLocal, storageKeys, writeLocal } from '@/lib/storage'

export type ParticipantSession = { participantId: string; name: string }
export type SessionPhase = 'checking' | 'anonymous' | 'joined'

/**
 * 참여자 신원(localStorage 토큰)을 다루는 공통 로직.
 *
 * 시간 선택 화면과 곡 제안 화면이 같은 신원을 써야 하므로 한곳에 모았다.
 * 토큰은 브라우저에만 있어 서버가 SSR 시점에 알 수 없기 때문에, 마운트 후
 * 한 번 서버에 물어보고 이름과 기존 선택을 받아온다.
 */
export function useParticipantSession(plannerId: string) {
  const storedToken = useLocalValue(storageKeys.participant(plannerId))

  const [session, setSession] = useState<ParticipantSession | null>(null)
  const [resumedSlots, setResumedSlots] = useState<string[] | null>(null)
  const [resumeFailed, setResumeFailed] = useState(false)

  // 상태를 effect 에서 만들지 않고 유도한다.
  const phase: SessionPhase = session
    ? 'joined'
    : !storedToken || resumeFailed
      ? 'anonymous'
      : 'checking'

  useEffect(() => {
    if (!storedToken || session || resumeFailed) return

    let cancelled = false
    void (async () => {
      const result = await resumeParticipation(plannerId, storedToken)
      if (cancelled) return

      if (result.ok) {
        setResumedSlots(result.slots)
        setSession({ participantId: result.participantId, name: result.name })
        // 다시 찾아올 수 있게 최근 일정 목록 맨 앞으로 올린다.
        rememberPlanner(plannerId)
      } else {
        // 관리자가 참여자를 지웠거나 다른 일정의 토큰이었다.
        removeLocal(storageKeys.participant(plannerId))
        setResumeFailed(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [plannerId, storedToken, session, resumeFailed])

  const join = useCallback(
    (result: Extract<JoinResult, { ok: true }>) => {
      writeLocal(storageKeys.participant(plannerId), result.participantId)
      writeLocal(storageKeys.recentName, result.name)
      rememberPlanner(plannerId)
      setResumedSlots(result.slots)
      setSession({ participantId: result.participantId, name: result.name })
      setResumeFailed(false)
    },
    [plannerId]
  )

  /** 서버가 토큰을 거부했을 때 (참여자 삭제 등) 이름 입력으로 되돌린다. */
  const invalidate = useCallback(() => {
    removeLocal(storageKeys.participant(plannerId))
    setSession(null)
    setResumeFailed(true)
  }, [plannerId])

  return { phase, session, resumedSlots, join, invalidate }
}
