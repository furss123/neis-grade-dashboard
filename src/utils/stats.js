// 순수 통계 함수 — 숫자 배열만 다루며 도메인(성적) 개념을 모른다. 단위 테스트 용이.

/** null/undefined/NaN 제거한 숫자 배열. */
export function clean(values) {
  const out = []
  for (const v of values) {
    if (v === null || v === undefined) continue
    const n = typeof v === 'number' ? v : Number(v)
    if (!Number.isNaN(n)) out.push(n)
  }
  return out
}

export function sum(values) {
  return clean(values).reduce((a, b) => a + b, 0)
}

export function mean(values) {
  const xs = clean(values)
  return xs.length ? sum(xs) / xs.length : null
}

/**
 * 표준편차. mode='population'(기본, N으로 나눔) | 'sample'(N-1).
 * 한 반·한 과목처럼 코호트 전체를 가진 경우 모표준편차가 적절.
 */
export function stdev(values, mode = 'population') {
  const xs = clean(values)
  const n = xs.length
  if (n === 0) return null
  if (n === 1) return 0
  const m = mean(xs)
  const ss = xs.reduce((a, x) => a + (x - m) * (x - m), 0)
  const denom = mode === 'sample' ? n - 1 : n
  return Math.sqrt(ss / denom)
}

export function min(values) {
  const xs = clean(values)
  return xs.length ? Math.min(...xs) : null
}

export function max(values) {
  const xs = clean(values)
  return xs.length ? Math.max(...xs) : null
}

export function median(values) {
  const xs = clean(values).sort((a, b) => a - b)
  const n = xs.length
  if (!n) return null
  const mid = Math.floor(n / 2)
  return n % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2
}

/** 선형보간 분위수(q: 0~1). */
export function quantile(values, q) {
  const xs = clean(values).sort((a, b) => a - b)
  const n = xs.length
  if (!n) return null
  if (n === 1) return xs[0]
  const pos = (n - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  if (lo === hi) return xs[lo]
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo)
}

/** Z-score. std=0이면 0. */
export function zScore(value, m, sd) {
  if (value === null || value === undefined || m === null || sd === null) return null
  if (sd === 0) return 0
  return (value - m) / sd
}

/** 배열 전체의 Z-score 배열(원소 순서 유지, null 유지). */
export function zScores(values, mode = 'population') {
  const m = mean(values)
  const sd = stdev(values, mode)
  return values.map((v) => (v === null || v === undefined ? null : zScore(v, m, sd)))
}

/**
 * 백분위(값이 상위 몇 %인지). higherIsBetter=true면 큰 값이 상위.
 * 반환: 0~100 (상위 0% = 최상위). "상위 백분위" 관점.
 */
export function percentileRankTop(value, values, higherIsBetter = true) {
  const xs = clean(values)
  if (!xs.length || value === null || value === undefined) return null
  const better = xs.filter((x) => (higherIsBetter ? x > value : x < value)).length
  return (better / xs.length) * 100
}

/**
 * 표준경쟁순위(석차). 동점자는 같은 순위, 다음 순위는 건너뜀([90,90,80]→[1,1,3]).
 * @returns Array<{rank:number, tied:number}|null> 입력 인덱스 순서 유지
 */
export function competitionRanks(values, higherIsBetter = true) {
  const idx = values
    .map((v, i) => ({ v: v === undefined ? null : v, i }))
    .filter((o) => o.v !== null && !Number.isNaN(Number(o.v)))
    .map((o) => ({ v: Number(o.v), i: o.i }))
  idx.sort((a, b) => (higherIsBetter ? b.v - a.v : a.v - b.v))
  const result = new Array(values.length).fill(null)
  let i = 0
  while (i < idx.length) {
    let j = i
    while (j < idx.length && idx[j].v === idx[i].v) j++
    const rank = i + 1
    const tied = j - i
    for (let k = i; k < j; k++) result[idx[k].i] = { rank, tied }
    i = j
  }
  return result
}

/**
 * 히스토그램. 기본 0~100을 binSize(기본 10)로 분할, 마지막 구간은 max 포함.
 * @returns Array<{lo,hi,count,label}>
 */
export function histogram(values, { min: lo0 = 0, max: hi0 = 100, binSize = 10 } = {}) {
  const xs = clean(values)
  const bins = []
  for (let lo = lo0; lo < hi0; lo += binSize) {
    const hi = Math.min(lo + binSize, hi0)
    const isLast = hi >= hi0
    bins.push({ lo, hi, count: 0, label: `${lo}–${hi}`, isLast })
  }
  for (const x of xs) {
    let placed = false
    for (const b of bins) {
      if (b.isLast ? x >= b.lo && x <= b.hi : x >= b.lo && x < b.hi) {
        b.count++
        placed = true
        break
      }
    }
    if (!placed && bins.length) {
      // 범위 밖(음수/초과)은 가까운 끝 구간에
      if (x < lo0) bins[0].count++
      else bins[bins.length - 1].count++
    }
  }
  return bins
}

/** 기술통계 묶음. */
export function describe(values) {
  const xs = clean(values)
  return {
    count: xs.length,
    mean: mean(xs),
    stdev: stdev(xs),
    min: min(xs),
    max: max(xs),
    median: median(xs),
  }
}
