import { ImageResponse } from 'next/og'

/**
 * iOS 홈 화면 아이콘.
 *
 * Safari 는 apple-touch-icon 으로 SVG 를 받지 않기 때문에 PNG 로 만들어야 한다.
 * 별도 이미지 파일을 두지 않고 ImageResponse 로 생성한다.
 */
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  const cell = (filled: boolean) => ({
    width: 36,
    height: 36,
    borderRadius: 9,
    background: filled ? '#ffffff' : 'rgba(255,255,255,0.42)',
  })

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexWrap: 'wrap',
          alignContent: 'center',
          justifyContent: 'center',
          gap: 20,
          background: '#059669',
        }}
      >
        <div style={cell(false)} />
        <div style={cell(false)} />
        <div style={cell(false)} />
        <div style={cell(true)} />
      </div>
    ),
    size
  )
}
