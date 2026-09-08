'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PositionPicker } from '@/components/planner/PositionPicker'
import { claimParticipation, joinPlanner } from '@/lib/actions/participant'
import { participantLabel } from '@/lib/identity'
import { rememberRoom } from '@/lib/storage'

type Saved = { name: string; position: string | null }

type Props = {
  plannerId: string
  /** 지금 쓰고 있는 이름 (수정 모드), 처음이면 빈 문자열 */
  defaultName: string
  defaultPosition?: string | null
  /** 이미 참여 중이면 표시 정보 바꾸기로 동작한다 */
  isEditing?: boolean
  onDone?: (saved?: Saved) => void
}

/** 되묻기 상태. 이름·포지션이 이미 있을 때 무엇을 이어받는지 보여준다. */
type PendingClaim = {
  participantId: string
  name: string
  position: string | null
  slotCount: number
}

/**
 * 이 방에서 쓸 이름과 포지션을 정하고 참여를 시작한다.
 *
 * 이름 칸에는 이름만 넣게 한다. 예전에는 "악기나 별명을 붙여도 좋아요"라고 권했는데,
 * 그러면 같은 사람이 폰에서 "진수", PC에서 "진수(기타)" 를 입력해 다른 사람이 된다.
 */
export function JoinForm({
  plannerId,
  defaultName,
  defaultPosition = null,
  isEditing = false,
  onDone,
}: Props) {
  const router = useRouter()
  const [name, setName] = useState(defaultName)
  const [position, setPosition] = useState(defaultPosition ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingClaim | null>(null)
  const [isPending, startTransition] = useTransition()

  /** 참여가 확정된 뒤 공통으로 하는 일. */
  function settle(saved: Saved) {
    // 다시 찾아올 수 있게 이 브라우저의 최근 방 목록에 남긴다.
    rememberRoom(plannerId)
    // 서버가 쿠키로 신원을 알기 때문에 새로 그리면 내 선택이 복원된다.
    router.refresh()
    onDone?.(saved)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    startTransition(async () => {
      const result = await joinPlanner({ plannerId, name, position })
      if (result.status === 'error') {
        setError(result.error)
        return
      }
      if (result.status === 'needs-claim') {
        setPending(result)
        return
      }
      settle({ name: result.name, position: result.position })
    })
  }

  function claim(candidate: PendingClaim) {
    setError(null)
    startTransition(async () => {
      const result = await claimParticipation({
        plannerId,
        participantId: candidate.participantId,
      })
      if (result.status === 'error') {
        setPending(null)
        setError(result.error)
        return
      }
      settle({ name: result.name, position: result.position })
    })
  }

  if (pending) {
    return (
      <div className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold tracking-tight">이미 있는 이름이에요</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">{participantLabel(pending)}</span> 님이
          이미 참여 중이에요
          {pending.slotCount > 0 && ` (가능 시간 ${pending.slotCount}칸 선택됨)`}. 다른 기기에서
          이어서 하시는 건가요?
        </p>

        <div className="mt-5 flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => setPending(null)}
          >
            다른 이름 쓰기
          </Button>
          <Button
            type="button"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => claim(pending)}
          >
            {isPending && <LoaderCircle className="animate-spin" />}
            이어서 하기
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm"
    >
      <h2 className="text-lg font-semibold tracking-tight">
        {isEditing ? '이름과 포지션 바꾸기' : '이 방에서 쓸 이름'}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        결과 화면에서 누가 언제 가능한지 보여줄 때 씁니다. 다른 기기에서 접속할 때 같은 사람인지
        알아보는 데도 이 두 가지를 씁니다.
      </p>

      <div className="mt-4 space-y-2">
        <Label htmlFor="display-name">이름</Label>
        <Input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 진수"
          maxLength={20}
          autoComplete="off"
          enterKeyHint="done"
          disabled={isPending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'display-name-error' : undefined}
        />
        {error && (
          <p id="display-name-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <div className="mt-4">
        <PositionPicker value={position} onChange={setPosition} disabled={isPending} />
      </div>

      <div className="mt-5 flex gap-2">
        {isEditing && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 flex-1"
            disabled={isPending}
            onClick={() => onDone?.()}
          >
            취소
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          className="h-12 flex-1"
          disabled={isPending || name.trim() === ''}
        >
          {isPending && <LoaderCircle className="animate-spin" />}
          {isEditing ? '저장' : '참여 시작'}
        </Button>
      </div>
    </form>
  )
}
