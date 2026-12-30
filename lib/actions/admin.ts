'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db'
import { requirePlannerAdmin } from '@/lib/participant'
import { plannerInfoSchema } from '@/lib/validation/admin'

export type AdminResult = { ok: true } | { ok: false; error: string }

/**
 * 제목과 설명만 수정한다.
 *
 * 날짜·시간 범위 수정은 아직 넣지 않았다. 스키마상 안전하지만
 * (slotStart 를 절대 시각으로 저장하므로 범위를 줄여도 응답이 보존된다)
 * 시간 단위를 바꾸는 경우만은 격자가 어긋나므로 별도 설계가 필요하다.
 */
export async function updatePlannerInfo(input: unknown): Promise<AdminResult> {
  const parsed = plannerInfoSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '입력을 확인해 주세요' }
  }
  const { plannerId, title, description, confirmedSongs } = parsed.data

  const guard = await requirePlannerAdmin(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error }

  try {
    await prisma.planner.update({
      where: { id: plannerId },
      data: {
        title,
        description: description === '' ? null : description,
        confirmedSongs: confirmedSongs === '' ? null : confirmedSongs,
      },
    })
    revalidatePath(`/planner/${plannerId}`)
    revalidatePath(`/planner/${plannerId}/songs`)
    return { ok: true }
  } catch (error) {
    console.error('updatePlannerInfo failed', error)
    return { ok: false, error: '수정하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 마감하면 참여자가 선택을 바꿀 수 없다. 다시 열 수도 있다. */
export async function setPlannerClosed(input: {
  plannerId: string
  closed: boolean
}): Promise<AdminResult> {
  const guard = await requirePlannerAdmin(input.plannerId)
  if (!guard.ok) return { ok: false, error: guard.error }

  try {
    await prisma.planner.update({
      where: { id: input.plannerId },
      data: { closedAt: input.closed ? new Date() : null },
    })
    revalidatePath(`/planner/${input.plannerId}`)
    return { ok: true }
  } catch (error) {
    console.error('setPlannerClosed failed', error)
    return { ok: false, error: '변경하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 참여자를 지운다. 지워진 사람은 다시 참여할 수 있다. */
export async function removeParticipant(input: {
  plannerId: string
  participantId: string
}): Promise<AdminResult> {
  const guard = await requirePlannerAdmin(input.plannerId)
  if (!guard.ok) return { ok: false, error: guard.error }

  const participant = await prisma.participant.findUnique({
    where: { id: input.participantId },
    select: { plannerId: true },
  })
  if (!participant || participant.plannerId !== input.plannerId) {
    return { ok: false, error: '참여자를 찾을 수 없어요' }
  }

  try {
    await prisma.participant.delete({ where: { id: input.participantId } })
    revalidatePath(`/planner/${input.plannerId}`)
    return { ok: true }
  } catch (error) {
    console.error('removeParticipant failed', error)
    return { ok: false, error: '삭제하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 방을 지운다. 참여자·응답·곡이 함께 정리된다(cascade). */
export async function deletePlanner(input: { plannerId: string }): Promise<AdminResult> {
  const guard = await requirePlannerAdmin(input.plannerId)
  if (!guard.ok) return { ok: false, error: guard.error }

  try {
    await prisma.planner.delete({ where: { id: input.plannerId } })
  } catch (error) {
    console.error('deletePlanner failed', error)
    return { ok: false, error: '삭제하지 못했어요. 다시 시도해 주세요.' }
  }

  // redirect 는 제어 흐름 예외를 던지므로 try 밖에서 호출한다.
  redirect('/')
}
