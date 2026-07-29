'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { Check, ChartNoAxesColumn, CircleAlert, Info, LoaderCircle, Lock } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { SelectableGrid } from '@/components/schedule/SelectableGrid'
import { NameGate } from '@/components/planner/NameGate'
import { useAutosave } from '@/hooks/useAutosave'
import { useParticipantSession } from '@/hooks/useParticipantSession'
import { saveAvailability } from '@/lib/actions/availability'
import type { GridSpecDTO } from '@/lib/slots'

type Props = {
  plannerId: string
  grid: GridSpecDTO
  closed: boolean
}

/** 읽기 전용 격자에 넘기는 고정 값 — 매 렌더 새 객체를 만들지 않는다. */
const EMPTY_SELECTION = new Set<string>()
const noop = () => {}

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

export function ParticipationPanel({ plannerId, grid, closed }: Props) {
  const { phase, session, resumedSlots, join, invalidate } = useParticipantSession(plannerId)
  const participantId = session?.participantId ?? null
  const name = session?.name ?? ''

  const [selected, setSelected] = useState<Set<string>>(new Set())

  // 서버에서 받아온 기존 선택을 한 번만 반영한다.
  const [appliedFor, setAppliedFor] = useState<string | null>(null)
  if (resumedSlots && participantId && appliedFor !== participantId) {
    setSelected(new Set(resumedSlots))
    setAppliedFor(participantId)
  }

  const save = useCallback(
    async (value: Set<string>) => {
      if (!participantId) return false
      const result = await saveAvailability({
        plannerId,
        participantId,
        slots: [...value],
      })
      if (!result.ok) {
        if (result.expired) invalidate()
        toast.error(result.error)
        return false
      }
      return true
    },
    [invalidate, participantId, plannerId]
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
        {!closed && <NameGate plannerId={plannerId} onJoined={join} />}

        <div className="mt-5 text-center">
          <Button asChild variant="ghost">
            <Link href={`/planner/${plannerId}/result`}>
              <ChartNoAxesColumn />
              결과만 보기
            </Link>
          </Button>
        </div>

        {/* 이름을 넣지 않아도 어떤 날짜·시간을 조율하는지는 볼 수 있어야 한다. */}
        <div className="mt-6">
          <p className="mb-2 text-xs text-muted-foreground">조율 중인 시간표</p>
          <SelectableGrid
            spec={grid}
            selected={EMPTY_SELECTION}
            onChange={noop}
            disabled
            className="max-h-[min(45vh,24rem)]"
          />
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
