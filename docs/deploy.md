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

## 2. DB 만들기 (Neon)

Vercel 프로젝트 → **Storage → Create Database → Neon** 을 고르면 연결 문자열이
환경 변수로 자동 주입된다. 이때 변수 이름이 `DATABASE_URL` 인지 확인한다
(다른 이름으로 들어오면 `DATABASE_URL` 로 하나 더 추가한다).

직접 만들려면 [neon.tech](https://neon.tech) 에서 프로젝트를 만들고 연결 문자열을
복사한다. **Pooled connection** 문자열을 쓴다 (서버리스에서 커넥션이 금방 고갈된다).

## 3. 환경 변수

Vercel → **Settings → Environment Variables**

| 이름 | 값 |
| --- | --- |
| `DATABASE_URL` | Neon pooled 연결 문자열 |
| `AUTH_SECRET` | `npx auth secret` 로 생성한 값 (로컬과 달라도 된다) |
| `AUTH_KAKAO_ID` | 카카오 REST API 키 |
| `AUTH_KAKAO_SECRET` | 카카오 클라이언트 시크릿 |
| `NEXT_PUBLIC_APP_URL` | `https://<배포도메인>` (공유 링크에 쓰임) |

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
