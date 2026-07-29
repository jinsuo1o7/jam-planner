'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/**
 * 링크 복사. Clipboard API 를 못 쓰는 경우(비 HTTPS 등)에는
 * 조용히 실패하지 않고 직접 복사하라고 알려준다.
 */
export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('링크를 복사했어요')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('복사할 수 없어요. 주소를 길게 눌러 직접 복사해 주세요.')
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      className="size-11 shrink-0"
      onClick={copy}
      aria-label="링크 복사"
    >
      {copied ? <Check className="text-primary" /> : <Copy />}
    </Button>
  )
}
