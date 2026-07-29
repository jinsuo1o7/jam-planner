'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, ChartNoAxesColumn, CircleAlert, Info, LoaderCircle, Lock } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { SelectableGrid } from '@/components/schedule/SelectableGrid'
import { NameGate } from '@/components/planner/NameGate'
import { useAutosave } from '@/hooks/useAutosave'
import { useLocalValue } from '@/hooks/useLocalValue'
import { saveAvailability } from '@/lib/actions/availability'
import { resumeParticipation, type JoinResult } from '@/lib/actions/participant'
import { removeLocal, storageKeys, writeLocal } from '@/lib/storage'
import type { GridSpecDTO } from '@/lib/slots'

type Props = {
  plannerId: string
  grid: GridSpecDTO
  closed: boolean
}

type Phase = 'checking' | 'anonymous' | 'joined'

function SaveIndicator({ state, onRetry }: { state: string; onRetry: () => void }) {
  if (state === 'error') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="flex items-center gap-1.5 text-sm font-medium text-destructive"
      >
        <CircleAlert className="size-4" />
        저장 실패 — 다시 시도
      </button>
    )
  }
  if (state === 'saving' || state === 'pending') {
    return (
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" />
        저장 중
      </span>
    )
  }
  if (state === 'saved') {
    return (
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Check className="size-4 text-primary" />
        저장됨
      </span>
    )
  }
  return null
}

type Session = { participantId: string; name: string }

export function ParticipationPanel({ plannerId, grid, closed }: Props) {
  /* 토큰은 localStorage 에 있어 서버가 SSR 시점에 알 수 없다.
     그래서 마운트 후에 한 번 이어가기를 요청한다. */
  const storedToken = useLocalValue(storageKeys.participant(plannerId))

  const [session, setSession] = useState<Session | null>(null)
  const [resumeFailed, setResumeFailed] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  // 상태를 effect 에서 만들지 않고 유도한다.
  const phase: Phase = session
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
        setSelected(new Set(result.slots))
        setSession({ participantId: result.participantId, name: result.name })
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

  const handleJoined = useCallback(
    (result: Extract<JoinResult, { ok: true }>) => {
      writeLocal(storageKeys.participant(plannerId), result.participantId)
      writeLocal(storageKeys.recentName, result.name)
      setSelected(new Set(result.slots))
      setSession({ participantId: result.participantId, name: result.name })
    },
    [plannerId]
  )

  const participantId = session?.participantId ?? null
  const name = session?.name ?? ''

  const save = useCallback(
    async (value: Set<string>) => {
      if (!participantId) return false
      const result = await saveAvailability({
        plannerId,
        participantId,
        slots: [...value],
      })
      if (!result.ok) {
        if (result.expired) {
          removeLocal(storageKeys.participant(plannerId))
          setSession(null)
          setResumeFailed(true)
        }
        toast.error(result.error)
        return false
      }
      return true
    },
    [participantId, plannerId]
  )

  const { state: saveState, retry } = useAutosave({
    value: selected,
    save,
    enabled: phase === 'joined' && !closed,
  })

  if (phase === 'checking') {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-muted-foreground">
        <LoaderCircle className="size-5 animate-spin" />
      </div>
    )
  }

  if (phase === 'anonymous') {
    return (
      <div className="px-5 py-8">
        {closed && (
          <p className="mx-auto mb-4 flex max-w-sm items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Lock className="size-4 shrink-0" />
            마감된 일정이라 새로 참여할 수 없어요.
          </p>
        )}
        {!closed && <NameGate plannerId={plannerId} onJoined={handleJoined} />}
        <div className="mt-5 text-center">
          <Button asChild variant="ghost">
            <Link href={`/planner/${plannerId}/result`}>
              <ChartNoAxesColumn />
              결과만 보기
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col px-4 pb-4">
      <div className="flex h-11 items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm">
          <span className="font-medium">{name}</span>
          <span className="text-muted-foreground"> 님으로 참여 중</span>
        </p>
        <SaveIndicator state={saveState} onRetry={retry} />
      </div>

      {closed ? (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          마감된 일정이에요. 선택을 바꿀 수 없습니다.
        </p>
      ) : (
        <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Info className="size-3.5 shrink-0" />
          탭하면 한 칸, 꾹 눌러서 끌면 여러 칸을 한 번에 칠할 수 있어요.
        </p>
      )}

      <SelectableGrid
        spec={grid}
        selected={selected}
        onChange={setSelected}
        disabled={closed}
        className="max-h-[min(60vh,32rem)] flex-1"
      />

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="tabular text-sm text-muted-foreground">
          {selected.size > 0 ? `${selected.size}칸 선택` : '아직 고른 시간이 없어요'}
        </p>
        <Button asChild variant="outline">
          <Link href={`/planner/${plannerId}/result`}>
            <ChartNoAxesColumn />
            결과 보기
          </Link>
        </Button>
      </div>
    </div>
  )
}
