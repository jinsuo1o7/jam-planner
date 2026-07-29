import 'server-only'

import { prisma } from '@/lib/db'

/**
 * 신원/권한 확인을 한곳에 모은다.
 *
 * Server Action 은 UI 를 거치지 않고 직접 POST 로도 호출되므로, 모든 쓰기 경로가
 * 반드시 이 가드를 통과해야 한다.
 */

/** 화면에 보여줄 이름. 앞뒤 공백과 연속 공백만 정리한다. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

/** 중복 판정용 키. "지수 " 와 "지수" 가 다른 사람으로 갈리는 것을 막는다. */
export function toNameKey(name: string): string {
  return normalizeName(name).toLowerCase()
}

export type Guarded<T> = { ok: true; value: T } | { ok: false; error: string }

/**
 * participantId 가 이 일정의 참여자인지 확인한다.
 * 다른 일정의 토큰을 가져와도 통하지 않아야 한다.
 */
export async function requireParticipant(
  plannerId: string,
  participantId: string
): Promise<Guarded<{ id: string; name: string }>> {
  if (!participantId) return { ok: false, error: '참여자 정보를 찾을 수 없어요' }

  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { id: true, name: true, plannerId: true },
  })

  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '참여 정보가 만료되었어요. 이름을 다시 입력해 주세요.' }
  }
  return { ok: true, value: { id: participant.id, name: participant.name } }
}

/** 마감된 일정에는 쓸 수 없다. */
export async function requireOpenPlanner(plannerId: string): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, closedAt: true },
  })
  if (!planner) return { ok: false, error: '일정을 찾을 수 없어요' }
  if (planner.closedAt) return { ok: false, error: '마감된 일정이에요' }
  return { ok: true, value: { id: planner.id } }
}

/** 관리자 키 검증. 로그인 대신 쓰는 유일한 권한 근거다. */
export async function requireAdmin(
  plannerId: string,
  adminKey: string
): Promise<Guarded<{ id: string }>> {
  if (!adminKey) return { ok: false, error: '관리자 권한이 없어요' }

  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, adminKey: true },
  })
  if (!planner || planner.adminKey !== adminKey) {
    return { ok: false, error: '관리자 권한이 없어요' }
  }
  return { ok: true, value: { id: planner.id } }
}
