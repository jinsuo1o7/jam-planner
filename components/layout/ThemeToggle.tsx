'use client'

import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * 밝은 화면 ↔ 어두운 화면 전환.
 *
 * 아이콘은 CSS 로 교차 표시한다. `resolvedTheme` 을 읽어 조건부로 렌더하면
 * 서버에는 그 값이 없어 하이드레이션이 어긋난다.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { setTheme, resolvedTheme } = useTheme()

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className}
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      aria-label="화면 테마 바꾸기"
    >
      <Sun className="dark:hidden" />
      <Moon className="hidden dark:block" />
    </Button>
  )
}
