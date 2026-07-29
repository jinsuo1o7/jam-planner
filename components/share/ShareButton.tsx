'use client'

import { Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/**
 * Web Share API 로 공유한다. 지원하지 않는 브라우저(대부분의 데스크톱)에서는
 * 링크 복사로 대신한다 — 버튼이 아무 일도 하지 않는 상황을 만들지 않는다.
 */
export function ShareButton({
  url,
  title,
  text,
}: {
  url: string
  title: string
  text?: string
}) {
  async function share() {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ url, title, text })
        return
      } catch (error) {
        // 사용자가 공유 시트를 닫은 것은 오류가 아니다.
        if (error instanceof Error && error.name === 'AbortError') return
        // 그 외에는 복사로 넘어간다.
      }
    }

    try {
      await navigator.clipboard.writeText(url)
      toast.success('링크를 복사했어요')
    } catch {
      toast.error('공유할 수 없어요. 주소를 길게 눌러 직접 복사해 주세요.')
    }
  }

  return (
    <Button type="button" size="lg" className="h-12 w-full" onClick={share}>
      <Share2 />
      공유하기
    </Button>
  )
}
