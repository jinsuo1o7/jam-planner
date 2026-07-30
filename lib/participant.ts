import 'server-only'

import { prisma } from '@/lib/db'
import { readAdminKey, readGuestParticipantId, writeGuestParticipantId } from '@/lib/guest'
import { identityKeyOf } from '@/lib/identity'

/**
 * 권한 확인을 한곳에 모은다 (노로그인 버전).
 *
 * Server Action 은 UI 를 거치지 않고 직접 POST 로도 호출되므로, 모든 쓰기 경로가
 * 반드시 이 가드를 통과해야 한다.
 *
 * 신원은 서버가 심은 httpOnly 쿠키(participantId)가 담당하고, 표시는
 * `Participant.name` 이 담당한다. 계정이 없으므로 "이 기기 = 이 사람"이다.
 */

/** 화면에 보여줄 이름. 앞뒤 공백과 연속 공백만 정리한다. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export type Guarded<T> = { ok: true; value: T } | { ok: false; error: string }
export type MyParticipation = { participantId: string; name: string }

/**
 * (plannerId, nameKey, positionKey) 유일 제약 위반. 방에 같은 이름이 이미 있으면
 * 나거나 이름을 그렇게 바꾸려 할 때 난다. 다시 시도해도 통하지 않으므로
 * 일반 오류와 구분해서 알려야 한다.
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  )
}

/** 마감된 방에는 쓸 수 없다. */
export async function requireOpenPlanner(plannerId: string): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, closedAt: true },
  })
  if (!planner) return { ok: false, error: '방을 찾을 수 없어요' }
  if (planner.closedAt) return { ok: false, error: '마감된 방이에요' }
  return { ok: true, value: { id: planner.id } }
}

/** 이 기기가 이 방의 참여자인지 확인한다. 다른 방의 쿠키로는 통하지 않는다. */
export async function requireParticipation(
  plannerId: string
): Promise<Guarded<{ participation: MyParticipation }>> {
  const participantId = await readGuestParticipantId(plannerId)
  if (!participantId) return { ok: false, error: '먼저 이름을 입력하고 참여해 주세요' }

  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { id: true, name: true, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '참여 정보가 만료되었어요. 이름을 다시 입력해 주세요.' }
  }

  return { ok: true, value: { participation: { participantId: participant.id, name: participant.name } } }
}

/** 화면 렌더용. 참여 중이 아니면 null. */
export async function getMyParticipation(plannerId: string): Promise<MyParticipation | null> {
  const guard = await requireParticipation(plannerId)
  return guard.ok ? guard.value.participation : null
}

/**
 * 참여를 만들거나(없으면) 표시 이름을 바꾼다(있으면).
 * 만들면 이 기기에 신원 쿠키를 심는다.
 */
export async function ensureParticipation(
  plannerId: string,
  displayName: string
): Promise<Guarded<MyParticipation>> {
  const name = normalizeName(displayName) || '이름 없음'
  const existingId = await readGuestParticipantId(plannerId)

  try {
    if (existingId) {
      const existing = await prisma.participant.findUnique({
        where: { id: existingId },
        select: { plannerId: true },
      })
      if (existing?.plannerId === plannerId) {
        const updated = await prisma.participant.update({
          where: { id: existingId },
          // nameKey 를 같이 갱신하지 않으면 이름을 바꾼 뒤에도 키가 옛 이름에 남아
          // 다른 기기에서 자기 참여를 찾지 못한다.
          data: { name, nameKey: identityKeyOf(name) },
          select: { id: true, name: true },
        })
        return { ok: true, value: { participantId: updated.id, name: updated.name } }
      }
    }

    const created = await prisma.participant.create({
      // Task 3 에서 이 함수는 startParticipation 으로 대체된다. 여기서는 새 컬럼을
      // 채워 빌드를 초록으로 유지하는 것만 한다.
      data: { plannerId, name, nameKey: identityKeyOf(name), positionKey: '' },
      select: { id: true, name: true },
    })
    await writeGuestParticipantId(plannerId, created.id)
    return { ok: true, value: { participantId: created.id, name: created.name } }
  } catch (error) {
    console.error('ensureParticipation failed', error)
    if (isUniqueViolation(error)) {
      return { ok: false, error: '이미 있는 이름이에요. 다른 이름을 써 주세요.' }
    }
    return { ok: false, error: '참여하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }
}

/**
 * 방 관리 권한.
 *
 * 계정이 없으므로 방을 만든 브라우저에 심어 둔 adminKey 가 유일한 근거다.
 * 그 기기를 잃으면 관리 권한도 잃는다 — 노로그인의 대가다.
 */
export async function requirePlannerAdmin(plannerId: string): Promise<Guarded<{ id: string }>> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { id: true, adminKey: true },
  })
  if (!planner) return { ok: false, error: '방을 찾을 수 없어요' }

  const key = await readAdminKey(plannerId)
  if (!key || key !== planner.adminKey) {
    return { ok: false, error: '이 방을 관리할 권한이 없어요' }
  }
  return { ok: true, value: { id: planner.id } }
}

/** 화면에서 관리 UI 를 보여줄지 판단할 때 쓴다 (검증은 액션에서 다시 한다). */
export async function canManagePlanner(plannerId: string): Promise<boolean> {
  return (await requirePlannerAdmin(plannerId)).ok
}
