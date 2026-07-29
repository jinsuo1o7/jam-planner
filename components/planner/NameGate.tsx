'use client'

import { useState, useTransition } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLocalValue } from '@/hooks/useLocalValue'
import { joinPlanner, type JoinResult } from '@/lib/actions/participant'
import { storageKeys } from '@/lib/storage'

type Props = {
  plannerId: string
  onJoined: (result: Extract<JoinResult, { ok: true }>) => void
}

/**
 * 이름만 받아 참여를 시작한다. 회원가입은 없다.
 *
 * 마지막에 쓴 이름을 기억해 두고 기본값으로 채워 준다 — 같은 사람이 여러 일정에
 * 참여하는 경우가 대부분이다.
 */
export function NameGate({ plannerId, onJoined }: Props) {
  // 기억된 이름은 사용자가 직접 고치기 전까지 기본값으로 보여준다.
  const remembered = useLocalValue(storageKeys.recentName)
  const [draft, setDraft] = useState<string | null>(null)
  const name = draft ?? remembered ?? ''

  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    startTransition(async () => {
      const result = await joinPlanner({ plannerId, name })
      if (result.ok) onJoined(result)
      else setError(result.error)
    })
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm"
    >
      <h2 className="text-lg font-semibold tracking-tight">이름을 알려주세요</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        회원가입은 없어요. 결과 화면에서 누가 언제 가능한지 보여줄 때 이 이름을 씁니다.
      </p>

      <div className="mt-4 space-y-2">
        <Label htmlFor="participant-name">이름</Label>
        <Input
          id="participant-name"
          value={name}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="예: 지수"
          maxLength={20}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'participant-name-error' : undefined}
        />
        {error && (
          <p id="participant-name-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <Button type="submit" size="lg" className="mt-5 h-12 w-full" disabled={isPending}>
        {isPending && <LoaderCircle className="animate-spin" />}
        {isPending ? '들어가는 중' : '시작하기'}
      </Button>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        선택한 시간은 이 기기에 연결돼요. 다른 기기에서는 수정할 수 없습니다.
      </p>
    </form>
  )
}
