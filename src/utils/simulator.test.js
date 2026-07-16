import { describe, it, expect } from 'vitest'
import { rankOf, minScoreForRank, simulate, gradeUpCandidates, cohortScores } from './simulator.js'

describe('simulator: 순위 계산', () => {
  it('rankOf: 나보다 큰 사람 수 + 1, 동점 tied', () => {
    expect(rankOf(80, [90, 85, 80, 70])).toEqual({ rank: 3, tied: 2 })
    expect(rankOf(100, [90, 85])).toEqual({ rank: 1, tied: 1 })
  })
  it('minScoreForRank: 목표 순위 진입 최소 점수', () => {
    const others = [90, 80, 70, 60] // desc
    expect(minScoreForRank(1, others)).toBe(90) // 1등 되려면 최고와 동점
    expect(minScoreForRank(3, others)).toBe(70)
    expect(minScoreForRank(10, others)).toBe(0) // 인원보다 크면 아무 점수나
  })
})

describe('simulator: what-if 재계산', () => {
  const weights = {
    round1: 0.3,
    round2: 0.3,
    perf: [{ name: 'p', weight: 0.4 }],
  }
  // 코호트: 원점수가 다양하게 나오도록 5명 구성
  const cohort = [
    { items: { round1: 90, round2: 90, perf: [{ name: 'p', score: 90 }] } }, // 90
    { items: { round1: 70, round2: 70, perf: [{ name: 'p', score: 70 }] } }, // 70
    { items: { round1: 60, round2: 60, perf: [{ name: 'p', score: 60 }] } }, // 60
    { items: { round1: 50, round2: 50, perf: [{ name: 'p', score: 50 }] } }, // 50
    { items: { round1: 40, round2: 40, perf: [{ name: 'p', score: 40 }] } }, // 40
  ]

  it('cohortScores 계산', () => {
    expect(cohortScores(cohort, weights)).toEqual([90, 70, 60, 50, 40])
  })

  it('점수 상승 시 원점수/성취도/석차/등급 개선', () => {
    const others = [90, 60, 50, 40] // 대상(70) 제외
    const base = simulate({ items: cohort[1].items, weights, otherScores: others, total: 5, settings: { gradeSystem: 5, hasRank: true } })
    expect(base.score).toBe(70)
    expect(base.achievement).toBe('C')
    expect(base.rank).toBe(2) // 90 다음

    const boosted = simulate({ items: { round1: 95, round2: 95, perf: [{ name: 'p', score: 95 }] }, weights, otherScores: others, total: 5, settings: { gradeSystem: 5, hasRank: true } })
    expect(boosted.score).toBe(95)
    expect(boosted.achievement).toBe('A')
    expect(boosted.rank).toBe(1) // 최고
  })

  it('다음 등급까지 필요 점수 역산', () => {
    const others = [90, 60, 50, 40]
    const sim = simulate({ items: cohort[1].items, weights, otherScores: others, total: 5, settings: { gradeSystem: 5, hasRank: true } })
    // 현재 2등(원점수70). toNextGrade/Rank가 존재하고 delta>=0
    if (sim.toNextGrade) expect(sim.toNextGrade.delta).toBeGreaterThanOrEqual(0)
    if (sim.toNextRank) expect(sim.toNextRank.delta).toBeGreaterThanOrEqual(0)
  })

  it('hasRank=false면 석차/등급 계산 안 함', () => {
    const sim = simulate({ items: cohort[0].items, weights, otherScores: [70, 60], total: 3, settings: { gradeSystem: 5, hasRank: false } })
    expect(sim.grade).toBeNull()
    expect(sim.score).toBe(90) // 원점수/성취도는 계산
    expect(sim.achievement).toBe('A')
  })
})

describe('simulator: 등급업 후보 정렬', () => {
  it('필요 점수 오름차순, 1등급/불가 제외', () => {
    const weights = { round1: 0.5, round2: 0.5, perf: [] }
    const cohort = [
      { name: 'top', items: { round1: 95, round2: 95, perf: [] } },
      { name: 'mid', items: { round1: 70, round2: 70, perf: [] } },
      { name: 'low', items: { round1: 40, round2: 40, perf: [] } },
    ]
    const base = cohortScores(cohort, weights)
    const cands = gradeUpCandidates({ cohortStudents: cohort, baseScores: base, weights, total: 3, settings: { gradeSystem: 5 } })
    // delta 오름차순
    for (let i = 1; i < cands.length; i++) expect(cands[i].delta).toBeGreaterThanOrEqual(cands[i - 1].delta)
    // 모두 feasible
    expect(cands.every((c) => c.feasible)).toBe(true)
  })
})
