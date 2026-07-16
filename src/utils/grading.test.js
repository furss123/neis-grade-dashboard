import { describe, it, expect } from 'vitest'
import { rankToGrade, cumulativeCount, distanceToNextGrade, gradeBoundaries } from './grading.js'

describe('grading: 석차등급 산정(누적 인원수 방식)', () => {
  // 나이스 실측으로 검증된 경계 케이스 — 비율 비교가 아니라 반올림한 누적 인원.
  it('나이스 실측 경계 케이스 (5등급, N=235)', () => {
    // 2등급 누적 = round(235*0.34)=80 → 80등은 2등급 (비율 34.04%로는 3등급이 나옴)
    expect(rankToGrade(80, 235, { system: 5 })).toBe(2)
    // 4등급 누적 = round(235*0.90)=212 (round half up) → 212등은 4등급
    expect(rankToGrade(212, 235, { system: 5 })).toBe(4)
    expect(rankToGrade(213, 235, { system: 5 })).toBe(5)
  })
  it('나이스 실측 경계 케이스 (5등급, N=119)', () => {
    // 3등급 누적 = round(119*0.66)=79 → 79등은 3등급
    expect(rankToGrade(79, 119, { system: 5 })).toBe(3)
    expect(rankToGrade(80, 119, { system: 5 })).toBe(4)
  })
  it('cumulativeCount는 반올림', () => {
    expect(cumulativeCount(235, 34)).toBe(80) // 79.9 → 80
    expect(cumulativeCount(235, 90)).toBe(212) // 211.5 → 212
    expect(cumulativeCount(119, 66)).toBe(79) // 78.54 → 79
  })
  it('1등급/최하위 경계', () => {
    expect(rankToGrade(1, 100, { system: 5 })).toBe(1)
    expect(rankToGrade(100, 100, { system: 5 })).toBe(5)
  })
  it('동석차는 그룹 하단 기준(석차+동석차수-1)', () => {
    // rank 79, tied 2 → effRank 80 → N=235 2등급 경계와 동일
    expect(rankToGrade(79, 235, { system: 5, tied: 2 })).toBe(2)
  })
  it('입력 부족 시 null', () => {
    expect(rankToGrade(null, 100)).toBeNull()
    expect(rankToGrade(5, 0)).toBeNull()
  })
})

describe('grading: 9등급제', () => {
  it('경계값', () => {
    expect(rankToGrade(4, 100, { system: 9 })).toBe(1) // 4%
    expect(rankToGrade(5, 100, { system: 9 })).toBe(2)
    expect(rankToGrade(11, 100, { system: 9 })).toBe(2)
    expect(rankToGrade(12, 100, { system: 9 })).toBe(3)
  })
})

describe('grading: 등급 경계 역산', () => {
  it('distanceToNextGrade: N=100 rank12 → 2등급, 1등급까지 2등 상승', () => {
    const d = distanceToNextGrade(12, 100, { system: 5 })
    expect(d.current).toBe(2)
    expect(d.nextGrade).toBe(1)
    expect(d.ranksToNext).toBe(2) // 1등급 = 10등 이내 → 12-10
  })
  it('이미 1등급이면 다음 없음', () => {
    const d = distanceToNextGrade(1, 100, { system: 5 })
    expect(d.nextGrade).toBeNull()
  })
  it('gradeBoundaries', () => {
    expect(gradeBoundaries(5)).toEqual([10, 34, 66, 90])
  })
})
