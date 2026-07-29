'use server'

import { prisma } from '@/lib/db'
import { formatDateOnly } from '@/lib/slots'

export type RoomSummary = {
  id: string
  title: string
  startDate: string
  endDate: string
  closed: boolean
  participantCount: number
}

/**
 * 브라우저가 기억하는 id 들의 현재 상태를 읽는다. 삭제된 방은 빠진다.
 *
 * id 를 아는 것 자체가 곧 공유 링크를 아는 것이므로 이 조회로 새로 노출되는
 * 정보는 없다.
 */
export async function getRoomSummaries(ids: unknown): Promise<RoomSummary[]> {
  if (!Array.isArray(ids)) return []
  const safe = ids
    .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 32)
    .slice(0, 20)
  if (safe.length === 0) return []

  const rooms = await prisma.planner.findMany({
    where: { id: { in: safe } },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      closedAt: true,
      _count: { select: { participants: true } },
    },
  })

  const byId = new Map(rooms.map((room) => [room.id, room]))

  // 클라이언트가 보낸 순서(최신순)를 유지한다.
  return safe.flatMap((id) => {
    const room = byId.get(id)
    if (!room) return []
    return [
      {
        id: room.id,
        title: room.title,
        startDate: formatDateOnly(room.startDate),
        endDate: formatDateOnly(room.endDate),
        closed: room.closedAt !== null,
        participantCount: room._count.participants,
      },
    ]
  })
}
