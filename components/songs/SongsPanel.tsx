'use client'

import { useState, useTransition } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Heart, LoaderCircle, Lock, Music4, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NameGate } from '@/components/planner/NameGate'
import { useParticipantSession } from '@/hooks/useParticipantSession'
import { addSong, deleteSong, fetchSongs, toggleSongVote } from '@/lib/actions/song'
import type { SongItem } from '@/lib/queries/song'
import { cn } from '@/lib/utils'

type Props = {
  plannerId: string
  closed: boolean
  initialSongs: SongItem[]
}

export function SongsPanel({ plannerId, closed, initialSongs }: Props) {
  const { phase, session, join, invalidate } = useParticipantSession(plannerId)
  const participantId = session?.participantId ?? null

  const queryClient = useQueryClient()
  const queryKey = ['songs', plannerId, participantId]

  const { data: songs = initialSongs } = useQuery({
    queryKey,
    queryFn: () => fetchSongs(plannerId, participantId),
    // 신원을 모르는 SSR 결과를 초기값으로 쓰고, 세션이 붙으면 내 표까지 다시 읽는다.
    initialData: participantId === null ? initialSongs : undefined,
    refetchInterval: 20_000,
  })

  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [isAdding, startAdding] = useTransition()

  function handleActionError(result: { error: string; expired?: boolean }) {
    if (result.expired) invalidate()
    toast.error(result.error)
  }

  const vote = useMutation({
    mutationFn: async (songId: string) => {
      if (!participantId) throw new Error('no session')
      const result = await toggleSongVote({ plannerId, participantId, songId })
      if (!result.ok) throw result
      return songId
    },
    // 좋아요는 즉시 반응해야 한다 — 서버 응답을 기다리지 않고 먼저 반영한다.
    onMutate: async (songId) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<SongItem[]>(queryKey)
      queryClient.setQueryData<SongItem[]>(queryKey, (current) =>
        (current ?? []).map((song) =>
          song.id === songId
            ? {
                ...song,
                votedByMe: !song.votedByMe,
                voteCount: song.voteCount + (song.votedByMe ? -1 : 1),
              }
            : song
        )
      )
      return { previous }
    },
    onError: (error, _songId, context) => {
      queryClient.setQueryData(queryKey, context?.previous)
      if (error && typeof error === 'object' && 'error' in error) {
        handleActionError(error as { error: string; expired?: boolean })
      } else {
        toast.error('투표하지 못했어요')
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })

  const remove = useMutation({
    mutationFn: async (songId: string) => {
      if (!participantId) throw new Error('no session')
      const result = await deleteSong({ plannerId, participantId, songId })
      if (!result.ok) throw result
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error) => {
      if (error && typeof error === 'object' && 'error' in error) {
        handleActionError(error as { error: string; expired?: boolean })
      } else {
        toast.error('곡을 지우지 못했어요')
      }
    },
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!participantId) return

    startAdding(async () => {
      const result = await addSong({ plannerId, participantId, title, artist, memo: '' })
      if (!result.ok) {
        handleActionError(result)
        return
      }
      setTitle('')
      setArtist('')
      await queryClient.invalidateQueries({ queryKey })
    })
  }

  if (phase === 'checking') {
    return (
      <div className="flex flex-1 items-center justify-center py-20 text-muted-foreground">
        <LoaderCircle className="size-5 animate-spin" />
      </div>
    )
  }

  const maxVotes = songs.reduce((max, song) => Math.max(max, song.voteCount), 0)

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 pt-4 pb-8">
      {/* 마감돼도, 이름을 넣지 않아도 목록은 항상 볼 수 있다.
          그래서 제안 폼은 참여한 사람에게만 위쪽에 보여주고,
          이름 입력은 목록 아래로 내려 열람을 가리지 않게 한다. */}
      {closed && (
        <p className="flex items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          마감된 일정이에요. 목록은 계속 볼 수 있습니다.
        </p>
      )}

      {phase === 'joined' &&
        !closed && (
          <form onSubmit={submit} className="rounded-2xl border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium">하고 싶은 곡 제안하기</p>
            <div className="mt-3 space-y-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="song-title" className="sr-only">
                  곡 제목
                </Label>
                <Input
                  id="song-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="곡 제목"
                  maxLength={80}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="song-artist" className="sr-only">
                  아티스트
                </Label>
                <Input
                  id="song-artist"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="아티스트 (선택)"
                  maxLength={60}
                  autoComplete="off"
                />
              </div>
            </div>
            <Button
              type="submit"
              className="mt-3 h-11 w-full"
              disabled={isAdding || title.trim() === ''}
            >
              {isAdding ? <LoaderCircle className="animate-spin" /> : <Plus />}
              추가
            </Button>
          </form>
        )}

      {songs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center">
          <Music4 className="size-6 text-muted-foreground" />
          <p className="mt-3 font-medium">아직 제안된 곡이 없어요</p>
          <p className="mt-1 text-sm text-muted-foreground">
            하고 싶은 곡을 먼저 올려 보세요.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {songs.map((song) => (
            <li
              key={song.id}
              className="flex items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {song.title}
                  {song.voteCount > 0 && song.voteCount === maxVotes && (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                      1위
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {song.artist ?? '아티스트 미정'}
                  {song.proposer && (
                    <>
                      <span className="mx-1.5 text-border">·</span>
                      {song.proposer} 제안
                    </>
                  )}
                </p>
              </div>

              {song.isMine && !closed && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 text-muted-foreground"
                  onClick={() => remove.mutate(song.id)}
                  aria-label={`${song.title} 지우기`}
                >
                  <Trash2 />
                </Button>
              )}

              <button
                type="button"
                onClick={() => {
                  // 이름이 없을 때 아무 반응 없이 막지 않고, 무엇을 해야 하는지 알려준다.
                  if (!participantId) {
                    toast.info('이름을 입력하면 투표할 수 있어요')
                    return
                  }
                  vote.mutate(song.id)
                }}
                disabled={closed}
                aria-pressed={song.votedByMe}
                aria-label={`${song.title} 좋아요 ${song.voteCount}개`}
                className={cn(
                  'flex h-11 min-w-14 shrink-0 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium transition-colors',
                  song.votedByMe
                    ? 'border-primary/30 bg-accent text-primary'
                    : 'text-muted-foreground hover:bg-accent',
                  closed && 'cursor-not-allowed opacity-60'
                )}
              >
                <Heart className={cn('size-4', song.votedByMe && 'fill-current')} />
                <span className="tabular">{song.voteCount}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* 이름 입력은 목록 아래. 열람이 먼저다. */}
      {phase === 'anonymous' && !closed && (
        <div className="border-t pt-5">
          <NameGate plannerId={plannerId} onJoined={join} />
        </div>
      )}

      {phase === 'joined' && !closed && (
        <p className="text-center text-xs text-muted-foreground">
          마음에 드는 곡에 하트를 누르면 인기순으로 정렬돼요.
        </p>
      )}
    </div>
  )
}
