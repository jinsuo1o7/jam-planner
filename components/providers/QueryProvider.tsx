'use client'

import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

/**
 * 결과 화면에서만 쓰는 좁은 범위의 Provider.
 *
 * 최초 데이터는 Server Component 가 이미 렌더하고, 여기서는 그 뒤의
 * 주기적 갱신만 담당한다. 루트 레이아웃에 두지 않는 이유는 다른 화면까지
 * 클라이언트 경계로 끌어들일 필요가 없기 때문이다.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            refetchOnWindowFocus: true,
            retry: 1,
          },
        },
      })
  )

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
