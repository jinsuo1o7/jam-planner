'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { joinPlanner } from '@/lib/actions/participant'
import { rememberRoom } from '@/lib/storage'

type Props = {
  plannerId: string
  /** 소셜 프로필에서 가져온 기본 이름, 또는 지금 쓰고 있는 이름 */
  defaultName: string
  /** 이미 참여 중이면 이름 바꾸기로 동작한다 */
  isEditing?: boolean
  /**
   * 저장/취소 후 호출된다 (수정 모드에서 폼을 닫는 데 쓴다).
   * 저장한 경우 서버가 확정한 이름을 함께 넘긴다 — RSC 갱신이 도착하기 전에
   * 화면을 먼저 맞춰 두는 데 쓴다.
   */
  onDone?: (savedName?: string) => void
}

/**
 * 이 방에서 쓸 표시 이름을 정하고 참여를 시작한다.
 *
 * 신원은 로그인 세션이 정하므로 이름은 순수하게 표시용이다. 이름이 겹쳐도
 * 상관없고, 방마다 다르게 쓸 수 있다 (예: "지수(기타)").
 */
export function JoinForm({ plannerId, defaultName, isEditing = false, onDone }: Props) {
  const router = useRouter()
  const [name, setName] = useState(defaultName)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    startTransition(async () => {
      const result = await joinPlanner({ plannerId, name })
      if (result.status === 'error') {
        setError(result.error)
        return
      }
      if (result.status === 'needs-claim') {
        // 되묻기 화면은 Task 4 에서 붙인다. 그때까지는 이름을 바꾸도록 안내한다.
        setError('이미 있는 이름이에요. 다른 이름을 써 주세요.')
        return
      }
      // 다시 찾아올 수 있게 이 브라우저의 최근 방 목록에 남긴다.
      rememberRoom(plannerId)
      // 서버가 쿠키로 신원을 알기 때문에 새로 그리면 바뀐 이름이 반영된다.
      router.refresh()
      onDone?.(result.name)
    })
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 shadow-sm"
    >
      <h2 className="text-lg font-semibold tracking-tight">
        {isEditing ? '표시 이름 바꾸기' : '이 방에서 쓸 이름'}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        결과 화면에서 누가 언제 가능한지 보여줄 때 이 이름을 씁니다. 악기나 별명을 붙여도 좋아요.
      </p>

      <div className="mt-4 space-y-2">
        <Label htmlFor="display-name">이름</Label>
        <Input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 지수(기타)"
          maxLength={20}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'display-name-error' : undefined}
        />
        {error && (
          <p id="display-name-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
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
