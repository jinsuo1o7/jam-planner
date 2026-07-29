import 'server-only'

import { prisma } from '@/lib/db'

export type MessageItem = {
  id: string
  body: string
  /** 보낸 사람 이름. 참여자가 삭제되면 null */
  author: string | null
  /** 내가 보낸 메시지인지 (지우기 버튼 노출 판단) */
  isMine: boolean
  createdAt: string
}

/** 한 번에 읽어오는 최대 메시지 수. 회의실은 긴 히스토리를 목표로 하지 않는다. */
const LIMIT = 200

export async function listMessages(
  plannerId: string,
  participantId: string | null
): Promise<MessageItem[]> {
  /* 최근 것부터 LIMIT 개를 가져온 다음 시간순으로 뒤집는다.
     처음부터 asc 로 자르면 대화가 길어질 때 앞부분만 보게 된다. */
  const rows = await prisma.message.findMany({
    where: { plannerId },
    select: {
      id: true,
      body: true,
      createdAt: true,
      participantId: true,
      participant: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: LIMIT,
  })

  return rows.reverse().map((row) => ({
    id: row.id,
    body: row.body,
    author: row.participant?.name ?? null,
    isMine: participantId !== null && row.participantId === participantId,
    createdAt: row.createdAt.toISOString(),
  }))
}
