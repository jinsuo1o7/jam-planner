# Jam Planner

합주·모임 일정을 빠르게 맞추는 모바일 친화적 웹 앱입니다.  
링크를 공유하면 로그인 없이 이름과 포지션만 적고 가능한 시간을 드래그로 칠할 수 있으며, 겹치는 시간대가 히트맵으로 바로 보입니다.

- **라이브 데모**: https://jam-planner.vercel.app

## 주요 기능

- **로그인 없는 참여**: 서버가 발급하는 `httpOnly` 쿠키와 `이름 + 포지션` 조합으로 신원을 관리하며, 다른 기기에서도 기존 참여를 이어받을 수 있습니다.
- **드래그 시간표 & 모바일 지원**: `칠하기` / `이동` 모드를 분리해 모바일 스크롤과 터치 선택이 겹치지 않습니다.
- **실시간 결과 히트맵**: 전원 또는 최다 가능 시간대를 자동 요약하고, 칸을 눌러 가능한 사람과 포지션을 확인합니다.
- **곡 제안 & 확정 선곡**: 참여자가 하고 싶은 곡을 제안·투표하고, 방장은 관리 화면에서 확정 선곡을 기록·수정할 수 있습니다.
- **방 관리**: 방 만든 브라우저에서 제목·설명·확정 선곡 수정, 응답 마감/재개, 참여자 삭제, 방 삭제를 할 수 있습니다.

## 기술 스택

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **UI**: Tailwind CSS v4, shadcn/ui (Radix UI), Lucide Icons
- **Database**: PostgreSQL + Prisma ORM
- **State / Validation**: TanStack Query, React Hook Form, Zod
- **Test**: Vitest

## 로컬 실행하기

사전 요구사항: Node.js 20+, Docker (로컬 Postgres 실행용)

```bash
# 1. 의존성 설치
npm install

# 2. 환경 변수 파일 생성
cp .env.example .env

# 3. 로컬 PostgreSQL 실행 및 마이그레이션
npm run db:up
npm run db:migrate

# 4. 개발 서버 실행 (http://localhost:4000)
npm run dev
```

> Windows 환경에서 기본 Turbopack 실행 시 `@prisma/client` junction 오류가 발생하면 `npx next dev --webpack -p 4000`으로 실행하세요.

## 커스텀 포인트

포크해서 팀/동아리에 맞게 바꾸기 좋은 위치입니다.

- **포지션 목록**: `lib/identity.ts`의 `POSITION_CHIPS`
- **기본 시간 범위·단위**: `components/planner/CreatePlannerForm.tsx` (`startMinute`, `endMinute`, `slotMinutes`)
- **방 생성 제한(최대 일수·슬롯 수)**: `lib/slots.ts` (`MAX_DAYS`, `MAX_TOTAL_SLOTS`)
- **테마/색상**: `app/globals.css`

## 배포

Vercel + Neon Postgres 무료 티어 기준으로 바로 배포할 수 있습니다. 자세한 절차는 [docs/deploy.md](docs/deploy.md)를 참고하세요.

## 라이선스

[MIT](LICENSE)
