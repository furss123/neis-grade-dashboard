// 석차 → 석차등급 산정(5등급제/9등급제). 시뮬레이터·경계학생 판정의 핵심.
// 2022 개정 교육과정: 2025학년도 고1부터 5등급제가 기본. 이전 학년은 9등급제 옵션.
// ⚠ 실제 등급컷은 학교/교육과정에 따라 다를 수 있어 "표준 기준 예상치"임.

// 등급별 누적 상한 비율(%). 5등급: 10/34/66/90/100, 9등급: 4/11/23/40/60/77/89/96/100.
export const GRADE_SYSTEMS = {
  5: [
    { grade: 1, upTo: 10 },
    { grade: 2, upTo: 34 },
    { grade: 3, upTo: 66 },
    { grade: 4, upTo: 90 },
    { grade: 5, upTo: 100 },
  ],
  9: [
    { grade: 1, upTo: 4 },
    { grade: 2, upTo: 11 },
    { grade: 3, upTo: 23 },
    { grade: 4, upTo: 40 },
    { grade: 5, upTo: 60 },
    { grade: 6, upTo: 77 },
    { grade: 7, upTo: 89 },
    { grade: 8, upTo: 96 },
    { grade: 9, upTo: 100 },
  ],
}

/**
 * 등급별 누적 인원수 = round(재적수 × 상한비율 / 100).
 * 나이스는 비율 비교가 아니라 '반올림한 누적 인원'으로 등급을 매긴다(실측 검증).
 * 예: N=235, 2등급 상한 34% → round(79.9)=80 → 80등까지 2등급.
 */
export function cumulativeCount(total, upTo) {
  return Math.round((total * upTo) / 100)
}

/** 석차백분율(참고용). 동석차는 그룹 하단 기준. */
export function cumulativeRatio(rank, total, tied = 1) {
  if (rank === null || rank === undefined || !total) return null
  return ((rank + (tied - 1)) / total) * 100
}

/**
 * 석차 → 석차등급. 동석차는 그룹 하단(석차+동석차수-1)을 기준 석차로 사용.
 * @param {number} rank 석차
 * @param {number} total 수강자수(재적수)
 * @param {{system?:5|9, tied?:number}} opts
 * @returns {number|null}
 */
export function rankToGrade(rank, total, { system = 5, tied = 1 } = {}) {
  if (rank === null || rank === undefined || !total) return null
  const bands = GRADE_SYSTEMS[system] || GRADE_SYSTEMS[5]
  const effRank = rank + (tied - 1) // 동석차 그룹 하단
  for (const b of bands) {
    if (effRank <= cumulativeCount(total, b.upTo)) return b.grade
  }
  return bands[bands.length - 1].grade
}

/**
 * 등급 경계까지 남은 인원. "한 등급 올리려면 몇 등 안에 들어야 하는지" 역산용.
 * @returns {{ current:number, nextGrade:number|null, ranksToNext:number|null }}
 */
export function distanceToNextGrade(rank, total, { system = 5, tied = 1 } = {}) {
  const current = rankToGrade(rank, total, { system, tied })
  if (current === null || current <= 1) return { current, nextGrade: null, ranksToNext: null }
  const bands = GRADE_SYSTEMS[system] || GRADE_SYSTEMS[5]
  const target = bands.find((b) => b.grade === current - 1)
  if (!target) return { current, nextGrade: null, ranksToNext: null }
  const maxRankForNext = cumulativeCount(total, target.upTo) // 그 등급이 되려면 이 석차 이내
  const ranksToNext = Math.max(0, rank - maxRankForNext)
  return { current, nextGrade: current - 1, ranksToNext }
}

/** 등급 경계 누적비율 배열(경계 근접 판정용). 5등급 → [10,34,66,90]. */
export function gradeBoundaries(system = 5) {
  const bands = GRADE_SYSTEMS[system] || GRADE_SYSTEMS[5]
  return bands.slice(0, -1).map((b) => b.upTo)
}
