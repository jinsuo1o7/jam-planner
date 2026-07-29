'use server'

import { prisma } from '@/lib/db'
import { requireOpenPlanner, requireParticipant } from '@/lib/participant'
import { MAX_TOTAL_SLOTS, buildGridIndex, toGridSpecDTO, toGridSpec } from '@/lib/slots'

export type SaveAvailabilityResult =
  | { ok: true; count: number }
  | { ok: false; error: string; expired?: boolean }

/**
 * 참여자의 선택을 저장한다. 클라이언트가 보낸 목록이 곧 최종 상태이며,
 * 서버는 그 상태에 맞춰 없는 행을 추가하고 빠진 행을 지운다.
 *
 * 선택 해제를 false 로 저장하지 않고 행 삭제로 표현하기 때문에
 * "가능하다고 한 것"만 테이블에 남는다.
 */
export async function saveAvailability(input: {
  plannerId: string
  participantId: string
  slots: string[]
}): Promise<SaveAvailabilityResult> {
  const { plannerId, participantId, slots } = input

  if (!Array.isArray(slots)) return { ok: false, error: '잘못된 요청이에요' }
  if (slots.length > MAX_TOTAL_SLOTS) {
    return { ok: false, error: '선택한 시간이 너무 많아요' }
  }

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipant(plannerId, participantId)
  if (!guard.ok) return { ok: false, error: guard.error, expired: true }

  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: {
      startDate: true,
      endDate: true,
      startMinute: true,
      endMinute: true,
      slotMinutes: true,
      timezone: true,
    },
  })
  if (!planner) return { ok: false, error: '일정을 찾을 수 없어요' }

  // 그리드 밖의 시각은 조용히 버린다. 클라이언트를 신뢰하지 않는다.
  const validKeys = buildGridIndex(toGridSpec(toGridSpecDTO(planner)))
  const nextKeys = new Set(slots.filter((key) => validKeys.has(key)))

  const existing = await prisma.availability.findMany({
    where: { plannerId, participantId },
    select: { slotStart: true },
  })
  const existingKeys = new Set(existing.map((r) => r.slotStart.toISOString()))

  const toInsert = [...nextKeys].filter((k) => !existingKeys.has(k))
  const toDelete = [...existingKeys].filter((k) => !nextKeys.has(k))

  const operations = []
  if (toDelete.length > 0) {
    operations.push(
      prisma.availability.deleteMany({
        where: { plannerId, participantId, slotStart: { in: toDelete.map((k) => new Date(k)) } },
      })
    )
  }
  if (toInsert.length > 0) {
    operations.push(
      prisma.availability.createMany({
        data: toInsert.map((k) => ({ plannerId, participantId, slotStart: new Date(k) })),
        skipDuplicates: true,
      })
    )
  }

  if (operations.length > 0) {
    try {
      await prisma.$transaction(operations)
    } catch (error) {
      console.error('saveAvailability failed', error)
      return { ok: false, error: '저장하지 못했어요. 연결을 확인해 주세요.' }
    }
  }

  return { ok: true, count: nextKeys.size }
}
