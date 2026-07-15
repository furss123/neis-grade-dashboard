// C: 학기말 성적 종합일람표 — 학생 1명 = 5행 블록.
// 블록 행: 합계(원점수) / 성취도 / 석차등급 / 석차 / 수강자수. 번호·성명은 합계 행에만 존재.
import { cell, cellStr, num, findRow } from './workbook.js'
import { parseSubjectHeader, parseScoreWithRounded, parseAchievementDistribution, parseRankWithTies } from './meta.js'
import { subjectKey } from './model.js'

const noSpace = (s) => String(s ?? '').replace(/\s+/g, '')

export function parseC(grid) {
  const warnings = []

  const headerRow = findRow(grid, (s) => noSpace(s[0]) === '번호' && noSpace(s[2]) === '교과목')
  if (headerRow < 0) throw new Error('C: 헤더(번호/교과목) 행을 찾지 못함')

  // 과목 컬럼(3열부터)
  const subjects = []
  const hrow = grid[headerRow] || []
  for (let c = 3; c < hrow.length; c++) {
    const parsed = parseSubjectHeader(cellStr(grid, headerRow, c))
    if (parsed) subjects.push({ key: subjectKey(parsed.name), name: parsed.name, credit: parsed.credit, area: parsed.area, col: c })
  }
  if (!subjects.length) warnings.push('C: 과목 컬럼을 찾지 못함')

  // 과목평균 / 성취도별 분포비율 행
  const avgRow = findRow(grid, (s) => noSpace(s[0]) === '과목평균')
  const distRow = findRow(grid, (s) => noSpace(s[0]) === '성취도별분포비율')
  for (const s of subjects) {
    s.avg = avgRow >= 0 ? num(cell(grid, avgRow, s.col)) : null
    s.distribution = distRow >= 0 ? parseAchievementDistribution(cellStr(grid, distRow, s.col)) : null
  }

  const LABELS = {
    '합계(원점수)': 'sum',
    성취도: 'achievement',
    석차등급: 'rankGrade',
    석차: 'rank',
    수강자수: 'enrolled',
  }

  const students = []
  let cur = null
  const dataStart = Math.max(avgRow, distRow, headerRow) + 1
  for (let r = dataStart; r < grid.length; r++) {
    const label = noSpace(cellStr(grid, r, 2))
    const field = LABELS[label]
    if (!field) continue

    if (field === 'sum') {
      // 새 학생 블록 시작
      const no = num(cell(grid, r, 0))
      const name = cellStr(grid, r, 1)
      if (no === null && !name) continue
      cur = { no, name, subjects: {} }
      students.push(cur)
      for (const s of subjects) {
        const parsed = parseScoreWithRounded(cellStr(grid, r, s.col))
        cur.subjects[s.key] = { rawSum: parsed.raw, score: parsed.rounded, achievement: null, rankGrade: null, rank: null, tied: null, enrolled: null }
      }
      continue
    }
    if (!cur) continue
    for (const s of subjects) {
      const raw = cellStr(grid, r, s.col)
      const slot = cur.subjects[s.key]
      if (!slot) continue
      if (field === 'achievement') slot.achievement = raw || null
      else if (field === 'rankGrade') slot.rankGrade = num(cell(grid, r, s.col))
      else if (field === 'rank') { const rt = parseRankWithTies(raw); slot.rank = rt.rank; slot.tied = rt.tied }
      else if (field === 'enrolled') slot.enrolled = num(cell(grid, r, s.col))
    }
  }
  if (!students.length) warnings.push('C: 학생 블록을 찾지 못함')

  return { data: { subjects, students }, warnings }
}
