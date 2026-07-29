'use client'

import { useSyncExternalStore } from 'react'
import { readLocal } from '@/lib/storage'

/** 이 앱에서 localStorage 값은 세션 중 바깥에서 바뀌지 않는다. */
const noopSubscribe = () => () => {}
const getServerSnapshot = () => null

/**
 * localStorage 값을 하이드레이션 불일치 없이 읽는다.
 *
 * effect 안에서 setState 하는 방식보다 낫다. React 가 하이드레이션 렌더까지는
 * 서버 스냅샷(null)을 쓰고 그 직후 클라이언트 값으로 바꿔주기 때문에,
 * 서버 HTML 과 어긋나지 않으면서 연쇄 렌더도 만들지 않는다.
 */
export function useLocalValue(key: string): string | null {
  return useSyncExternalStore(noopSubscribe, () => readLocal(key), getServerSnapshot)
}
