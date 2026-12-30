import { describe, expect, it } from 'vitest'
import {
  identityKeyOf,
  normalizeName,
  participantLabel,
  splitLegacyName,
} from '@/lib/identity'

describe('normalizeName', () => {
  it('앞뒤 공백과 연속 공백을 정리한다', () => {
    expect(normalizeName('  진수   기타 ')).toBe('진수 기타')
  })
})

describe('identityKeyOf', () => {
  it('공백만 다른 이름은 같은 키가 된다', () => {
    expect(identityKeyOf('진수 ')).toBe(identityKeyOf('진수'))
  })

  it('대소문자만 다른 이름은 같은 키가 된다', () => {
    expect(identityKeyOf('Jinsu')).toBe(identityKeyOf('jinsu'))
  })

  it('null 과 빈 문자열은 빈 키가 된다 — 포지션 미입력의 표현', () => {
    expect(identityKeyOf(null)).toBe('')
    expect(identityKeyOf('   ')).toBe('')
  })
})

describe('participantLabel', () => {
  it('포지션이 있으면 가운뎃점으로 잇는다', () => {
    expect(participantLabel({ name: '진수', position: '기타' })).toBe('진수 · 기타')
  })

  it('포지션이 없으면 이름만 낸다', () => {
    expect(participantLabel({ name: '진수', position: null })).toBe('진수')
  })
})

describe('splitLegacyName', () => {
  it('알려진 포지션이면 분해한다', () => {
    expect(splitLegacyName('진수(기타)')).toEqual({ name: '진수', position: '기타' })
  })

  it('괄호 앞 공백과 전각 괄호도 받는다', () => {
    expect(splitLegacyName('진수 （베이스）')).toEqual({ name: '진수', position: '베이스' })
  })

  it('별칭도 분해하되 원문을 유지한다 — 표준 라벨로 접지 않는다', () => {
    expect(splitLegacyName('진수(일렉기타)')).toEqual({ name: '진수', position: '일렉기타' })
  })

  it('알려지지 않은 괄호는 그대로 둔다', () => {
    expect(splitLegacyName('민호(대타)')).toEqual({ name: '민호(대타)', position: null })
  })

  it('괄호를 떼면 이름이 비는 경우는 분해하지 않는다', () => {
    expect(splitLegacyName('(기타)')).toEqual({ name: '(기타)', position: null })
  })

  it('괄호가 여러 개면 마지막 것만 본다', () => {
    expect(splitLegacyName('진수(기타)(리더)')).toEqual({
      name: '진수(기타)(리더)',
      position: null,
    })
  })

  it('괄호가 없으면 그대로 둔다', () => {
    expect(splitLegacyName('영은')).toEqual({ name: '영은', position: null })
  })

  it('별칭 판정은 대소문자를 무시한다', () => {
    expect(splitLegacyName('Sujin(Bass)')).toEqual({ name: 'Sujin', position: 'Bass' })
  })
})
