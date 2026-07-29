# 소셜 로그인 설정

카카오와 Google 로그인을 붙이는 절차. **키를 넣은 것만** 로그인 화면에 버튼으로
나타나므로, 하나만 먼저 설정해도 동작한다.

## 0. 공통

`.env` 에 세션 키가 있어야 한다. 없으면 로그인이 실패한다.

```bash
npx auth secret     # AUTH_SECRET 을 만들어 준다
```

리다이렉트 URI 는 Auth.js 규칙에 따라 아래 형식이다. 프로바이더 콘솔에 **정확히
이 값**을 등록해야 한다 (슬래시·http/https·포트까지 일치해야 함).

| 환경 | 리다이렉트 URI |
| --- | --- |
| 로컬 | `http://localhost:3000/api/auth/callback/<provider>` |
| 배포 | `https://<도메인>/api/auth/callback/<provider>` |

> 로컬 포트가 3000이 아니면(예: 3001) 그 포트로 등록해야 한다.
> `npm run dev` 출력의 `Local:` 주소를 확인하자.

## 1. 카카오

1. [Kakao Developers](https://developers.kakao.com) → **내 애플리케이션** → 애플리케이션 추가
2. **앱 키** 에서 `REST API 키` 를 복사 → `AUTH_KAKAO_ID`
3. **카카오 로그인** 메뉴 → 활성화 **ON**
4. **Redirect URI** 등록:
   `http://localhost:3000/api/auth/callback/kakao`
5. **보안** 메뉴 → `Client Secret` 생성 후 **사용 ON** → `AUTH_KAKAO_SECRET`
6. **동의항목** → `닉네임`, `프로필 사진` 을 필수 또는 선택 동의로 설정

```bash
AUTH_KAKAO_ID="복사한 REST API 키"
AUTH_KAKAO_SECRET="생성한 Client Secret"
```

> 이메일은 비즈 앱 심사가 필요해서 못 받는 경우가 많다. 이 앱은 이메일 없이도
> 동작한다 (표시 이름과 프로필 사진만 쓴다).

## 2. Google

1. [Google Cloud Console](https://console.cloud.google.com) → 프로젝트 생성
2. **API 및 서비스 → OAuth 동의 화면** 구성 (외부, 테스트 사용자에 본인 추가)
3. **API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID 만들기**
   - 애플리케이션 유형: **웹 애플리케이션**
   - 승인된 리디렉션 URI: `http://localhost:3000/api/auth/callback/google`
4. 발급된 클라이언트 ID / 보안 비밀을 `.env` 에 넣는다

```bash
AUTH_GOOGLE_ID="...apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="..."
```

## 3. 확인

```bash
npm run dev
```

`/signin` 에 설정한 프로바이더 버튼이 보이면 성공이다. 아무것도 설정하지 않았으면
버튼 대신 안내 문구가 나온다.

## 무엇에 로그인이 필요한가

| 동작 | 로그인 |
| --- | --- |
| 결과 보기 | 필요 없음 |
| 곡 목록 보기 | 필요 없음 |
| 조율 중인 시간표 보기 | 필요 없음 |
| 일정 만들기 | **필요** |
| 가능한 시간 고르기 | **필요** |
| 곡 제안·투표 | **필요** |
| 일정 관리(수정/마감/삭제) | **필요** (만든 사람만) |

읽기는 링크만으로 열리고, 쓰기에만 계정이 필요하다.

## 로그인 이전에 만든 일정

로그인 기능이 생기기 전에 만든 일정은 소유자(`ownerId`)가 없고, 관리자 키가
브라우저에만 남아 있다. 그 기기에서 `/planner/<id>/manage` 를 열면
**"내 계정에 연결"** 버튼이 나타나고, 누르면 관리 권한이 계정으로 옮겨진다.
그 뒤에는 다른 기기에서도 관리할 수 있다.
