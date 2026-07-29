import 'server-only'

import { prisma } from '@/lib/db'

export type SongItem = {
  id: string
  title: string
  artist: string | null
  memo: string | null
  /** 제안자 이름. 참여자가 삭제되면 null */
  proposer: string | null
  isMine: boolean
  voteCount: number
  votedByMe: boolean
}

/**
 * 곡 목록을 인기순으로 읽는다.
 *
 * "내 표"는 별도 쿼리로 가져온다. 한 쿼리에 넣으려면 participantId 가 없을 때
 * 아무와도 일치하지 않는 더미 값이 필요한데, 그런 감시 값은 잘못된 값이 섞여
 * 들어갈 여지를 만든다(실제로 NUL 문자가 들어가 Postgres 가 거부했다).
 * 두 쿼리로 나누면 그 여지가 사라지고 의도도 분명해진다.
 */
export async function listSongs(
  plannerId: string,
  participantId: string | null
): Promise<SongItem[]> {
  const [songs, myVotes] = await Promise.all([
    prisma.songSuggestion.findMany({
      where: { plannerId },
      select: {
        id: true,
        title: true,
        artist: true,
        memo: true,
        participantId: true,
        createdAt: true,
        participant: { select: { name: true } },
        _count: { select: { votes: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    participantId
      ? prisma.songVote.findMany({
          where: { participantId, song: { plannerId } },
          select: { songId: true },
        })
      : Promise.resolve([]),
  ])

  const votedSongIds = new Set(myVotes.map((vote) => vote.songId))

  const ranked = songs.map((song) => ({
    createdAt: song.createdAt.getTime(),
    item: {
      id: song.id,
      title: song.title,
      artist: song.artist,
      memo: song.memo,
      proposer: song.participant?.name ?? null,
      isMine: participantId !== null && song.participantId === participantId,
      voteCount: song._count.votes,
      votedByMe: votedSongIds.has(song.id),
    } satisfies SongItem,
  }))

  // 인기순, 같으면 먼저 제안된 곡 우선
  ranked.sort((a, b) => b.item.voteCount - a.item.voteCount || a.createdAt - b.createdAt)

  return ranked.map((entry) => entry.item)
}
