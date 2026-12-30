'use client'

import { useMemo } from 'react'
import { MousePointerClick } from 'lucide-react'
import type { GridSpecDTO } from '@/lib/slots'

type Props = {
  slotKey: string | null
  spec: GridSpecDTO
  participants: { name: string }[]
  bySlot: Record<string, number[]>
}

/**
 * 고른 칸에 누가 가능한지 보여주는 패널.
 *
 * 바텀시트 대신 격자 바로 아래 붙는 고정 영역으로 만들었다. 모달은 격자를 가려서
 * 다른 칸과 비교할 수 없게 되는데, 방 조율에서는 비교가 핵심이다.
 * 데스크톱은 마우스를 올리기만 해도, 모바일은 탭하면 이 영역이 바뀐다.
 */
export function SlotDetail({ slotKey, spec, participants, bySlot }: Props) {
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat('ko-KR', {
        timeZone: spec.timezone,
        month: 'long',
        day: 'numeric',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    [spec.timezone]
  )

  const endFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat('ko-KR', {
        timeZone: spec.timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    [spec.timezone]
  )

  if (!slotKey) {
    return (
      <div className="flex min-h-24 items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
        <MousePointerClick className="size-4 shrink-0" />
        칸을 누르면 누가 가능한지 보여줄게요
      </div>
    )
  }

  const availableIndexes = new Set(bySlot[slotKey] ?? [])
  // 명단에서의 자리를 들고 다닌다. bySlot 이 가리키는 값과 같은 기준이라, 동명이인이
  // 있어도 목록 key 가 섞이지 않는다.
  const indexed = participants.map((p, index) => ({ ...p, index }))
  const available = indexed.filter(({ index }) => availableIndexes.has(index))
  const unavailable = indexed.filter(({ index }) => !availableIndexes.has(index))

  const start = new Date(slotKey)
  const end = new Date(start.getTime() + spec.slotMinutes * 60_000)

  return (
    <div className="min-h-24 rounded-2xl border bg-card p-4 shadow-sm">
      <p className="tabular text-sm font-medium">
        {formatter.format(start)}–{endFormatter.format(end)}
      </p>

      <p className="mt-1 text-sm text-muted-foreground">
        {available.length}명 가능
        {participants.length > 0 && available.length === participants.length && (
          <span className="ml-1.5 font-medium text-primary">전원</span>
        )}
      </p>

      {available.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {available.map((p) => (
            <li
              key={p.index}
              className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"
            >
              {p.name}
            </li>
          ))}
        </ul>
      )}

      {unavailable.length > 0 && (
        <>
          <p className="mt-3 text-xs text-muted-foreground">안 되는 사람</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {unavailable.map((p) => (
              <li
                key={p.index}
                className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground line-through"
              >
                {p.name}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
