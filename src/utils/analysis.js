// 공통 분석 로직 — 미이수 판정, Z-score 비교, 조기경보, 동석차 그룹핑, 성취도 산정.
// 정규화 모델(../parsers/model.js) 위에서 동작하며, 순수 통계는 ./stats.js에 위임.
import * as S from './stats.js'

/**
 * 사용자 조정 가능한 기준값(설정 화면에서 변경). 학교별 실제 기준과 다를 수 있음.
 */
export const DEFAULT_THRESHOLDS = {
  incompleteCut: 0.4, // 학업성취율(원점수/만점) 40% 미만 → 미이수 위험
  dropThreshold: 20, // 직전 회차 대비 하락 임계(점)
  warnEGradeCount: 2, // E등급 N과목 이상 → 조기경보
  achievementCuts: { A: 90, B: 80, C: 70, D: 60 }, // 미만은 E
}

/**
 * 항목 점수 + 반영비율 → 원점수. 원점수 = Σ(항목점수 × 반영비율).
 * D 파일 나이스 합계와 300/300 일치 검증된 공식. E(원점수 없음)·시뮬레이터에서 사용.
 * @param {{round1?:number|null, round2?:number|null, perf?:Array<{name:string,score:number|null}>}} rec
 * @param {{round1?:number|null, round2?:number|null, perf?:Array<{name:string,weight:number}>}} weights
 * @returns {number|null}
 */
export function computeWeightedScore(rec, weights) {
  if (!rec || !weights) return null
  let total = 0
  let used = false
  if (rec.round1 != null && weights.round1) { total += rec.round1 * weights.round1; used = true }
  if (rec.round2 != null && weights.round2) { total += rec.round2 * weights.round2; used = true }
  const perfWeights = weights.perf || []
  const perf = rec.perf || []
  for (let i = 0; i < perf.length; i++) {
    // 이름으로 매칭, 없으면 순서로 매칭
    const w = perfWeights.find((p) => p.name === perf[i].name)?.weight ?? perfWeights[i]?.weight ?? 0
    if (perf[i].score != null && w) { total += perf[i].score * w; used = true }
  }
  return used ? total : null
}

/** 학업성취율 = 원점수 / 만점 (0~1). */
export function achievementRate(score, maxScore = 100) {
  if (score === null || score === undefined || !maxScore) return null
  return score / maxScore
}

/**
 * 미이수(최소 성취수준 미도달) 판정.
 * 성취도 라벨이 '미도달'이거나 학업성취율이 컷 미만이면 true.
 */
export function isIncomplete(score, maxScore = 100, cutRatio = DEFAULT_THRESHOLDS.incompleteCut, achievementLabel = null) {
  if (achievementLabel && /미도달/.test(achievementLabel)) return true
  const rate = achievementRate(score, maxScore)
  if (rate === null) return false
  return rate < cutRatio
}

/**
 * 원점수 → 성취도(A~E). 성취기준 컷은 과목별로 다를 수 있어 인자로 조정 가능.
 */
export function classifyAchievement(score, cuts = DEFAULT_THRESHOLDS.achievementCuts) {
  if (score === null || score === undefined) return null
  if (score >= cuts.A) return 'A'
  if (score >= cuts.B) return 'B'
  if (score >= cuts.C) return 'C'
  if (score >= cuts.D) return 'D'
  return 'E'
}

/** 성취도 라벨 정규화(E/미도달 등 경계 판단용). */
export function isFailingAchievement(label) {
  return label === 'E' || /미도달/.test(String(label ?? ''))
}

/**
 * 한 과목(코호트) 점수 배열의 통계 묶음 + 분포/상하위.
 * @param {number[]} scores
 * @param {object} opts { maxScore, topN, histBin }
 */
export function subjectStats(scores, { maxScore = 100, topN = 5, histBin = 10 } = {}) {
  const d = S.describe(scores)
  return {
    ...d,
    maxScore,
    distribution: S.histogram(scores, { min: 0, max: maxScore, binSize: histBin }),
  }
}

/**
 * 학생 목록에서 특정 과목 점수를 뽑아 통계 + 각 학생 z-score/순위 부여.
 * getScore(student) → number|null.
 * @returns {{ stats, rows: Array<{student, score, z, rank, tied, percentileTop}> }}
 */
