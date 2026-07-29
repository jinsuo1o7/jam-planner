'use server'

import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { requireParticipation } from '@/lib/participant'
import { listMessages, type MessageItem } from '@/lib/queries/message'
import { sendMessageSchema } from '@/lib/validation/message'

export type MessageActionResult =
  | { ok: true }
  | { ok: false; error: string; needsAuth?: boolean }

/**
 * 회의실 메시지를 다시 읽는다.
 *
 * 신원을 인자로 받지 않는다 — 세션에서 유도하므로 남의 "내 메시지" 표시를
 * 조회할 방법이 없다. 로그인하지 않았으면 읽기는 되고 isMine 만 전부 false 다.
 */
export async function fetchMessages(plannerId: string): Promise<MessageItem[]> {
  const user = await getSessionUser()
  if (!user) return listMessages(plannerId, null)

  const participant = await prisma.participant.findUnique({
    where: { plannerId_userId: { plannerId, userId: user.id } },
    select: { id: true },
  })
  return listMessages(plannerId, participant?.id ?? null)
}

/**
 * 메시지를 보낸다.
 *
 * 마감 여부는 보지 않는다. 일정이 마감된 뒤에도 "그날 뭐 챙겨오지" 같은 대화는
 * 계속 필요하다 — 마감은 시간 선택을 잠그는 것이지 대화를 잠그는 것이 아니다.
 */
export async function sendMessage(input: unknown): Promise<MessageActionResult> {
  const parsed = sendMessageSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '메시지를 확인해 주세요' }
  }
  const { plannerId, body } = parsed.data

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }

  try {
    await prisma.message.create({
      data: { plannerId, participantId: guard.value.participation.participantId, body },
    })
    return { ok: true }
  } catch (error) {
    console.error('sendMessage failed', error)
    return { ok: false, error: '보내지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 보낸 사람만 지울 수 있다. */
export async function deleteMessage(input: {
  plannerId: string
  messageId: string
}): Promise<MessageActionResult> {
  const { plannerId, messageId } = input

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { plannerId: true, participantId: true },
  })
  if (!message || message.plannerId !== plannerId) {
    return { ok: false, error: '메시지를 찾을 수 없어요' }
  }
  if (message.participantId !== guard.value.participation.participantId) {
    return { ok: false, error: '내가 보낸 메시지만 지울 수 있어요' }
  }

  try {
    await prisma.message.delete({ where: { id: messageId } })
    return { ok: true }
  } catch (error) {
    console.error('deleteMessage failed', error)
    return { ok: false, error: '지우지 못했어요. 다시 시도해 주세요.' }
  }
}
