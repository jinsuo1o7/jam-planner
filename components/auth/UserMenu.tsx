import Link from 'next/link'
import { LogIn, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { signOut } from '@/auth'
import { getSessionUser } from '@/lib/auth'

/**
 * 로그인 상태 표시 + 로그아웃.
 *
 * Server Component 로 두어 세션을 클라이언트로 내려보내지 않는다.
 * 프로필 이미지는 외부 도메인이라 next/image 를 쓰려면 remotePatterns 설정이
 * 필요하므로, 작은 아바타는 그냥 img 로 둔다 (최적화 이득이 거의 없다).
 */
export async function UserMenu({ callbackUrl = '/' }: { callbackUrl?: string }) {
  const user = await getSessionUser()

  if (!user) {
    return (
      <Button asChild variant="ghost" size="sm" className="h-9">
        <Link href={`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
          <LogIn />
          로그인
        </Link>
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-1.5">
      {user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.image}
          alt=""
          width={28}
          height={28}
          className="size-7 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-foreground">
          {(user.name ?? '?').slice(0, 1)}
        </span>
      )}

      <form
        action={async () => {
          'use server'
          await signOut({ redirectTo: '/' })
        }}
      >
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground"
          aria-label={`${user.name ?? '사용자'} 로그아웃`}
        >
          <LogOut />
        </Button>
      </form>
    </div>
  )
}
