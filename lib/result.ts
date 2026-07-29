import type { SlotKey } from '@/lib/slots'

/**
 * 결과를 읽는 순수 함수들. DB 나 React 를 모르기 때문에 그대로 검증할 수 있다.
 */

/** 한 날짜 안에서 이어지는 최적 구간 */
export type BestRun = {
  dayIndex: number
  /** 포함 */
  startRow: number
  /** 포함 */
  endRow: number
  count: number
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5

/**
 * 인원수를 5단계 색상 강도로 바꾼다.
 * 전원이 가능한 칸은 비율과 무관하게 항상 최고 단계로 올려 눈에 띄게 한다.
 */
export function heatLevel(count: number, total: number): HeatLevel {
  if (count <= 0 || total <= 0) return 0
  if (count >= total) return 5
  const ratio = count / total
  if (ratio >= 0.75) return 4
  if (ratio >= 0.5) return 3
  if (ratio >= 0.25) return 2
  return 1
}

export function countAt(bySlot: Record<SlotKey, number[]>, key: SlotKey): number {
  return bySlot[key]?.length ?? 0
}

/**
 * 가장 많은 사람이 가능한 시간대를 찾아, 이어지는 구간으로 묶어서 돌려준다.
 *
 * 칸 하나씩 나열하면 "20:00, 20:30, 21:00" 처럼 읽기 나쁘므로
 * "20:00–21:30" 한 줄로 합친다. 긴 구간을 먼저 보여준다.
 */
export function findBestRuns(
  matrix: SlotKey[][],
  bySlot: Record<SlotKey, number[]>,
  limit = 3
): { max: number; runs: BestRun[] } {
  let max = 0
  for (const day of matrix) {
    for (const key of day) {
      const count = countAt(bySlot, key)
      if (count > max) max = count
    }
  }

  if (max === 0) return { max: 0, runs: [] }

  const runs: BestRun[] = []
  for (let dayIndex = 0; dayIndex < matrix.length; dayIndex++) {
    const rows = matrix[dayIndex]
    let start: number | null = null

    for (let rowIndex = 0; rowIndex <= rows.length; rowIndex++) {
      const isMax = rowIndex < rows.length && countAt(bySlot, rows[rowIndex]) === max

      if (isMax && start === null) start = rowIndex
      else if (!isMax && start !== null) {
        runs.push({ dayIndex, startRow: start, endRow: rowIndex - 1, count: max })
        start = null
      }
    }
  }

  // 긴 구간 우선, 같으면 이른 시간 우선
  runs.sort((a, b) => {
    const lengthDiff = b.endRow - b.startRow - (a.endRow - a.startRow)
    if (lengthDiff !== 0) return lengthDiff
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex
    return a.startRow - b.startRow
  })

  return { max, runs: runs.slice(0, limit) }
}
