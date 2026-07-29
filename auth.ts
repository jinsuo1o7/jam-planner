import NextAuth, { type NextAuthConfig } from 'next-auth'
import { PrismaAdapter } from '@auth/prisma-adapter'
import Kakao from 'next-auth/providers/kakao'
import { prisma } from '@/lib/db'

/**
 * Auth.js v5 설정.
 *
 * 프로바이더를 환경 변수 유무로 켜고 끈다. 키가 없는 상태에서 버튼만 띄우면
 * 눌렀을 때 알 수 없는 오류로 끝나기 때문에, 설정된 것만 노출하고 나머지는
 * 로그인 화면에서 안내 문구로 대신한다.
 *
 * 세션은 DB 전략을 쓴다. 서버가 렌더 시점에 신원을 알 수 있어야
 * 내 선택을 SSR 로 복원할 수 있고, 세션 즉시 폐기도 가능하다.
 */

export type ProviderId = 'kakao'

type ProviderInfo = { id: ProviderId; label: string }

const configured: ProviderInfo[] = []
const providers: NextAuthConfig['providers'] = []

if (process.env.AUTH_KAKAO_ID && process.env.AUTH_KAKAO_SECRET) {
  providers.push(Kakao)
  configured.push({ id: 'kakao', label: '카카오' })
}

/* Google 로그인은 잠시 끄기로 했다. 다시 켤 때는
 *   1) `import Google from 'next-auth/providers/google'`
 *   2) 아래 블록의 주석 해제
 *   3) ProviderId 에 'google' 추가
 *   4) .env 에 AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET
 * 이 네 곳만 되돌리면 된다.
 *
 * if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
 *   providers.push(Google)
 *   configured.push({ id: 'google', label: 'Google' })
 * }
 */

/** 로그인 화면이 어떤 버튼을 그릴지 정하는 데 쓴다. */
export const enabledProviders: readonly ProviderInfo[] = configured

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: 'database' },
  providers,
  pages: { signIn: '/signin' },
  // 로컬/자체 호스팅에서 Host 헤더를 신뢰하지 않으면 UntrustedHost 로 막힌다.
  trustHost: true,
  callbacks: {
    session({ session, user }) {
      // DB 세션에서는 user 가 함께 넘어온다. id 를 클라이언트까지 실어 보낸다.
      if (user) session.user.id = user.id
      return session
    },
  },
})
