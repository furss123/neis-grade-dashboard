// 학기말 성적 시뮬레이터의 순수 재계산 로직.
// 특정 학생의 평가 항목 점수를 바꾸면 원점수/성취도/석차/석차등급이 어떻게 바뀌는지 계산.
// 나머지 수강생 점수는 고정(다른 학생 홀드)한 채 그 학생 점수만 교체하는 what-if.
import { computeWeightedScore, classifyAchievement } from './analysis.js'
import { GRADE_SYSTEMS, cumulativeCount, rankToGrade } from './grading.js'

/**
 * 고정된 나머지 점수(others) 안에서 score의 석차(표준경쟁순위)와 동석차수.
 * rank = (엄격히 큰 점수 개수) + 1, tied = (같은 점수 개수, 본인 포함).
 */
export function rankOf(score, others) {
  if (score === null || score === undefined) return { rank: null, tied: null }
  let greater = 0
  let equal = 0
  for (const o of others) {
    if (o === null || o === undefined) continue
    if (o > score) greater++
    else if (o === score) equal++
  }
  return { rank: greater + 1, tied: equal + 1 }
}

/**
 * 석차 targetRank(이상) 안에 들기 위한 최소 원점수.
 * 경쟁순위 rank ≤ targetRank ⇔ 나보다 엄격히 큰 사람 ≤ targetRank-1.
 * othersSortedDesc[targetRank-1] 값과 같아지면 그 순위 안에 든다(동점은 상위 공유).
 * @param {number} targetRank
 * @param {number[]} othersSortedDesc 내림차순 정렬된 나머지 점수
 */
export function minScoreForRank(targetRank, othersSortedDesc) {
  if (targetRank <= 0) return Infinity
  if (targetRank > othersSortedDesc.length) return 0 // 아무 점수나 가능(꼴찌보다만 높으면)
  return othersSortedDesc[targetRank - 1]
}

/**
 * 원점수 배열(코호트 전체)에서 각 항목 재계산에 필요한 값 묶음.
 * @param {Array<{items:object}>} cohortStudents
 * @param {object} weights
 * @returns {number[]} 각 학생의 원점수(null 가능)
 */
export function cohortScores(cohortStudents, weights) {
  return cohortStudents.map((s) => computeWeightedScore(s.items, weights))
}

/**
 * 시뮬레이션 결과 한 학생.
 * @param {object} params
 * @param {object} params.items 수정된 항목 점수 {round1, round2, perf:[{name,score}]}
 * @param {object} params.weights 반영비율 {round1, round2, perf:[{name,weight}]}
 * @param {number[]} params.otherScores 나머지 수강생 원점수(고정)
 * @param {number} params.total 재적수(석차등급 분모)
 * @param {object} params.settings { gradeSystem, achievementCuts, hasRank }
 * @returns {object}
 */
export function simulate({ items, weights, otherScores, total, settings }) {
  const system = settings?.gradeSystem ?? 5
  const cuts = settings?.achievementCuts
  const score = computeWeightedScore(items, weights)
  const achievement = classifyAchievement(score, cuts)

  const cleanOthers = otherScores.filter((x) => x !== null && x !== undefined)
  const { rank, tied } = rankOf(score, cleanOthers)
  const grade = settings?.hasRank ? rankToGrade(rank, total, { system, tied }) : null

  const sortedDesc = [...cleanOthers].sort((a, b) => b - a)

  // 다음 등수까지 몇 점
  let toNextRank = null
  if (rank && rank > 1) {
    const needed = minScoreForRank(rank - 1, sortedDesc)
    if (needed !== Infinity) toNextRank = { targetRank: rank - 1, neededScore: needed, delta: Math.max(0, needed - score) }
  }

  // 다음 등급까지 몇 점
  let toNextGrade = null
  if (settings?.hasRank && grade && grade > 1) {
    const bands = GRADE_SYSTEMS[system] || GRADE_SYSTEMS[5]
    const targetBand = bands.find((b) => b.grade === grade - 1)
    if (targetBand) {
      const boundaryRank = cumulativeCount(total, targetBand.upTo)
      const needed = minScoreForRank(boundaryRank, sortedDesc)
      if (needed !== Infinity) {
        toNextGrade = {
          targetGrade: grade - 1,
          boundaryRank,
          neededScore: needed,
          delta: Math.max(0, needed - score),
          feasible: needed <= 100,
        }
      }
    }
  }

  return { score, achievement, rank, tied, grade, toNextRank, toNextGrade }
}

/**
 * 반 전체에서 "몇 점만 더 받으면 등급이 오르는지" 일괄 계산(각 학생을 나머지 고정으로 독립 평가).
 * @returns Array<{student, score, grade, targetGrade, delta, neededScore, feasible}> — delta 오름차순
 */
export function gradeUpCandidates({ cohortStudents, baseScores, weights, total, settings, topN = 30 }) {
  const system = settings?.gradeSystem ?? 5
  const out = []
  for (let i = 0; i < cohortStudents.length; i++) {
    const score = baseScores[i]
    if (score === null || score === undefined) continue
    const others = baseScores.filter((_, j) => j !== i)
    const sim = simulate({ items: cohortStudents[i].items, weights, otherScores: others, total, settings: { ...settings, gradeSystem: system } })
    if (!sim.grade || sim.grade <= 1 || !sim.toNextGrade) continue
    out.push({
      student: cohortStudents[i],
      score,
      grade: sim.grade,
      targetGrade: sim.toNextGrade.targetGrade,
      delta: sim.toNextGrade.delta,
      neededScore: sim.toNextGrade.neededScore,
      feasible: sim.toNextGrade.feasible,
    })
  }
  return out.filter((r) => r.feasible).sort((a, b) => a.delta - b.delta).slice(0, topN)
}
