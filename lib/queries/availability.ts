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
  /**
   * 이름만 싣는다. **participantId 를 내보내지 않는다** — 이 데이터는 참여하지 않은
   * 사람도 볼 수 있고 공개 API(`/api/planners/[id]/summary`)로도 나가는데, 신원 쿠키의
   * 값이 participantId 그 자체라서 id 를 내보내면 링크를 가진 누구나 남으로 둔갑할 수
   * 있다. 화면이 참여자를 가리키는 근거는 이미 아래 인덱스다.
   */
  participants: { name: string }[]
  /** slotKey → participants 배열의 인덱스 목록 */
  bySlot: Record<string, number[]>
}

export async function getResultData(
  plannerId: string,
  grid: GridSpecDTO
): Promise<ResultData> {
  const bounds = getGridBounds(toGridSpec(grid))

  // id 는 응답 행을 인덱스로 접기 위해서만 쓰고, 밖으로는 내보내지 않는다.
  const [roster, rows] = await Promise.all([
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

  const indexById = new Map(roster.map((p, index) => [p.id, index]))
  const bySlot: Record<string, number[]> = {}

  for (const row of rows) {
    const index = indexById.get(row.participantId)
    if (index === undefined) continue
    const key = row.slotStart.toISOString()
    ;(bySlot[key] ??= []).push(index)
  }

  return { participants: roster.map(({ name }) => ({ name })), bySlot }
}
