'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { POSITION_CHIPS } from '@/lib/identity'

type Props = {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/**
 * 포지션을 한 번 탭으로 고르게 한다.
 *
 * 자유 입력만 두면 "기타/일렉기타/일렉"이 제각각 생겨 같은 사람을 찾기 어려워진다.
 * 반대로 목록만 두면 카혼·하모니카를 적을 곳이 없다. 그래서 칩 + 직접 입력이다.
 */
export function PositionPicker({ value, onChange, disabled }: Props) {
  const isChip = (POSITION_CHIPS as readonly string[]).includes(value)
  const [custom, setCustom] = useState(!isChip && value !== '')

  return (
    <div className="space-y-2">
      <Label htmlFor={custom ? 'position-custom' : undefined}>
        포지션 <span className="font-normal text-muted-foreground">(선택)</span>
      </Label>

      <div className="flex flex-wrap gap-1.5">
        {POSITION_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={disabled}
            aria-pressed={!custom && value === chip}
            onClick={() => {
              setCustom(false)
              // 같은 칩을 다시 누르면 해제한다 — 포지션은 선택 항목이다.
              onChange(value === chip ? '' : chip)
            }}
            className={cn(
              'h-10 rounded-full border px-3.5 text-sm transition-colors',
              !custom && value === chip
                ? 'border-primary bg-primary text-primary-foreground'
                : 'text-muted-foreground'
            )}
          >
            {chip}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-pressed={custom}
          onClick={() => {
            setCustom(true)
            // 칩으로 고른 값이 남아 있으면 지우고 시작한다.
            if (isChip) onChange('')
          }}
          className={cn(
            'h-10 rounded-full border px-3.5 text-sm transition-colors',
            custom ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground'
          )}
        >
          직접 입력
        </button>
      </div>

      {custom && (
        <Input
          id="position-custom"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="예: 카혼"
          maxLength={12}
          autoComplete="off"
          disabled={disabled}
        />
      )}
    </div>
  )
}
