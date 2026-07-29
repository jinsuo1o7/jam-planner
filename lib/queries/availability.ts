import 'server-only'

import { prisma } from '@/lib/db'
import { getGridBounds, toGridSpec, type GridSpecDTO } from '@/lib/slots'

/**
 * 결과 화면 데이터.
 *
 * 응답 행을 그대로 보내지 않고 `참여자 배열 + 슬롯별 참여자 인덱스` 로 압축한다.
 * 이름을 슬롯마다 반복하면 payload 가 몇 배로 커지기 때문이다. 인덱스만 보내면
 * "누가 가능한지"를 추가 요청 없이 바로 보여줄 수 있다.
 */
export type ResultData = {
  participants: { id: string; name: string }[]
  /** slotKey → participants 배열의 인덱스 목록 */
  bySlot: Record<string, number[]>
}

export async function getResultData(
  plannerId: string,
  grid: GridSpecDTO
): Promise<ResultData> {
  const bounds = getGridBounds(toGridSpec(grid))

  const [participants, rows] = await Promise.all([
    prisma.participant.findMany({
      where: { plannerId },
      select: { id: true, name: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.availability.findMany({
      // 기간을 줄인 뒤 남은 범위 밖 응답은 제외한다.
      where: { plannerId, slotStart: { gte: bounds.from, lt: bounds.to } },
      select: { participantId: true, slotStart: true },
    }),
  ])

  const indexById = new Map(participants.map((p, index) => [p.id, index]))
  const bySlot: Record<string, number[]> = {}

  for (const row of rows) {
    const index = indexById.get(row.participantId)
    if (index === undefined) continue
    const key = row.slotStart.toISOString()
    ;(bySlot[key] ??= []).push(index)
  }

  return { participants, bySlot }
}
