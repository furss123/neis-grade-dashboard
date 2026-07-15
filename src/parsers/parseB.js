// B: 정기시험 학급별 일람표 — 학생(행) × 과목(열) 원점수.
// 과목 컬럼은 회차마다 개수가 다를 수 있어(1차 6과목·2차 7과목) 헤더에서 동적 인식.
import { cell, cellStr, num, findRow } from './workbook.js'
import { parseSubjectHeader, extractMaxScore } from './meta.js'
import { subjectKey } from './model.js'

const noSpace = (s) => String(s ?? '').replace(/\s+/g, '')

export function parseB(grid) {
  const warnings = []

  // 헤더 행: '번호' + '성명' 포함
  const headerRow = findRow(grid, (s) => s.some((x) => noSpace(x) === '번호') && s.some((x) => noSpace(x) === '성명'))
  if (headerRow < 0) throw new Error('B: 헤더(번호/성명) 행을 찾지 못함')

  const hs = (grid[headerRow] || []).map((x) => noSpace(x))
  const nameCol = hs.findIndex((x) => x === '성명')
  const sumCol = hs.findIndex((x) => x === '합계')
  const avgCol = hs.findIndex((x) => x === '평균')
  const lastSubjectCol = (sumCol >= 0 ? sumCol : hs.length) - 1

  // 과목 컬럼: 성명 다음 ~ 합계 이전, 과목명(단위수) 패턴에 맞는 컬럼
  const subjects = []
  for (let c = nameCol + 1; c <= lastSubjectCol; c++) {
    const parsed = parseSubjectHeader(cellStr(grid, headerRow, c))
    if (parsed) {
      const maxScore = extractMaxScore(cellStr(grid, headerRow + 1, c))
      subjects.push({ key: subjectKey(parsed.name), name: parsed.name, credit: parsed.credit, area: parsed.area, col: c, maxScore: maxScore ?? 100 })
    }
  }
  if (!subjects.length) warnings.push('B: 과목 컬럼을 찾지 못함')

  // 만점 행이 있으면(다음 행 첫 과목셀이 '만점') 데이터 시작을 +2, 아니면 +1
  const maxRowExists = /만점/.test(cellStr(grid, headerRow + 1, subjects[0]?.col ?? nameCol + 1))
  const dataStart = headerRow + (maxRowExists ? 2 : 1)

  const FOOTER = new Set(['응시생수', '총점', '평균', '학과응시생수', '학과총점', '학과평균'])
  const students = []
  const footer = {}
  for (let r = dataStart; r < grid.length; r++) {
    const c0 = noSpace(cellStr(grid, r, 0))
    if (c0 === '') continue
    if (FOOTER.has(c0)) {
      const vals = {}
      for (const s of subjects) vals[s.key] = num(cell(grid, r, s.col))
      footer[c0] = { bySubject: vals, sum: num(cell(grid, r, sumCol)), avg: num(cell(grid, r, avgCol)) }
      continue
    }
    const no = num(cell(grid, r, 0))
    if (no === null) continue // 번호가 숫자가 아니면 데이터 아님(꼬리 문구 등)
    const scores = {}
    for (const s of subjects) scores[s.key] = num(cell(grid, r, s.col))
    students.push({
      no,
      studentId: cellStr(grid, r, 1) || null,
      name: cellStr(grid, r, nameCol),
      scores,
      sum: sumCol >= 0 ? num(cell(grid, r, sumCol)) : null,
      avg: avgCol >= 0 ? num(cell(grid, r, avgCol)) : null,
    })
  }
  if (!students.length) warnings.push('B: 학생 행을 찾지 못함')

  return { data: { subjects, students, footer }, warnings }
}
