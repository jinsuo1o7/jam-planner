import QRCode from 'qrcode'

/**
 * QR 코드를 서버에서 그린다.
 *
 * 라이브러리가 만들어 준 SVG 문자열을 innerHTML 로 심지 않고, 모듈 행렬만 받아
 * JSX 로 직접 그린다 — 마크업을 문자열로 다루는 경로를 아예 만들지 않는다.
 * 클라이언트 번들에 QR 라이브러리가 들어가지 않고, JS 없이도 보인다.
 *
 * 배경은 항상 흰색이다. 다크 모드에서 대비가 낮아지면 카메라가 인식하지 못한다.
 */

/** QR 규격이 요구하는 여백(모듈 단위) */
const QUIET_ZONE = 2

export async function QrCode({ value, size = 176 }: { value: string; size?: number }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' })
  const moduleCount = qr.modules.size
  const data = qr.modules.data

  // 어두운 모듈만 하나의 path 로 합친다 (엘리먼트 수백 개를 만들지 않는다).
  let path = ''
  for (let y = 0; y < moduleCount; y++) {
    for (let x = 0; x < moduleCount; x++) {
      if (data[y * moduleCount + x]) {
        path += `M${x + QUIET_ZONE},${y + QUIET_ZONE}h1v1h-1z`
      }
    }
  }

  const viewBox = moduleCount + QUIET_ZONE * 2

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBox} ${viewBox}`}
      // 모듈 경계가 흐려지면 인식률이 떨어진다
      shapeRendering="crispEdges"
      className="rounded-lg"
      role="img"
      aria-label="공유 링크 QR 코드"
    >
      <rect width={viewBox} height={viewBox} fill="#ffffff" />
      <path d={path} fill="#0b100e" />
    </svg>
  )
}
