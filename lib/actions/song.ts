'use server'

import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { requireOpenPlanner, requireParticipation } from '@/lib/participant'
import { listSongs, type SongItem } from '@/lib/queries/song'
import { MAX_SONGS_PER_PARTICIPANT, addSongSchema } from '@/lib/validation/song'

export type SongActionResult =
  | { ok: true }
  | { ok: false; error: string; needsAuth?: boolean }

/**
 * 곡 목록을 다시 읽는다.
 *
 * 신원을 인자로 받지 않는다 — 세션에서 유도하므로 남의 "내 표" 상태를
 * 조회할 방법이 없다. 로그인하지 않았으면 표 정보 없이 목록만 돌려준다.
 */
export async function fetchSongs(plannerId: string): Promise<SongItem[]> {
  const user = await getSessionUser()
  if (!user) return listSongs(plannerId, null)

  const participant = await prisma.participant.findUnique({
    where: { plannerId_userId: { plannerId, userId: user.id } },
    select: { id: true },
  })
  return listSongs(plannerId, participant?.id ?? null)
}

export async function addSong(input: unknown): Promise<SongActionResult> {
  const parsed = addSongSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '입력을 확인해 주세요' }
  }
  const { plannerId, title, artist, memo } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }
  const participantId = guard.value.participation.participantId

  const mine = await prisma.songSuggestion.count({ where: { plannerId, participantId } })
  if (mine >= MAX_SONGS_PER_PARTICIPANT) {
    return {
      ok: false,
      error: `한 사람이 제안할 수 있는 곡은 ${MAX_SONGS_PER_PARTICIPANT}곡까지예요`,
    }
  }

  try {
    await prisma.songSuggestion.create({
      data: {
        plannerId,
        participantId,
        title,
        artist: artist === '' ? null : artist,
        memo: memo === '' ? null : memo,
      },
    })
    return { ok: true }
  } catch (error) {
    console.error('addSong failed', error)
    return { ok: false, error: '곡을 추가하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 좋아요를 켜고 끈다. 복합 PK 라 1인 1곡 1표가 DB 차원에서 보장된다. */
export async function toggleSongVote(input: {
  plannerId: string
  songId: string
}): Promise<SongActionResult> {
  const { plannerId, songId } = input

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }
  const participantId = guard.value.participation.participantId

  // 다른 일정의 곡에 투표하지 못하게 막는다.
  const song = await prisma.songSuggestion.findUnique({
    where: { id: songId },
    select: { plannerId: true },
  })
  if (!song || song.plannerId !== plannerId) {
    return { ok: false, error: '곡을 찾을 수 없어요' }
  }

  try {
    const existing = await prisma.songVote.findUnique({
      where: { songId_participantId: { songId, participantId } },
      select: { songId: true },
    })

    if (existing) {
      await prisma.songVote.delete({ where: { songId_participantId: { songId, participantId } } })
    } else {
      await prisma.songVote.create({ data: { songId, participantId } })
    }
    return { ok: true }
  } catch (error) {
    console.error('toggleSongVote failed', error)
    return { ok: false, error: '투표하지 못했어요. 다시 시도해 주세요.' }
  }
}

/** 제안한 사람만 지울 수 있다. */
export async function deleteSong(input: {
  plannerId: string
  songId: string
}): Promise<SongActionResult> {
  const { plannerId, songId } = input

  const guard = await requireParticipation(plannerId)
  if (!guard.ok) return { ok: false, error: guard.error, needsAuth: true }
  const participantId = guard.value.participation.participantId

  const song = await prisma.songSuggestion.findUnique({
    where: { id: songId },
    select: { plannerId: true, participantId: true },
  })
  if (!song || song.plannerId !== plannerId) {
    return { ok: false, error: '곡을 찾을 수 없어요' }
  }
  if (song.participantId !== participantId) {
    return { ok: false, error: '내가 제안한 곡만 지울 수 있어요' }
  }

  try {
    await prisma.songSuggestion.delete({ where: { id: songId } })
    return { ok: true }
  } catch (error) {
    console.error('deleteSong failed', error)
    return { ok: false, error: '곡을 지우지 못했어요. 다시 시도해 주세요.' }
  }
}
