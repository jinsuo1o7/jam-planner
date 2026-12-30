'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
    LoaderCircle,
  Lock,
  LockOpen,
  Trash2,
  TriangleAlert,
  UserRoundX,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  deletePlanner,
  removeParticipant,
  setPlannerClosed,
  updatePlannerInfo,
  type AdminResult,
} from '@/lib/actions/admin'
import { ShareLinkField } from '@/components/share/ShareLinkField'

type Props = {
  plannerId: string
  title: string
  description: string | null
  confirmedSongs: string | null
  closed: boolean
  participants: { id: string; name: string }[]
  /** 서버가 판정한 관리 권한 */
  canManage: boolean
  /** 공유 링크 (서버에서 요청 Host 로 만든 절대 주소) */
  shareUrl: string
}

/**
 * 관리자 화면.
 *
 * 권한은 서버가 세션으로 판정하고(`canManage`), 이 컴포넌트는 그 결과만 그린다.
 * 모든 액션은 서버에서 다시 검증하므로, 이 화면을 억지로 열어도 아무것도 못 한다.
 */
export function ManagePanel({
  plannerId,
  title,
  description,
  confirmedSongs,
  closed,
  participants,
  canManage,
  shareUrl,
}: Props) {
  const router = useRouter()

  const [draftTitle, setDraftTitle] = useState(title)
  const [draftDescription, setDraftDescription] = useState(description ?? '')
  const [draftConfirmedSongs, setDraftConfirmedSongs] = useState(confirmedSongs ?? '')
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

  if (!canManage) {
    return (
      <div className="rounded-2xl border bg-card p-5 text-center shadow-sm">
        <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Lock className="size-5" />
        </div>
        <h2 className="mt-4 font-semibold">관리 권한이 없어요</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          방을 만든 브라우저에서만 수정하거나 마감할 수 있어요.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* 링크를 다시 찾는 것은 자주 있는 일이라, 관리 화면 맨 위에 바로 둔다 */}
      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">공유 링크</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          이 주소를 보내면 누구나 참여할 수 있어요.
        </p>
        <ShareLinkField url={shareUrl} />
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-sm">
        <h2 className="font-semibold">방 정보</h2>
        <div className="mt-3 space-y-3">
          <div className="space-y-2">
            <Label htmlFor="manage-title">제목</Label>
            <Input
              id="manage-title"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              maxLength={60}
              className="h-11"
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
          <div className="space-y-2">
            <Label htmlFor="manage-confirmed-songs">확정 선곡</Label>
            <Textarea
              id="manage-confirmed-songs"
              value={draftConfirmedSongs}
              onChange={(e) => setDraftConfirmedSongs(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="이미 정해진 곡이 있다면 적어 주세요."
              className="resize-none"
            />
          </div>
        </div>
        <Button
          className="mt-3 h-11 w-full"
          disabled={
            isPending ||
            (draftTitle === title &&
              draftDescription === (description ?? '') &&
              draftConfirmedSongs === (confirmedSongs ?? ''))
          }
          onClick={() =>
            run(
              () =>
                updatePlannerInfo({
                  plannerId,
                  title: draftTitle,
                  description: draftDescription,
                  confirmedSongs: draftConfirmedSongs,
                }),
              '수정했어요'
            )
          }
        >
          {isPending && <LoaderCircle className="animate-spin" />}
          저장
        </Button>
        <p className="mt-2.5 text-xs text-muted-foreground">
          날짜와 시간 범위는 아직 바꿀 수 없어요. 바꾸려면 새 방을 만들어 주세요.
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
              () => setPlannerClosed({ plannerId, closed: !closed }),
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
          지운 사람은 다시 참여할 수 있어요.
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
                      () => removeParticipant({ plannerId, participantId: participant.id }),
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
          방 삭제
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
              onClick={() => run(() => deletePlanner({ plannerId }))}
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
            방 삭제
          </Button>
        )}
      </section>
    </div>
  )
}
