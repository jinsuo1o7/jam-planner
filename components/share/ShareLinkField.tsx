'use client'

import { CopyLinkButton } from '@/components/share/CopyLinkButton'

/**
 * 읽기 전용 링크 + 복사 버튼.
 *
 * 클라이언트 컴포넌트인 이유: 탭했을 때 주소 전체가 선택되게 해야
 * 복사 버튼을 못 쓰는 환경에서도 직접 복사할 수 있다.
 */
export function ShareLinkField({ url }: { url: string }) {
  return (
    <div className="mt-4 flex gap-2">
      <label htmlFor="share-url" className="sr-only">
        공유 링크
      </label>
      <input
        id="share-url"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="h-11 min-w-0 flex-1 rounded-lg border bg-muted/50 px-3 text-base text-muted-foreground sm:text-sm"
      />
      <CopyLinkButton url={url} />
    </div>
  )
}
