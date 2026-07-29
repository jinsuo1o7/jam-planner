'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ChartNoAxesColumn,
  Check,
  CircleAlert,
  Info,
  LoaderCircle,
  Lock,
  LogIn,
  Move,
  Paintbrush,
  Pencil,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { SelectableGrid } from '@/components/schedule/SelectableGrid'
import { JoinForm } from '@/components/planner/JoinForm'
import { useAutosave } from '@/hooks/useAutosave'
import { saveAvailability } from '@/lib/actions/availability'
import type { GridSpecDTO } from '@/lib/slots'

type Props = {
  plannerId: string
  grid: GridSpecDTO
  closed: boolean
  /** 이 일정에서의 나. 아직 참여하지 않았으면 null */
  me: { participantId: string; name: string } | null
  /** 서버에서 복원한 내 선택 (로그인 덕분에 첫 렌더부터 채워진다) */
  initialSlots: string[]
  isLoggedIn: boolean
  profileName: string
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

export function ParticipationPanel({
  plannerId,
  grid,
  closed,
  me,
  initialSlots,
  isLoggedIn,
  profileName,
}: Props) {
  const router = useRouter()
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSlots))
  /* 이 화면의 주 목적은 칠하기이므로 기본값은 칠하기 모드다.
     시간표가 화면보다 클 때만 "이동"이 필요해진다. */
  const [paintMode, setPaintMode] = useState(true)
  const [editingName, setEditingName] = useState(false)
  const [nameOverride, setNameOverride] = useState<string | null>(null)

  const save = useCallback(
    async (value: Set<string>) => {
      const result = await saveAvailability({ plannerId, slots: [...value] })
      if (!result.ok) {
        // 세션이 끊겼으면 화면을 다시 그려 로그인 안내로 돌아가게 한다.
        if (result.needsAuth) router.refresh()
        toast.error(result.error)
        return false
      }
      return true
    },
    [plannerId, router]
  )

  const { state: saveState, retry } = useAutosave({
    value: selected,
    save,
    enabled: me !== null && !closed,
  })

  // 아직 참여하지 않은 상태 — 시간표는 볼 수 있게 두고 쓰기만 막는다.
  if (!me) {
    return (
      <div className="px-5 py-6">
        {closed ? (
          <p className="mx-auto mb-4 flex max-w-sm items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Lock className="size-4 shrink-0" />
            마감된 일정이라 새로 참여할 수 없어요.
          </p>
        ) : isLoggedIn ? (
          <JoinForm plannerId={plannerId} defaultName={profileName} />
        ) : (
          <div className="mx-auto w-full max-w-sm rounded-2xl border bg-card p-5 text-center shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight">로그인하고 참여하기</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              로그인하면 기기를 바꿔도 내가 고른 시간을 그대로 이어서 고칠 수 있어요.
            </p>
            <Button asChild size="lg" className="mt-4 h-12 w-full">
              <Link href={`/signin?callbackUrl=${encodeURIComponent(`/planner/${plannerId}`)}`}>
                <LogIn />
                로그인
              </Link>
            </Button>
          </div>
        )}

        <div className="mt-5 text-center">
          <Button asChild variant="ghost">
            <Link href={`/planner/${plannerId}/result`}>
              <ChartNoAxesColumn />
              결과만 보기
            </Link>
          </Button>
        </div>

        {/* 참여하지 않아도 어떤 날짜·시간을 조율하는지는 볼 수 있어야 한다. */}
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

  if (editingName) {
    return (
      <div className="px-5 py-6">
        <JoinForm
          plannerId={plannerId}
          defaultName={nameOverride ?? me.name}
          isEditing
          onDone={(savedName) => {
            // RSC 갱신이 도착하기 전에 화면을 먼저 맞춘다
            if (savedName) setNameOverride(savedName)
            setEditingName(false)
          }}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col px-4 pb-4">
      <div className="flex h-11 items-center justify-between gap-3">
        {/* 한번 정한 이름도 바꿀 수 있어야 한다 — 악기가 바뀌거나 오타를 냈을 수 있다 */}
        <button
          type="button"
          onClick={() => setEditingName(true)}
          disabled={closed}
          className="flex min-w-0 items-center gap-1 text-sm disabled:opacity-100"
        >
          <span className="truncate">
            <span className="font-medium">{nameOverride ?? me.name}</span>
            <span className="text-muted-foreground"> 님으로 참여 중</span>
          </span>
          {!closed && <Pencil className="size-3.5 shrink-0 text-muted-foreground" />}
        </button>
        <SaveIndicator state={saveState} onRetry={retry} />
      </div>

      {closed ? (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          마감된 일정이에요. 선택을 바꿀 수 없습니다.
        </p>
      ) : (
        <>
          {/* 한 손가락 드래그가 스크롤인지 칠하기인지 추측하지 않는다.
              사용자가 모드를 정하면 동작이 항상 예측 가능해진다. */}
          <div className="mb-2 flex items-center gap-1 rounded-xl bg-muted p-1">
            {(
              [
                { value: true, label: '칠하기', icon: Paintbrush },
                { value: false, label: '이동', icon: Move },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => setPaintMode(value)}
                aria-pressed={paintMode === value}
                className={cn(
                  'flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm transition-colors',
                  paintMode === value
                    ? 'bg-card font-medium text-foreground shadow-sm'
                    : 'text-muted-foreground'
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>

          <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Info className="size-3.5 shrink-0" />
            {paintMode
              ? '드래그하면 여러 칸을 한 번에 칠해요. 시간표를 움직이려면 "이동".'
              : '시간표를 스크롤할 수 있어요. 탭하면 한 칸씩 바뀝니다.'}
          </p>
        </>
      )}

      <SelectableGrid
        spec={grid}
        selected={selected}
        onChange={setSelected}
        disabled={closed}
        paintMode={paintMode}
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
