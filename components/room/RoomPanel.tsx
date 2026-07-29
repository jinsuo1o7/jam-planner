'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, LogIn, MessagesSquare, SendHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { deleteMessage, fetchMessages, sendMessage } from '@/lib/actions/message'
import type { MessageItem } from '@/lib/queries/message'
import { cn } from '@/lib/utils'

type Props = {
  plannerId: string
  initialMessages: MessageItem[]
  /** 참여 중인 사람만 보낼 수 있다 */
  canWrite: boolean
  isLoggedIn: boolean
}

type ActionError = { error: string; needsAuth?: boolean }
const isActionError = (v: unknown): v is ActionError =>
  typeof v === 'object' && v !== null && 'error' in v

const timeFormatter = new Intl.DateTimeFormat('ko-KR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const dayFormatter = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
})

/** 날짜가 바뀌는 지점에 구분선을 넣기 위한 키 */
const dayKey = (iso: string) => iso.slice(0, 10)

export function RoomPanel({ plannerId, initialMessages, canWrite, isLoggedIn }: Props) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const queryKey = ['messages', plannerId, canWrite]

  const { data: messages = initialMessages } = useQuery({
    queryKey,
    queryFn: () => fetchMessages(plannerId),
    initialData: initialMessages,
    // 실시간 대신 폴링. 서버리스에서 WebSocket 을 유지하려면 별도 서비스가 필요하다.
    refetchInterval: 8_000,
  })

  const [body, setBody] = useState('')
  const [isSending, startSending] = useTransition()
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const lastCountRef = useRef(messages.length)

  // 새 메시지가 오면 맨 아래로 따라간다.
  useEffect(() => {
    if (messages.length === lastCountRef.current) return
    lastCountRef.current = messages.length
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  function handleError(error: unknown, fallback: string) {
    if (isActionError(error)) {
      if (error.needsAuth) router.refresh()
      toast.error(error.error)
      return
    }
    toast.error(fallback)
  }

  const remove = useMutation({
    mutationFn: async (messageId: string) => {
      const result = await deleteMessage({ plannerId, messageId })
      if (!result.ok) throw result
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error) => handleError(error, '지우지 못했어요'),
  })

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const text = body.trim()
    if (text === '') return

    startSending(async () => {
      const result = await sendMessage({ plannerId, body: text })
      if (!result.ok) {
        handleError(result, '보내지 못했어요')
        return
      }
      setBody('')
      await queryClient.invalidateQueries({ queryKey })
    })
  }

  /* 날짜 구분선은 렌더 중에 변수를 갱신하는 대신 미리 계산한다.
     렌더 도중의 재할당은 다음 렌더에서 값이 어긋날 수 있다. */
  const rows = messages.map((message, index) => ({
    message,
    showDivider: index === 0 || dayKey(message.createdAt) !== dayKey(messages[index - 1].createdAt),
  }))

  return (
    <div className="flex flex-1 flex-col px-4 pt-4 pb-4">
      {messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center">
          <MessagesSquare className="size-6 text-muted-foreground" />
          <p className="mt-3 font-medium">아직 대화가 없어요</p>
          <p className="mt-1 text-sm text-muted-foreground">
            장소나 준비물처럼 정할 게 있으면 여기서 얘기해요.
          </p>
        </div>
      ) : (
        <ul className="flex-1 space-y-2.5">
          {rows.map(({ message, showDivider }) => {
            const sentAt = new Date(message.createdAt)

            return (
              <li key={message.id}>
                {showDivider && (
                  <p className="my-4 text-center text-xs text-muted-foreground">
                    {dayFormatter.format(sentAt)}
                  </p>
                )}

                <div
                  className={cn(
                    'flex flex-col gap-1',
                    message.isMine ? 'items-end' : 'items-start'
                  )}
                >
                  {!message.isMine && (
                    <span className="px-1 text-xs text-muted-foreground">
                      {message.author ?? '탈퇴한 참여자'}
                    </span>
                  )}

                  <div
                    className={cn(
                      'flex max-w-[85%] items-end gap-1.5',
                      message.isMine && 'flex-row-reverse'
                    )}
                  >
                    <p
                      className={cn(
                        'rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed whitespace-pre-wrap break-words',
                        message.isMine
                          ? 'bg-primary text-primary-foreground'
                          : 'border bg-card'
                      )}
                    >
                      {message.body}
                    </p>
                    <span className="tabular shrink-0 pb-0.5 text-[11px] text-muted-foreground">
                      {timeFormatter.format(sentAt)}
                    </span>
                    {message.isMine && (
                      <button
                        type="button"
                        onClick={() => remove.mutate(message.id)}
                        aria-label="메시지 지우기"
                        className="shrink-0 pb-0.5 text-muted-foreground"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
          <div ref={bottomRef} />
        </ul>
      )}

      {canWrite ? (
        <form onSubmit={submit} className="mt-4 flex items-end gap-2">
          <label htmlFor="message-body" className="sr-only">
            메시지
          </label>
          <Textarea
            id="message-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              // 데스크톱에서는 Enter 로 보내고, Shift+Enter 로 줄바꿈한다.
              // 모바일 키보드는 Enter 가 줄바꿈이어야 자연스러우므로 건드리지 않는다.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                const isTouch = window.matchMedia('(hover: none)').matches
                if (!isTouch) {
                  e.preventDefault()
                  submit(e)
                }
              }
            }}
            rows={1}
            maxLength={500}
            placeholder="메시지 입력"
            className="max-h-32 min-h-11 flex-1 resize-none py-3"
          />
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0"
            disabled={isSending || body.trim() === ''}
            aria-label="보내기"
          >
            {isSending ? <LoaderCircle className="animate-spin" /> : <SendHorizontal />}
          </Button>
        </form>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed p-4 text-center">
          <p className="text-sm text-muted-foreground">
            {isLoggedIn
              ? '이 일정에 참여하면 대화할 수 있어요.'
              : '로그인하고 참여하면 대화할 수 있어요.'}
          </p>
          <Button asChild className="mt-3 h-11">
            <Link
              href={
                isLoggedIn
                  ? `/planner/${plannerId}`
                  : `/signin?callbackUrl=${encodeURIComponent(`/planner/${plannerId}/room`)}`
              }
            >
              {isLoggedIn ? '참여하러 가기' : <LogIn />}
              {isLoggedIn ? '' : '로그인'}
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
}
