import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { KeyRound, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { authReadiness, enabledProviders, signIn } from '@/auth'
import { getSessionUser } from '@/lib/auth'

export const metadata: Metadata = {
  title: '로그인',
  description: '카카오나 Google 계정으로 로그인하면 어느 기기에서든 일정을 이어서 볼 수 있어요.',
}

type Props = { searchParams: Promise<{ callbackUrl?: string | string[]; error?: string }> }

/** 열린 리다이렉트를 막는다 — 우리 사이트 안의 경로만 허용한다. */
function safeCallbackUrl(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value) return '/rooms'
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  return value
}

export default async function SignInPage({ searchParams }: Props) {
  const { callbackUrl, error } = await searchParams
  const target = safeCallbackUrl(callbackUrl)

  // 이미 로그인했으면 볼 이유가 없다.
  if (await getSessionUser()) redirect(target)

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-16">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
        <KeyRound className="size-6" />
      </div>

      <h1 className="mt-5 text-2xl font-semibold tracking-tight">로그인</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
        일정에 참여하려면 로그인이 필요해요. 로그인하면 기기를 바꿔도 내가 고른 시간을 그대로
        이어서 고칠 수 있습니다.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          로그인에 실패했어요. 다시 시도해 주세요.
        </p>
      )}

      {!authReadiness.hasSecret ? (
        /* secret 이 없으면 버튼을 눌러도 MissingSecret 으로 죽는다.
           눌러서 500 을 만나는 대신 원인을 바로 보여준다. */
        <div className="mt-7 rounded-2xl border border-destructive/30 p-4">
          <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
            <TriangleAlert className="size-4" />
            서버 설정이 완료되지 않았어요
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            <code className="rounded bg-muted px-1 py-0.5 text-xs">AUTH_SECRET</code> 이
            설정되지 않았습니다. 배포 환경이라면 환경 변수를 추가한 뒤{' '}
            <span className="font-medium text-foreground">재배포</span>해야 반영됩니다.
            로컬이라면 <code className="rounded bg-muted px-1 py-0.5 text-xs">npx auth secret</code>{' '}
            으로 생성해 <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code> 에
            넣어 주세요.
          </p>
        </div>
      ) : enabledProviders.length > 0 ? (
        <div className="mt-7 grid gap-2.5">
          {enabledProviders.map((provider) => (
            <form
              key={provider.id}
              action={async () => {
                'use server'
                await signIn(provider.id, { redirectTo: target })
              }}
            >
              <Button type="submit" size="lg" className="h-12 w-full text-[15px]">
                {provider.label}로 계속하기
              </Button>
            </form>
          ))}
        </div>
      ) : (
        <div className="mt-7 rounded-2xl border border-dashed p-4">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <TriangleAlert className="size-4 text-muted-foreground" />
            소셜 로그인이 아직 설정되지 않았어요
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code> 에 카카오 또는
            Google 키를 넣으면 이 자리에 로그인 버튼이 나타납니다. 설정 방법은{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">docs/auth-setup.md</code> 에
            정리해 두었어요.
          </p>
        </div>
      )}

      <Button asChild variant="ghost" className="mt-6">
        <Link href="/">홈으로</Link>
      </Button>
    </main>
  )
}
