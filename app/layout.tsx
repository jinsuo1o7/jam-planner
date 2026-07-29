import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { ThemeProvider } from '@/components/providers/ThemeProvider'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Jam Planner — 합주 일정 조율',
    template: '%s · Jam Planner',
  },
  description:
    '링크 하나로 모두가 가능한 시간을 찾습니다. 로그인 없이 이름만 입력하면 참여 끝.',
  applicationName: 'Jam Planner',
  appleWebApp: {
    capable: true,
    title: 'Jam Planner',
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false, date: false, address: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // 확대를 막지 않는다 — 접근성 문제가 된다.
  /* 기본 테마가 다크이므로 브라우저 UI 색도 다크에 맞춘다.
     시스템 설정이 아니라 앱의 기본값을 따라가야 주소창과 화면이 어긋나지 않는다. */
  themeColor: '#0b100e',
  colorScheme: 'dark light',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  )
}
