import { describe, it, expect } from 'vitest'
import {
  computeWeightedScore,
  achievementRate,
  isIncomplete,
  classifyAchievement,
  isFailingAchievement,
  detectDrops,
  earlyWarning,
  examVsPerfGap,
  tiedRankGroups,
  isGradeBoundary,
} from './analysis.js'

describe('analysis: 원점수 = Σ(항목 × 반영비율)', () => {
  it('나이스 실측 케이스 — 기서현 공통국어1 = 67.25', () => {
    // 1차 53.4(30%), 2차 43.6(30%), 수행 95(15%),96(15%),95(10%)
    const rec = {
      round1: 53.4,
      round2: 43.6,
      perf: [
        { name: '책대화', score: 95 },
        { name: '글쓰기', score: 96 },
        { name: '시처방전', score: 95 },
      ],
    }
    const weights = {
      round1: 0.3,
      round2: 0.3,
      perf: [
        { name: '책대화', weight: 0.15 },
        { name: '글쓰기', weight: 0.15 },
        { name: '시처방전', weight: 0.1 },
      ],
    }
    expect(computeWeightedScore(rec, weights)).toBeCloseTo(67.25, 10)
  })
  it('이름 매칭 실패 시 순서로 매칭', () => {
    const rec = { round1: 100, round2: 100, perf: [{ name: 'X', score: 100 }] }
    const weights = { round1: 0.3, round2: 0.3, perf: [{ name: 'Y', weight: 0.4 }] }
    expect(computeWeightedScore(rec, weights)).toBeCloseTo(100, 10)
  })
  it('1단위 진로선택(정기 없음, 수행 100%)', () => {
    const rec = { round1: null, round2: null, perf: [{ name: 'a', score: 90 }, { name: 'b', score: 80 }] }
    const weights = { round1: null, round2: null, perf: [{ name: 'a', weight: 0.5 }, { name: 'b', weight: 0.5 }] }
    expect(computeWeightedScore(rec, weights)).toBeCloseTo(85, 10)
  })
})

describe('analysis: 미이수/성취도', () => {
  it('achievementRate', () => {
    expect(achievementRate(40, 100)).toBeCloseTo(0.4, 10)
    expect(achievementRate(null)).toBeNull()
  })
  it('isIncomplete: 40% 미만 또는 미도달 라벨', () => {
    expect(isIncomplete(39, 100)).toBe(true)
    expect(isIncomplete(40, 100)).toBe(false)
    expect(isIncomplete(90, 100, 0.4, '미도달')).toBe(true) // 라벨 우선
  })
  it('classifyAchievement 기본 컷', () => {
    expect(classifyAchievement(90)).toBe('A')
    expect(classifyAchievement(89.99)).toBe('B')
    expect(classifyAchievement(59)).toBe('E')
  })
  it('isFailingAchievement', () => {
    expect(isFailingAchievement('E')).toBe(true)
    expect(isFailingAchievement('미도달')).toBe(true)
    expect(isFailingAchievement('C')).toBe(false)
  })
})

describe('analysis: 조기경보', () => {
  it('detectDrops: 임계 이상 하락만', () => {
    const drops = detectDrops({ a: 80, b: 50 }, { a: 55, b: 45 }, 20)
    expect(drops).toHaveLength(1)
    expect(drops[0]).toMatchObject({ subjectKey: 'a', delta: -25 })
  })
  it('earlyWarning: E등급 2과목 이상 또는 급락', () => {
    const w = earlyWarning({ subjectsAchievement: { a: 'E', b: '미도달', c: 'B' } })
    expect(w.warn).toBe(true)
    expect(w.eGradeCount).toBe(2)
    const w2 = earlyWarning({ subjectsAchievement: { a: 'E' }, drops: [] })
    expect(w2.warn).toBe(false)
  })
})

describe('analysis: 지필 vs 수행 괴리', () => {
  it('환산 점수 차이가 gap 이상이면 flagged', () => {
    expect(examVsPerfGap(50, 95).flagged).toBe(true)
    expect(examVsPerfGap(80, 85).flagged).toBe(false)
    expect(examVsPerfGap(null, 90).flagged).toBe(false)
  })
})

describe('analysis: 동석차 그룹 / 경계', () => {
  it('tiedRankGroups: 2명 이상만', () => {
    const students = [{ n: 'a' }, { n: 'b' }, { n: 'c' }]
    const ranks = { a: 5, b: 5, c: 3 }
    const groups = tiedRankGroups(students, (s) => ranks[s.n])
    expect(groups).toHaveLength(1)
    expect(groups[0].rank).toBe(5)
    expect(groups[0].members).toHaveLength(2)
  })
  it('isGradeBoundary: 경계 백분위 ±margin', () => {
    expect(isGradeBoundary(11, [10, 34, 66, 90], 3)).toBe(true) // 10 경계 근처
    expect(isGradeBoundary(50, [10, 34, 66, 90], 3)).toBe(false)
  })
})
