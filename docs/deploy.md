# 배포 (Vercel + Neon Postgres, 무료)

이 앱은 Next.js 16 + Postgres 라서 **호스팅과 DB 두 가지**가 필요하다.
둘 다 무료 티어로 충분하다.

| 대상 | 서비스 | 무료 범위 |
| --- | --- | --- |
| 앱 | Vercel Hobby | 개인 프로젝트용, 상업적 사용 불가 |
| DB | Neon | 0.5GB 스토리지, 미사용 시 자동 절전 |

> Neon 은 유휴 상태에서 컴퓨트를 껐다가 요청이 오면 깨운다. 첫 요청이
> 몇 초 걸릴 수 있는데(cold start), 조율용 앱이라 체감상 문제 없다.

## 먼저: 로컬 테스트는 배포가 필요 없다

카카오는 `http://localhost:3001/api/auth/callback/kakao` 같은 **localhost
리다이렉트 URI 를 허용한다.** 배포는 "다른 사람에게 링크를 보내려면" 필요한 것이고,
로그인 자체를 시험하려면 로컬로 충분하다.

## 1. Vercel 에 가져오기

1. [vercel.com](https://vercel.com) → GitHub 계정으로 가입
2. **Add New → Project** → 이 저장소 선택 → **Import**
3. Framework 는 자동으로 Next.js 로 잡힌다. 빌드 설정은 건드리지 않는다.
   - `postinstall` 이 `prisma generate` 를 돌려 클라이언트를 만든다
   - `build` 가 `prisma migrate deploy` 로 스키마를 적용한 뒤 `next build` 한다
   - 생성을 `postinstall` 에 둔 이유: Windows 에서 dev 서버가 Prisma 엔진 DLL 을
     잡고 있으면 빌드 중 재생성이 `EPERM` 으로 실패한다
4. **Deploy 를 누르기 전에** 아래 환경 변수를 먼저 넣는다

## 2. DB 만들기

로컬 Docker Postgres 는 개발용으로 계속 쓰고, 배포용으로 관리형 Postgres 를 하나
붙인다. 둘 중 아무거나 되고, **가장 손이 덜 가는 쪽은 Neon 통합**이다.

### 방법 A — Neon (Vercel 통합, 가장 간단)

Vercel 프로젝트 → **Storage → Create Database → Neon**

가입·연결 문자열 복사가 필요 없다. Vercel 이 `DATABASE_URL` 을 자동으로 주입하며,
**그대로 쓰면 된다.** 추가로 설정할 변수는 없다.

### 방법 B — Supabase

이미 Supabase 를 쓰고 있다면 이쪽도 좋다. **Project Settings → Database →
Connection string** 에서 복사해 `DATABASE_URL` 에 넣는다.

```
DATABASE_URL="postgresql://postgres.xxx:PW@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres?pgbouncer=true"
```

pooler(6543) 주소를 쓸 때는 `?pgbouncer=true` 를 붙인다 — Prisma 가 prepared
statement 를 끈다.

> Supabase 의 Auth·Storage 기능은 쓰지 않는다. 이 앱은 카카오 로그인을 Auth.js 로
> 직접 처리하므로 Supabase 는 순수 Postgres 로만 쓴다.

### 마이그레이션이 멈추거나 실패하면

빌드의 `prisma migrate deploy` 도 위 주소로 나간다. 커넥션 풀러(PgBouncer)의
transaction 모드에서는 마이그레이션이 쓰는 advisory lock 이 유지되지 않아, 드물게
멈추거나 실패할 수 있다. 그럴 때는 환경 변수 하나를 추가한다:

```
PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=true
```

> Supabase 의 Auth·Storage 기능은 쓰지 않는다. 이 앱은 카카오 로그인을 Auth.js 로
> 직접 처리하므로 Supabase 는 순수 Postgres 로만 쓴다.

## 3. 환경 변수

Vercel → **Settings → Environment Variables**

필요한 것은 **3개**다. 나머지는 선택.

| 이름 | 필수 | 값 | 어디서 얻나 |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✅ | Postgres 연결 문자열 | Neon 통합이 자동 주입 |
| `AUTH_SECRET` | ✅ | `npx auth secret` 로 생성한 랜덤 값 | 직접 생성 (로컬과 달라도 된다) |
| `AUTH_KAKAO_ID` | ✅ | 카카오 REST API 키 | 앱 → 플랫폼 키 → REST API 키 |
| `AUTH_KAKAO_SECRET` | ✅ | 카카오 클라이언트 시크릿 | 앱 → 플랫폼 키 → REST API 키 → 클라이언트 시크릿 |
| `NEXT_PUBLIC_APP_URL` | — | `https://<배포도메인>` | 비워두는 것을 권한다 (아래 참조) |

> `AUTH_SECRET` 이 없으면 Auth.js 의 모든 엔드포인트가 `MissingSecret` 으로 죽는다.
> 로그인 화면이 이 경우를 감지해 버튼 대신 원인을 보여준다.

`NEXT_PUBLIC_APP_URL` 은 비워두면 요청 Host 에서 주소를 유도하므로 공유 링크가
정상 동작한다. 도메인을 고정하고 싶을 때만 채우고, 넣은 뒤에는 **재배포해야
반영된다** (`NEXT_PUBLIC_` 변수는 빌드 시점에 번들에 박힌다).

### 환경 변수를 바꾼 뒤에는 반드시 재배포

Vercel 의 환경 변수는 **기존 배포에 소급 적용되지 않는다.**
Deployments → 최신 배포 → `⋯` → **Redeploy**.

> `AUTH_URL` 은 넣지 않아도 된다. `auth.ts` 에 `trustHost: true` 를 두었기 때문에
> Vercel 이 주는 호스트를 그대로 신뢰한다.

## 4. 카카오 리다이렉트 URI 추가

배포 도메인이 정해지면 카카오 콘솔에 **추가로** 등록한다
(기존 localhost 항목은 지우지 않는다 — 로컬 개발에 계속 필요하다).

**앱 → 플랫폼 키 → REST API 키 → 리다이렉트 URI**

```
https://<배포도메인>/api/auth/callback/kakao
```

Vercel 은 커밋마다 프리뷰 도메인을 새로 만드는데, 그 도메인들은 카카오에 등록되지
않아 로그인이 안 된다(`KOE006`). **프로덕션 도메인에서 로그인을 테스트하자.**

## 5. 배포 후 확인

```
https://<도메인>/signin          → "카카오로 계속하기" 버튼이 보이는지
https://<도메인>/planner/new     → 로그인 후 일정 생성
```

마이그레이션은 빌드 단계에서 `prisma migrate deploy` 로 적용된다. 별도로 돌릴 필요
없다. 시드 데이터는 배포 환경에 넣지 않는다 (`db:seed` 는 로컬 전용).

## 주의: Hobby 플랜은 상업적 사용 불가

Vercel Hobby 는 개인/비상업 프로젝트만 허용한다. 실제 서비스로 운영할 계획이면
유료 플랜이나 다른 호스팅(Railway, Render, Fly.io)을 검토해야 한다.
