'use server'

import { prisma } from '@/lib/db'
import { requireOpenPlanner, requireParticipant } from '@/lib/participant'
import { listSongs, type SongItem } from '@/lib/queries/song'
import { MAX_SONGS_PER_PARTICIPANT, addSongSchema } from '@/lib/validation/song'

/**
 * 곡 목록을 다시 읽는다.
 *
 * Route Handler 로 만들지 않은 이유: 내 투표 여부를 알려면 participantId 가
 * 필요한데, 그것을 쿼리스트링에 실으면 주소·로그·리퍼러로 신원이 새어나간다.
 * Server Action 은 본문으로 전달되므로 그 문제가 없다.
 */
export async function fetchSongs(
  plannerId: string,
  participantId: string | null
): Promise<SongItem[]> {
  // participantId 는 "내 표" 표시에만 쓰이므로, 위조해도 남의 데이터를 볼 수 없다.
  return listSongs(plannerId, participantId)
}

export type SongActionResult =
  | { ok: true }
  | { ok: false; error: string; expired?: boolean }

export async function addSong(input: unknown): Promise<SongActionResult> {
  const parsed = addSongSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? '입력을 확인해 주세요' }
  }
  const { plannerId, participantId, title, artist, memo } = parsed.data

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipant(plannerId, participantId)
  if (!guard.ok) return { ok: false, error: guard.error, expired: true }

  const mine = await prisma.songSuggestion.count({ where: { plannerId, participantId } })
  if (mine >= MAX_SONGS_PER_PARTICIPANT) {
    return { ok: false, error: `한 사람이 제안할 수 있는 곡은 ${MAX_SONGS_PER_PARTICIPANT}곡까지예요` }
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
  participantId: string
  songId: string
}): Promise<SongActionResult> {
  const { plannerId, participantId, songId } = input

  const open = await requireOpenPlanner(plannerId)
  if (!open.ok) return { ok: false, error: open.error }

  const guard = await requireParticipant(plannerId, participantId)
  if (!guard.ok) return { ok: false, error: guard.error, expired: true }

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
      await prisma.songVote.delete({
        where: { songId_participantId: { songId, participantId } },
      })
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
  participantId: string
  songId: string
}): Promise<SongActionResult> {
  const { plannerId, participantId, songId } = input

  const guard = await requireParticipant(plannerId, participantId)
  if (!guard.ok) return { ok: false, error: guard.error, expired: true }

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
