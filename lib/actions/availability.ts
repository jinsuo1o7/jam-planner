'use server'

import { prisma } from '@/lib/db'
import { requireOpenPlanner, requireParticipation } from '@/lib/participant'
import { MAX_TOTAL_SLOTS, buildGridIndex, toGridSpec, toGridSpecDTO } from '@/lib/slots'

export type SaveAvailabilityResult =
  | { ok: true; count: number }
  | { ok: false; error: string; needsAuth?: boolean }

/**
 * 로그인한 사용자의 선택을 저장한다. 클라이언트가 보낸 목록이 곧 최종 상태이며,
 * 서버는 그 상태에 맞춰 없는 행을 추가하고 빠진 행을 지운다.
 *
 * 어떤 참여자의 것인지는 클라이언트가 정하지 않는다 — 세션에서 유도한다.
 * 그래서 남의 응답을 덮어쓰는 요청 자체를 만들 수 없다.
 */
export async function saveAvailability(input: {
  plannerId: string
  slots: string[]
}): Promise<SaveAvailabilityResult> {
  const { plannerId, slots } = input

  if (!Array.isArray(slots)) return { ok: false, error: '잘못된 요청이에요' }
  if (slots.length > MAX_TOTAL_SLOTS) {
    return { ok: false, error: '선택한 시간이 너무 많아요' }
  }

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }
  const participantId = guard.value.participation.participantId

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
  const existingKeys = new Set(existing.map((row) => row.slotStart.toISOString()))

  const toInsert = [...nextKeys].filter((key) => !existingKeys.has(key))
  const toDelete = [...existingKeys].filter((key) => !nextKeys.has(key))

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
