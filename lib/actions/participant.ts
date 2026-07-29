'use server'

import { z } from 'zod'
import { prisma } from '@/lib/db'
import { normalizeName, requireOpenPlanner, requireParticipant, toNameKey } from '@/lib/participant'

export type JoinResult =
  | { ok: true; participantId: string; name: string; slots: string[] }
  | { ok: false; error: string; field?: 'name' }

const joinSchema = z.object({
  plannerId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요')
    .max(20, '이름은 20자까지 쓸 수 있어요'),
})

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  )
}

/** 이름만 받아 참여자를 만든다. 반환된 participantId 가 이후의 신원 토큰이다. */
export async function joinPlanner(input: unknown): Promise<JoinResult> {
  const parsed = joinSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '이름을 확인해 주세요', field: 'name' }
  }

  const { plannerId } = parsed.data
  const name = normalizeName(parsed.data.name)

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  try {
    const participant = await prisma.participant.create({
      data: { plannerId, name, nameKey: toNameKey(name) },
      select: { id: true, name: true },
    })
    return { ok: true, participantId: participant.id, name: participant.name, slots: [] }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        field: 'name',
        error: `"${name}" 은 이미 참여한 이름이에요. 뒤에 악기나 별명을 붙여 보세요.`,
      }
    }
    console.error('joinPlanner failed', error)
    return { ok: false, error: '참여하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }
}

/**
 * 저장된 토큰으로 이어서 참여한다.
 *
 * 토큰이 localStorage 에 있어 서버가 SSR 시점에 알 수 없으므로, 마운트 후에
 * 이 액션으로 내 이름과 기존 선택을 한 번 받아온다.
 */
export async function resumeParticipation(
  plannerId: string,
  participantId: string
): Promise<JoinResult> {
  const guard = await requireParticipant(plannerId, participantId)
  if (!guard.ok) return { ok: false, error: guard.error }

  const rows = await prisma.availability.findMany({
    where: { plannerId, participantId },
    select: { slotStart: true },
  })

  return {
    ok: true,
    participantId: guard.value.id,
    name: guard.value.name,
    slots: rows.map((r) => r.slotStart.toISOString()),
  }
}
