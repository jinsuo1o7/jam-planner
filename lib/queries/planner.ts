import 'server-only'

import { prisma } from '@/lib/db'
import { toGridSpecDTO, type GridSpecDTO } from '@/lib/slots'

/**
 * 페이지가 쓰는 읽기 쿼리를 한곳에 모은다.
 * `server-only` 를 import 해서 클라이언트 번들로 새는 것을 빌드 단계에서 막는다.
 */

export type PlannerSummary = {
  id: string
  title: string
  description: string | null
  confirmedSongs: string | null
  grid: GridSpecDTO
  closedAt: string | null
  participantCount: number
}

const plannerSelect = {
  id: true,
  title: true,
  description: true,
  confirmedSongs: true,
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
    confirmedSongs: planner.confirmedSongs,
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

export async function listParticipantNames(plannerId: string) {
  return prisma.participant.findMany({
    where: { plannerId },
    select: { id: true, name: true },
    orderBy: { createdAt: 'asc' },
  })
}
