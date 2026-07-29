'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { ChevronRight, Lock, X } from 'lucide-react'
import { getRoomSummaries, type RoomSummary } from '@/lib/actions/rooms'
import { forgetRoom, listRememberedRoomIds } from '@/lib/storage'

/**
 * 이 브라우저가 들렀던 방 목록.
 *
 * 계정이 없으므로 서버는 "내 방"을 알 수 없다. 방을 만들거나 참여할 때 id 를
 * 브라우저에 남겨 두고, 여기서 그 id 들의 현재 상태를 서버에 물어본다.
 * 이미 삭제된 방은 서버가 걸러내므로 목록에서 자동으로 사라진다.
 */

const noopSubscribe = () => () => {}
const EMPTY: string[] = []
const getServerSnapshot = () => EMPTY

export function RecentRooms() {
  const ids = useSyncExternalStore(noopSubscribe, listRememberedRoomIds, getServerSnapshot)
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (ids.length === 0) return
    let cancelled = false
    void (async () => {
      const result = await getRoomSummaries(ids)
      if (!cancelled) setRooms(result)
    })()
    return () => {
      cancelled = true
    }
  }, [ids])

  if (ids.length === 0 || rooms === null) return null

  const visible = rooms.filter((room) => !hidden.has(room.id))
  if (visible.length === 0) return null

  function forget(id: string) {
    forgetRoom(id)
    setHidden((current) => new Set(current).add(id))
  }

  return (
    <section className="mt-9">
      <h2 className="text-sm font-medium text-muted-foreground">최근 방</h2>

      <ul className="mt-2.5 space-y-2">
        {visible.map((room) => (
          <li key={room.id} className="flex items-center gap-1">
            <Link
              href={`/planner/${room.id}`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm transition-colors hover:bg-accent"
            >
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {room.title}
                  {room.closed && (
                    <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="마감" />
                  )}
                </p>
                <p className="tabular mt-0.5 truncate text-sm text-muted-foreground">
                  {room.startDate} → {room.endDate}
                  <span className="mx-1.5 text-border">·</span>
                  {room.participantCount}명
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>

            <button
              type="button"
              onClick={() => forget(room.id)}
              aria-label={`${room.title} 목록에서 지우기`}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-xs text-muted-foreground">
        이 브라우저에만 저장된 목록이에요. 다른 기기에서는 공유 링크로 들어가야 합니다.
      </p>
    </section>
  )
}