export function analyzeSubject(students, getScore, { maxScore = 100, higherIsBetter = true, topN = 5, histBin = 10 } = {}) {
  const scores = students.map(getScore)
  const stats = subjectStats(scores, { maxScore, topN, histBin })
  const zs = S.zScores(scores)
  const ranks = S.competitionRanks(scores, higherIsBetter)
  const rows = students.map((student, i) => ({
    student,
    score: scores[i],
    z: zs[i],
    rank: ranks[i]?.rank ?? null,
    tied: ranks[i]?.tied ?? null,
    percentileTop: S.percentileRankTop(scores[i], scores, higherIsBetter),
  }))
  const ordered = [...rows].filter((r) => r.score !== null && r.score !== undefined).sort((a, b) => (higherIsBetter ? b.score - a.score : a.score - b.score))
  return {
    stats,
    rows,
    top: ordered.slice(0, topN),
    bottom: ordered.slice(-topN).reverse(),
  }
}

/**
 * 직전 대비 급락 감지. prev/curr는 {subjectKey: score} 맵.
 * @returns Array<{subjectKey, prev, curr, delta}> (하락폭 >= threshold)
 */
export function detectDrops(prev, curr, threshold = DEFAULT_THRESHOLDS.dropThreshold) {
  const out = []
  if (!prev || !curr) return out
  for (const key of Object.keys(curr)) {
    const p = prev[key]
    const c = curr[key]
    if (p === null || p === undefined || c === null || c === undefined) continue
    const delta = c - p
    if (delta <= -threshold) out.push({ subjectKey: key, prev: p, curr: c, delta })
  }
  return out
}

/**
 * 조기경보 판정(학기말). subjectsAchievement: {subjectKey: 성취도라벨}.
 * drops: detectDrops 결과(선택). thresholds로 임계 조정.
 * @returns {{ warn:boolean, reasons:string[], eGradeCount:number, drops:Array }}
 */
export function earlyWarning({ subjectsAchievement = {}, drops = [], thresholds = DEFAULT_THRESHOLDS }) {
  const eGradeSubjects = Object.entries(subjectsAchievement)
    .filter(([, label]) => isFailingAchievement(label))
    .map(([key]) => key)
  const reasons = []
  if (eGradeSubjects.length >= thresholds.warnEGradeCount) {
    reasons.push(`E등급 이상 ${eGradeSubjects.length}과목 (${eGradeSubjects.join(', ')})`)
  }
  if (drops.length) {
    reasons.push(`급락 ${drops.length}과목 (${drops.map((d) => `${d.subjectKey} ${d.delta.toFixed(1)}`).join(', ')})`)
  }
  return { warn: reasons.length > 0, reasons, eGradeCount: eGradeSubjects.length, drops }
}

/**
 * 동석차 그룹핑. students에서 (과목별) 석차가 같은 학생을 묶음.
 * getRank(student) → number|null. tied만(2명 이상) 반환.
 * @returns Array<{rank, members: student[]}>
 */
export function tiedRankGroups(students, getRank) {
  const byRank = new Map()
  for (const s of students) {
    const r = getRank(s)
    if (r === null || r === undefined) continue
    if (!byRank.has(r)) byRank.set(r, [])
    byRank.get(r).push(s)
  }
  return [...byRank.entries()]
    .filter(([, members]) => members.length >= 2)
    .sort((a, b) => a[0] - b[0])
    .map(([rank, members]) => ({ rank, members }))
}

/**
 * 지필(정기고사) vs 수행 괴리. 두 점수(각 0~100 환산 가정) 차이의 절대값이 gap 이상이면 하이라이트.
 * @returns {{ exam, perf, diff, flagged }}
 */
export function examVsPerfGap(examScore, perfScore, gap = 20) {
  if (examScore === null || perfScore === null || examScore === undefined || perfScore === undefined) {
    return { exam: examScore ?? null, perf: perfScore ?? null, diff: null, flagged: false }
  }
  const diff = examScore - perfScore
  return { exam: examScore, perf: perfScore, diff, flagged: Math.abs(diff) >= gap }
}

/**
 * 석차등급 경계 근접 판정. 등급 경계 백분위(cuts)에서 margin(%) 이내면 경계 학생.
 * percentileTop: 상위 백분위(0=최상위). boundaries: 등급 상한 누적%(5등급: [10,34,66,90]).
 */
export function isGradeBoundary(percentileTop, boundaries, marginPct = 3) {
  if (percentileTop === null || percentileTop === undefined) return false
  return boundaries.some((b) => Math.abs(percentileTop - b) <= marginPct)
}
