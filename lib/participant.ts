import 'server-only'

import { prisma } from '@/lib/db'
import { getActionUser, type SessionUser } from '@/lib/auth'

/**
 * 권한 확인을 한곳에 모은다.
 *
 * Server Action 은 UI 를 거치지 않고 직접 POST 로도 호출되므로, 모든 쓰기 경로가
 * 반드시 이 가드를 통과해야 한다.
 *
 * 신원은 세션(User)이 담당하고, `Participant` 는 "이 일정에서의 나"를 뜻한다.
 */

/** 화면에 보여줄 이름. 앞뒤 공백과 연속 공백만 정리한다. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export type Guarded<T> = { ok: true; value: T } | { ok: false; error: string }

export type MyParticipation = { participantId: string; name: string }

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

/**
 * 로그인한 사용자의 이 일정 참여를 가져온다. 아직 참여하지 않았으면 실패한다.
 * (참여 시작은 `ensureParticipation` 이 담당한다.)
 */
export async function requireParticipation(
  plannerId: string
): Promise<Guarded<{ user: SessionUser; participation: MyParticipation }>> {
  const session = await getActionUser()
  if (!session.ok) return { ok: false, error: session.error }

  const participant = await prisma.participant.findUnique({
    where: { plannerId_userId: { plannerId, userId: session.user.id } },
    select: { id: true, name: true },
  })
  if (!participant) {
    return { ok: false, error: '먼저 이 일정에 참여해 주세요' }
  }

  return {
    ok: true,
    value: {
      user: session.user,
      participation: { participantId: participant.id, name: participant.name },
    },
  }
}

/**
 * 참여를 만들거나(없으면) 표시 이름을 바꾼다(있으면).
 *
 * 같은 사용자가 같은 일정에 두 번 참여할 수 없도록 (plannerId, userId) 복합 유니크
 * 위에서 upsert 한다 — 동시에 두 번 눌러도 행이 하나만 생긴다.
 */
export async function ensureParticipation(
  plannerId: string,
  displayName: string
): Promise<Guarded<MyParticipation>> {
  const session = await getActionUser()
  if (!session.ok) return { ok: false, error: session.error }

  const name = normalizeName(displayName) || normalizeName(session.user.name ?? '') || '이름 없음'

  try {
    const participant = await prisma.participant.upsert({
      where: { plannerId_userId: { plannerId, userId: session.user.id } },
      create: { plannerId, userId: session.user.id, name },
      update: { name },
      select: { id: true, name: true },
    })
    return { ok: true, value: { participantId: participant.id, name: participant.name } }
  } catch (error) {
    console.error('ensureParticipation failed', error)
    return { ok: false, error: '참여하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }
}

/**
 * 일정 관리 권한.
 *
 * 1차 근거는 소유자(ownerId)다. `adminKey` 는 로그인 도입 이전에 만들어진
 * 일정을 위한 폴백으로만 남겨 둔다.
 */
export async function requirePlannerAdmin(
  plannerId: string,
  legacyAdminKey?: string
): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, ownerId: true, adminKey: true },
  })
  if (!planner) return { ok: false, error: '일정을 찾을 수 없어요' }

  if (planner.ownerId) {
    const session = await getActionUser()
    if (!session.ok) return { ok: false, error: session.error }
    if (planner.ownerId !== session.user.id) {
      return { ok: false, error: '이 일정을 관리할 권한이 없어요' }
    }
    return { ok: true, value: { id: planner.id } }
  }

  // 소유자가 없는 예전 일정: 발급된 키를 아는 사람만 관리한다.
  if (legacyAdminKey && legacyAdminKey === planner.adminKey) {
    return { ok: true, value: { id: planner.id } }
  }
  return { ok: false, error: '이 일정을 관리할 권한이 없어요' }
}

/** 화면에서 관리 UI 를 보여줄지 판단할 때 쓴다 (검증은 액션에서 다시 한다). */
export async function canManagePlanner(plannerId: string): Promise<boolean> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { ownerId: true },
  })
  if (!planner?.ownerId) return false
  const session = await getActionUser()
  return session.ok && session.user.id === planner.ownerId
}
