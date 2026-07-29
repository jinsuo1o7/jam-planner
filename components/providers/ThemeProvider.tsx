'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

/**
 * next-themes 로 다크 모드를 관리한다.
 *
 * 클래스 기반(`.dark`)을 쓰는 이유는 globals.css 의 `@custom-variant dark` 와
 * 맞물려야 하기 때문이다. 하이드레이션 전 깜빡임은 next-themes 가 넣는
 * 인라인 스크립트가 막아준다 (그래서 html 에 suppressHydrationWarning 이 필요하다).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  )
}
