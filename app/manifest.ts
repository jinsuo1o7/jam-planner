import type { MetadataRoute } from 'next'

/**
 * PWA 매니페스트. 홈 화면에 추가하면 주소창 없는 앱처럼 실행된다.
 *
 * 오프라인 지원(Service Worker)은 MVP 범위 밖이다. 설치 프롬프트는
 * 매니페스트와 HTTPS 만으로도 뜨기 때문에 지금 단계에서는 필요하지 않다.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Jam Planner — 합주 일정 조율',
    short_name: 'Jam Planner',
    description: '링크 하나로 모두가 가능한 시간을 찾습니다.',
    lang: 'ko',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7faf9',
    theme_color: '#059669',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
    shortcuts: [{ name: '새 일정 만들기', url: '/planner/new' }],
  }
}
