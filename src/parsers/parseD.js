// D: 전과목 성적 일람표(받은점수기준) — 과목 블록마다 가변 폭.
// 블록 = [1차시험, 2차시험, 수행항목 N개, 합계, 원점수, 성취도, 석차등급, 석차(동석차수), 수강자수].
// 수행항목 명칭·개수는 과목/학교마다 다르므로 상세헤더 행을 스캔해 동적 구성.
import { cell, cellStr, num, findRow } from './workbook.js'
import { parseSubjectHeader, parseWeightedItem, parseScoreWithRounded, parseRankWithTies } from './meta.js'
import { subjectKey } from './model.js'

const noSpace = (s) => String(s ?? '').replace(/\s+/g, '')

// 상세헤더 라벨 → 필드
const ANCHOR = {
  합계: 'sum',
  원점수: 'score',
  성취도: 'achievement',
  석차등급: 'rankGrade',
  '석차(동석차수)': 'rank',
  수강자수: 'enrolled',
}

export function parseD(grid) {
  const warnings = []

  const subjectRow = findRow(grid, (s) => noSpace(s[0]).startsWith('평가방법'))
  if (subjectRow < 0) throw new Error('D: 과목명 행(평가방법)을 찾지 못함')
  const detailRow = findRow(grid, (s) => noSpace(s[0]).includes('명칭'))
  if (detailRow < 0) throw new Error('D: 상세헤더 행(명칭)을 찾지 못함')
  const groupRow = subjectRow + 1

  // 블록 시작 컬럼 = 과목명(단위수)이 있는 컬럼
  const srow = grid[subjectRow] || []
  const starts = []
  for (let c = 1; c < srow.length; c++) {
    const parsed = parseSubjectHeader(cellStr(grid, subjectRow, c))
    if (parsed) starts.push({ col: c, ...parsed })
  }
  if (!starts.length) warnings.push('D: 과목 블록을 찾지 못함')

  const maxCol = Math.max(...grid.map((row) => (row ? row.length : 0)))
  const subjects = starts.map((st, i) => {
    const startCol = st.col
    const endCol = (i + 1 < starts.length ? starts[i + 1].col : maxCol) - 1
    const cols = { round1: null, round2: null, perf: [], sum: null, score: null, achievement: null, rankGrade: null, rank: null, enrolled: null }
    const weights = { exam: null, perf: null, round1: null, round2: null }

    for (let c = startCol; c <= endCol; c++) {
      const detail = cellStr(grid, detailRow, c)
      const key = noSpace(detail)
      if (ANCHOR[key]) { cols[ANCHOR[key]] = c; continue }
      const wi = parseWeightedItem(detail)
      if (wi) {
        if (/1차/.test(wi.name)) { cols.round1 = c; weights.round1 = wi.weight }
        else if (/2차/.test(wi.name)) { cols.round2 = c; weights.round2 = wi.weight }
        else cols.perf.push({ name: wi.name, weight: wi.weight, col: c })
      }
    }
    // 정기시험/수행평가 총 반영비율(그룹행)
    for (let c = startCol; c <= endCol; c++) {
      const gi = parseWeightedItem(cellStr(grid, groupRow, c))
      if (!gi) continue
      if (/정기시험/.test(gi.name)) weights.exam = gi.weight
      else if (/수행평가/.test(gi.name)) weights.perf = gi.weight
    }
    return { key: subjectKey(st.name), name: st.name, credit: st.credit, area: st.area, startCol, endCol, cols, weights }
  })

  // 학생 데이터
  const students = []
  for (let r = detailRow + 1; r < grid.length; r++) {
    const no = num(cell(grid, r, 0))
    const name = cellStr(grid, r, 1)
    if (no === null && !name) continue
    if (no === null) continue
    const rec = { no, name, subjects: {} }
    for (const subj of subjects) {
      const c = subj.cols
      const perf = c.perf.map((p) => ({ name: p.name, score: num(cell(grid, r, p.col)) }))
      const sumParsed = c.sum != null ? parseScoreWithRounded(cellStr(grid, r, c.sum)) : { raw: null }
      const scoreParsed = c.score != null ? parseScoreWithRounded(cellStr(grid, r, c.score)) : { raw: null }
      const rt = c.rank != null ? parseRankWithTies(cellStr(grid, r, c.rank)) : { rank: null, tied: null }
      rec.subjects[subj.key] = {
        round1: c.round1 != null ? num(cell(grid, r, c.round1)) : null,
        round2: c.round2 != null ? num(cell(grid, r, c.round2)) : null,
        perf,
        rawSum: sumParsed.raw,
        score: scoreParsed.raw != null ? scoreParsed.raw : sumParsed.rounded ?? null,
        achievement: c.achievement != null ? cellStr(grid, r, c.achievement) || null : null,
        rankGrade: c.rankGrade != null ? num(cell(grid, r, c.rankGrade)) : null,
        rank: rt.rank,
        tied: rt.tied,
        enrolled: c.enrolled != null ? num(cell(grid, r, c.enrolled)) : null,
      }
    }
    students.push(rec)
  }
  if (!students.length) warnings.push('D: 학생 행을 찾지 못함')

  return { data: { subjects, students }, warnings }
}
