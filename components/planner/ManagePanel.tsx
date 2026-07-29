'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Lock, LockOpen, Trash2, TriangleAlert, UserRoundX } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useLocalValue } from '@/hooks/useLocalValue'
import {
  deletePlanner,
  removeParticipant,
  setPlannerClosed,
  updatePlannerInfo,
  type AdminResult,
} from '@/lib/actions/admin'
import { storageKeys } from '@/lib/storage'

type Props = {
  plannerId: string
  title: string
  description: string | null
  closed: boolean
  participants: { id: string; name: string }[]
}

/**
 * 관리자 화면.
 *
 * 권한은 생성 시 발급된 adminKey 로만 판정한다. 키는 이 기기의 localStorage 에
 * 있으므로 서버는 SSR 시점에 관리자인지 알 수 없다 — 그래서 화면 자체는 누구나
 * 열 수 있게 두고, 키가 없으면 안내만 보여준다. 실제 검증은 모든 액션에서
 * 서버가 다시 한다.
 */
export function ManagePanel({ plannerId, title, description, closed, participants }: Props) {
  const adminKey = useLocalValue(storageKeys.admin(plannerId))
  const router = useRouter()

  const [draftTitle, setDraftTitle] = useState(title)
  const [draftDescription, setDraftDescription] = useState(description ?? '')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [isPending, startTransition] = useTransition()

  function run(action: () => Promise<AdminResult>, successMessage?: string) {
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      if (successMessage) toast.success(successMessage)
      router.refresh()
    })
  }

  if (!adminKey) {
    return (
      <div className="rounded-2xl border bg-card p-5 text-center shadow-sm">
        <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Lock className="size-5" />
        </div>
        <h2 className="mt-4 font-semibold">이 기기에는 관리자 권한이 없어요</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          일정을 만든 기기에서만 수정하거나 마감할 수 있어요. 만든 사람에게 부탁해 주세요.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">일정 정보</h2>
        <div className="mt-3 space-y-3">
          <div className="space-y-2">
            <Label htmlFor="manage-title">제목</Label>
            <Input
              id="manage-title"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              maxLength={60}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="manage-description">설명</Label>
            <Textarea
              id="manage-description"
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              rows={3}
              maxLength={500}
              className="resize-none"
            />
          </div>
        </div>
        <Button
          className="mt-3 h-11 w-full"
          disabled={
            isPending ||
            (draftTitle === title && draftDescription === (description ?? ''))
          }
          onClick={() =>
            run(
              () =>
                updatePlannerInfo({
                  plannerId,
                  adminKey,
                  title: draftTitle,
                  description: draftDescription,
                }),
              '수정했어요'
            )
          }
        >
          {isPending && <LoaderCircle className="animate-spin" />}
          저장
        </Button>
        <p className="mt-2.5 text-xs text-muted-foreground">
          날짜와 시간 범위는 아직 바꿀 수 없어요. 바꾸려면 새 일정을 만들어 주세요.
        </p>
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">{closed ? '마감됨' : '응답 받는 중'}</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {closed
            ? '참여자가 선택을 바꿀 수 없어요. 다시 열 수 있습니다.'
            : '마감하면 아무도 선택을 바꿀 수 없어요. 결과는 계속 볼 수 있습니다.'}
        </p>
        <Button
          variant="outline"
          className="mt-3 h-11 w-full"
          disabled={isPending}
          onClick={() =>
            run(
              () => setPlannerClosed({ plannerId, adminKey, closed: !closed }),
              closed ? '다시 열었어요' : '마감했어요'
            )
          }
        >
          {closed ? <LockOpen /> : <Lock />}
          {closed ? '다시 열기' : '마감하기'}
        </Button>
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">참여자 {participants.length}명</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          기기를 바꿔서 자기 응답을 수정할 수 없게 된 사람은, 여기서 지우면 같은 이름으로 다시
          참여할 수 있어요.
        </p>
        {participants.length > 0 && (
          <ul className="mt-3 divide-y">
            {participants.map((participant) => (
              <li key={participant.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-sm">{participant.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 text-muted-foreground"
                  disabled={isPending}
                  aria-label={`${participant.name} 참여 취소`}
                  onClick={() =>
                    run(
                      () =>
                        removeParticipant({
                          plannerId,
                          adminKey,
                          participantId: participant.id,
                        }),
                      `${participant.name} 님을 지웠어요`
                    )
                  }
                >
                  <UserRoundX />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-destructive/30 bg-card p-4 shadow-sm">
        <h2 className="flex items-center gap-1.5 font-semibold text-destructive">
          <TriangleAlert className="size-4" />
          일정 삭제
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          참여자 {participants.length}명의 응답과 제안된 곡이 모두 사라져요. 되돌릴 수 없습니다.
        </p>

        {confirmingDelete ? (
          <div className="mt-3 flex gap-2">
            <Button
              variant="outline"
              className="h-11 flex-1"
              disabled={isPending}
              onClick={() => setConfirmingDelete(false)}
            >
              그만두기
            </Button>
            <Button
              variant="destructive"
              className="h-11 flex-1"
              disabled={isPending}
              onClick={() => run(() => deletePlanner({ plannerId, adminKey }))}
            >
              {isPending && <LoaderCircle className="animate-spin" />}
              정말 삭제
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            className="mt-3 h-11 w-full border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 />
            일정 삭제
          </Button>
        )}
      </section>
    </div>
  )
}
