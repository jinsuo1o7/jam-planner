'use server'

import { z } from 'zod'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db'
import { requireAdmin } from '@/lib/participant'

export type AdminResult = { ok: true } | { ok: false; error: string }

const infoSchema = z.object({
  plannerId: z.string().min(1),
  adminKey: z.string().min(1),
  title: z.string().trim().min(1, '제목을 입력해 주세요').max(60, '제목은 60자까지 쓸 수 있어요'),
  description: z.string().trim().max(500, '설명은 500자까지 쓸 수 있어요'),
})

/**
 * 제목과 설명만 수정한다.
 *
 * 날짜·시간 범위 수정은 아직 넣지 않았다. 스키마상 안전하지만
 * (slotStart 를 절대 시각으로 저장하므로 범위를 줄여도 응답이 보존된다)
 * 시간 단위를 바꾸는 경우만은 격자가 어긋나므로 별도 설계가 필요하다.
 */
export async function updatePlannerInfo(input: unknown): Promise<AdminResult> {
  const parsed = infoSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '입력을 확인해 주세요' }
  }
  const { plannerId, adminKey, title, description } = parsed.data

  const guard = await requireAdmin(plannerId, adminKey)
  if (!guard.ok) return { ok: false, error: guard.error }

  try {
    await prisma.planner.update({
      where: { id: plannerId },
      data: { title, description: description === '' ? null : description },
    })
    revalidatePath(`/planner/${plannerId}`)
    return { ok: true }
  } catch (error) {
    console.error('updatePlannerInfo failed', error)
    return { ok: false, error: '수정하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 마감하면 참여자가 선택을 바꿀 수 없다. 다시 열 수도 있다. */
export async function setPlannerClosed(input: {
  plannerId: string
  adminKey: string
  closed: boolean
}): Promise<AdminResult> {
  const guard = await requireAdmin(input.plannerId, input.adminKey)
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

/**
 * 참여자를 지운다.
 *
 * 기기를 바꿔서 자기 응답을 수정할 수 없게 된 사람의 유일한 탈출구이기도 하다.
 * 지우면 그 사람은 같은 이름으로 다시 참여할 수 있다.
 */
export async function removeParticipant(input: {
  plannerId: string
  adminKey: string
  participantId: string
}): Promise<AdminResult> {
  const guard = await requireAdmin(input.plannerId, input.adminKey)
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

/** 일정을 지운다. 참여자·응답·곡이 함께 정리된다(cascade). */
export async function deletePlanner(input: {
  plannerId: string
  adminKey: string
}): Promise<AdminResult> {
  const guard = await requireAdmin(input.plannerId, input.adminKey)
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
