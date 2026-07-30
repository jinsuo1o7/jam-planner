import 'server-only'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { identityKeyOf, normalizeName } from '@/lib/identity'
import { readAdminKey, readGuestParticipantId, writeGuestParticipantId } from '@/lib/guest'

/**
 * 권한 확인과 참여 생성을 한곳에 모은다 (노로그인 버전).
 *
 * Server Action 은 UI 를 거치지 않고 직접 POST 로도 호출되므로, 모든 쓰기 경로가
 * 반드시 이 가드를 통과해야 한다.
 *
 * 신원은 두 층이다. **이 기기가 누구인지**는 서버가 심은 httpOnly 쿠키가 정하고,
 * **다른 기기에서 같은 사람을 찾는 근거**는 (plannerId, nameKey, positionKey) 다.
 * 후자가 있어서 쿠키가 없는 기기도 자기 참여를 이어받을 수 있다.
 */

export type Guarded<T> = { ok: true; value: T } | { ok: false; error: string }
export type MyParticipation = {
  participantId: string
  name: string
  position: string | null
}

/** 이어받기 후보. 무엇을 이어받는지 보여주기 위해 선택한 칸 수를 함께 싣는다. */
export type ClaimCandidate = MyParticipation & { slotCount: number }

const FALLBACK_NAME = '이름 없음'
const identitySelect = { id: true, name: true, position: true } as const

/** 표시 값과 신원 키를 한 번에 만든다. 저장 경로가 여기 하나뿐이어야 키가 어긋나지 않는다. */
function toStored(name: string, position: string | null | undefined) {
  const cleanName = normalizeName(name) || FALLBACK_NAME
  const cleanPosition = normalizeName(position ?? '') || null
  return {
    name: cleanName,
    position: cleanPosition,
    nameKey: identityKeyOf(cleanName),
    positionKey: identityKeyOf(cleanPosition),
  }
}

const toParticipation = (row: {
  id: string
  name: string
  position: string | null
}): MyParticipation => ({
  participantId: row.id,
  name: row.name,
  position: row.position,
})

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'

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
    select: { ...identitySelect, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '참여 정보가 만료되었어요. 이름을 다시 입력해 주세요.' }
  }

  return { ok: true, value: { participation: toParticipation(participant) } }
}

/** 화면 렌더용. 참여 중이 아니면 null. */
export async function getMyParticipation(plannerId: string): Promise<MyParticipation | null> {
  const guard = await requireParticipation(plannerId)
  return guard.ok ? guard.value.participation : null
}

/**
 * 내 참여의 표시 정보를 바꾼다 (쿠키가 있는 기기에서만).
 *
 * 남의 이름·포지션과 겹치면 거부한다. 이어받기를 제안하지 않는 이유: 이미 참여
 * 중인 사람에게 이어받기란 두 참여를 합치는 일이고, 그것은 한쪽 응답을 버린다.
 */
export async function renameParticipation(
  participantId: string,
  name: string,
  position?: string | null
): Promise<Guarded<MyParticipation>> {
  try {
    const updated = await prisma.participant.update({
      where: { id: participantId },
      data: toStored(name, position),
      select: identitySelect,
    })
    return { ok: true, value: toParticipation(updated) }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: '그 이름과 포지션은 이미 다른 분이 쓰고 있어요' }
    }
    console.error('renameParticipation failed', error)
    return { ok: false, error: '이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }
}

export type StartOutcome =
  | { kind: 'created'; value: MyParticipation }
  | { kind: 'taken'; existing: ClaimCandidate }
  | { kind: 'error'; error: string }

/**
 * 새 참여를 만들고 이 기기에 신원 쿠키를 심는다.
 *
 * **생성 전에 조회하지 않는다.** 그냥 create 를 시도하고 P2002 가 나면 그때 기존
 * 참여를 찾는다. 조회 후 생성은 두 기기가 동시에 누를 때 둘 다 통과하지만, 이
 * 방식은 구조적으로 한쪽만 통과한다. 판정의 근거를 조회 결과에서 제약 위반으로
 * 옮기는 것이다.
 */
export async function startParticipation(
  plannerId: string,
  name: string,
  position?: string | null
): Promise<StartOutcome> {
  const stored = toStored(name, position)

  try {
    const created = await prisma.participant.create({
      data: { plannerId, ...stored },
      select: identitySelect,
    })
    await writeGuestParticipantId(plannerId, created.id)
    return { kind: 'created', value: toParticipation(created) }
  } catch (error) {
    if (!isUniqueViolation(error)) {
      console.error('startParticipation failed', error)
      return { kind: 'error', error: '참여하지 못했어요. 잠시 후 다시 시도해 주세요.' }
    }
  }

  const existing = await prisma.participant.findUnique({
    where: {
      plannerId_nameKey_positionKey: {
        plannerId,
        nameKey: stored.nameKey,
        positionKey: stored.positionKey,
      },
    },
    select: { ...identitySelect, _count: { select: { availability: true } } },
  })
  // 제약 위반 직후 사라졌다면(방장이 지웠다) 다시 시도하게 한다.
  if (!existing) return { kind: 'error', error: '참여하지 못했어요. 다시 시도해 주세요.' }

  return {
    kind: 'taken',
    existing: { ...toParticipation(existing), slotCount: existing._count.availability },
  }
}

/**
 * 기존 참여를 이 기기로 가져온다 (쿠키 없이 호출된다).
 *
 * 그 방의 참여자인지만 확인한다. 다른 방의 participantId 로는 통하지 않는다.
 */
export async function adoptParticipation(
  plannerId: string,
  participantId: string
): Promise<Guarded<MyParticipation>> {
  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { ...identitySelect, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) {
    return { ok: false, error: '그 참여가 사라졌어요. 새로 참여해 주세요.' }
  }

  await writeGuestParticipantId(plannerId, participant.id)
  return { ok: true, value: toParticipation(participant) }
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
