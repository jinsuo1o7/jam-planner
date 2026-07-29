'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

/**
 * next-themes 로 다크 모드를 관리한다.
 *
 * 클래스 기반(`.dark`)을 쓰는 이유는 globals.css 의 `@custom-variant dark` 와
 * 맞물려야 하기 때문이다. 하이드레이션 전 깜빡임은 next-themes 가 넣는
 * 인라인 스크립트가 막아준다 (그래서 html 에 suppressHydrationWarning 이 필요하다).
 *
 * 기본값은 다크다. `enableSystem` 을 끈 이유: 켜두면 시스템이 라이트인 사람에게는
 * 라이트가 기본이 되어 "기본 다크"가 성립하지 않는다. 토글은 그대로 두어
 * 라이트로 바꿀 수 있고, 그 선택은 localStorage 에 남는다.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  )
}
