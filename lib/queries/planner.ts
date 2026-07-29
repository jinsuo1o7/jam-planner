import 'server-only'

import { prisma } from '@/lib/db'
import { formatDateOnly, toGridSpecDTO, type GridSpecDTO } from '@/lib/slots'

/**
 * 페이지가 쓰는 읽기 쿼리를 한곳에 모은다.
 * `server-only` 를 import 해서 클라이언트 번들로 새는 것을 빌드 단계에서 막는다.
 */

export type PlannerSummary = {
  id: string
  title: string
  description: string | null
  grid: GridSpecDTO
  closedAt: string | null
  participantCount: number
}

const plannerSelect = {
  id: true,
  title: true,
  description: true,
  startDate: true,
  endDate: true,
  startMinute: true,
  endMinute: true,
  slotMinutes: true,
  timezone: true,
  closedAt: true,
} as const

export async function getPlannerSummary(id: string): Promise<PlannerSummary | null> {
  const planner = await prisma.planner.findUnique({
    where: { id },
    select: { ...plannerSelect, _count: { select: { participants: true } } },
  })
  if (!planner) return null

  return {
    id: planner.id,
    title: planner.title,
    description: planner.description,
    grid: toGridSpecDTO(planner),
    closedAt: planner.closedAt?.toISOString() ?? null,
    participantCount: planner._count.participants,
  }
}

/** 참여 화면: 내가 이미 고른 슬롯을 복원한다. */
export async function getMyAvailability(
  plannerId: string,
  participantId: string
): Promise<string[]> {
  const rows = await prisma.availability.findMany({
    where: { plannerId, participantId },
    select: { slotStart: true },
  })
  return rows.map((r) => r.slotStart.toISOString())
}

/** 참여 화면 진입 시 localStorage 토큰이 아직 유효한지 확인한다. */
export async function findParticipant(plannerId: string, participantId: string) {
  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
    select: { id: true, name: true, plannerId: true },
  })
  if (!participant || participant.plannerId !== plannerId) return null
  return { id: participant.id, name: participant.name }
}

export type PlannerCard = {
  id: string
  title: string
  startDate: string
  endDate: string
  closed: boolean
  participantCount: number
  isOwner: boolean
}

/**
 * 내가 만들었거나 참여한 일정.
 *
 * 로그인 도입 전에는 브라우저에 저장된 id 목록에 의존했다. 이제 서버가
 * 신원을 알기 때문에 기기와 무관하게 같은 목록이 나온다.
 */
export async function listMyPlanners(userId: string): Promise<PlannerCard[]> {
  const planners = await prisma.planner.findMany({
    where: {
      OR: [{ ownerId: userId }, { participants: { some: { userId } } }],
    },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      closedAt: true,
      ownerId: true,
      updatedAt: true,
      _count: { select: { participants: true } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 20,
  })

  return planners.map((planner) => ({
    id: planner.id,
    title: planner.title,
    startDate: formatDateOnly(planner.startDate),
    endDate: formatDateOnly(planner.endDate),
    closed: planner.closedAt !== null,
    participantCount: planner._count.participants,
    isOwner: planner.ownerId === userId,
  }))
}

/**
 * 참여 화면이 SSR 단계에서 "이 일정에서의 나"와 기존 선택을 함께 읽는다.
 *
 * 로그인 전에는 토큰이 브라우저에만 있어 마운트 후 한 번 더 요청해야 했지만,
 * 이제는 첫 렌더에 바로 복원된다.
 */
export async function getMyParticipation(plannerId: string, userId: string) {
  const participant = await prisma.participant.findUnique({
    where: { plannerId_userId: { plannerId, userId } },
    select: {
      id: true,
      name: true,
      availability: { select: { slotStart: true } },
    },
  })
  if (!participant) return null

  return {
    participantId: participant.id,
    name: participant.name,
    slots: participant.availability.map((row) => row.slotStart.toISOString()),
  }
}

/** 소유자 없음(=로그인 도입 이전 일정)을 구분하는 데 쓴다. */
export async function getPlannerOwnerId(plannerId: string): Promise<string | null> {
  const planner = await prisma.planner.findUnique({
    where: { id: plannerId },
    select: { ownerId: true },
  })
  return planner?.ownerId ?? null
}

export async function listParticipantNames(plannerId: string) {
  return prisma.participant.findMany({
    where: { plannerId },
    select: { id: true, name: true },
    orderBy: { createdAt: 'asc' },
  })
}
