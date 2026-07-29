'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { rememberPlanner, storageKeys, writeLocal } from '@/lib/storage'

/**
 * 생성 직후 URL 로 전달된 관리자 키를 브라우저에 보관하고 주소에서 지운다.
 *
 * 키가 주소창에 남아 있으면 링크를 복사해 공유할 때 그대로 새어나간다.
 */
export function SaveAdminKey({
  plannerId,
  adminKey,
}: {
  plannerId: string
  adminKey: string
}) {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    writeLocal(storageKeys.admin(plannerId), adminKey)
    // 랜딩의 "최근 일정" 으로 다시 찾아올 수 있게 남긴다.
    rememberPlanner(plannerId)
    router.replace(pathname)
  }, [plannerId, adminKey, pathname, router])

  return null
}
