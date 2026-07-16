import { describe, it, expect } from 'vitest'
import { mean, stdev, median, quantile, zScore, zScores, competitionRanks, histogram, percentileRankTop, clean } from './stats.js'

describe('stats: 기본 통계', () => {
  it('clean은 null/undefined/NaN 제거', () => {
    expect(clean([1, null, 2, undefined, NaN, '3'])).toEqual([1, 2, 3])
  })
  it('mean', () => {
    expect(mean([2, 4, 6])).toBe(4)
    expect(mean([])).toBeNull()
    expect(mean([1, null, 3])).toBe(2)
  })
  it('stdev는 모표준편차(N으로 나눔)가 기본', () => {
    // [2,4,4,4,5,5,7,9] 모표준편차 = 2
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2, 10)
    expect(stdev([5])).toBe(0)
    expect(stdev([])).toBeNull()
  })
  it('stdev sample 모드는 N-1', () => {
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9], 'sample')).toBeCloseTo(2.13809, 4)
  })
  it('median/quantile', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(quantile([0, 10], 0.5)).toBe(5)
  })
})

describe('stats: z-score', () => {
  it('zScore', () => {
    expect(zScore(10, 5, 2.5)).toBe(2)
    expect(zScore(5, 5, 0)).toBe(0) // std 0 → 0
  })
  it('zScores는 순서/ null 유지', () => {
    const z = zScores([2, 4, 6]) // mean4 std~1.633
    expect(z[1]).toBeCloseTo(0, 10)
    expect(zScores([1, null, 3])[1]).toBeNull()
  })
})

describe('stats: 표준경쟁순위(동석차)', () => {
  it('동점자는 같은 순위, 다음 순위 건너뜀', () => {
    const r = competitionRanks([90, 90, 80, 70])
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3, 4])
    expect(r.map((x) => x.tied)).toEqual([2, 2, 1, 1])
  })
  it('낮을수록 좋은 경우 higherIsBetter=false', () => {
    const r = competitionRanks([3, 1, 2], false)
    expect(r.map((x) => x.rank)).toEqual([3, 1, 2])
  })
  it('null은 순위에서 제외', () => {
    const r = competitionRanks([50, null, 70])
    expect(r.map((x) => x?.rank ?? null)).toEqual([2, null, 1])
  })
})

describe('stats: 히스토그램', () => {
  it('마지막 구간은 max 포함', () => {
    const h = histogram([0, 5, 10, 95, 100])
    expect(h[0].count).toBe(2) // [0,5]
    expect(h.at(-1).count).toBe(2) // [95,100]
    expect(h).toHaveLength(10)
  })
  it('범위 밖 값은 가까운 끝 구간', () => {
    const h = histogram([-5, 150])
    expect(h[0].count).toBe(1)
    expect(h.at(-1).count).toBe(1)
  })
})

describe('stats: 백분위', () => {
  it('percentileRankTop: 큰 값이 상위', () => {
    expect(percentileRankTop(100, [50, 60, 100])).toBeCloseTo(0, 10) // 최상위
    expect(percentileRankTop(50, [50, 60, 100])).toBeCloseTo((2 / 3) * 100, 5)
  })
})
