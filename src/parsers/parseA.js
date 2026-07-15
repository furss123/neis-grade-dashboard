// A: 정기시험 교과목별 일람표 — 번호(행) × 반(열) 원점수 매트릭스(성명 없음).
// 담당 교사가 맡은 한 과목을, 담당 전체 반에 대해 회차별로 출력한 표.
import { cell, cellStr, num, findRow } from './workbook.js'

const noSpace = (s) => String(s ?? '').replace(/\s+/g, '')

export function parseA(grid) {
  const warnings = []

  // 헤더 행: 첫 셀이 '반번호'
  const headerRow = findRow(grid, (s) => noSpace(s[0]) === '반번호')
  if (headerRow < 0) throw new Error('A: 헤더(반번호) 행을 찾지 못함')

  // 반(열) 목록: 헤더의 1열부터 숫자인 셀들
  const classes = []
  const hrow = grid[headerRow] || []
  for (let c = 1; c < hrow.length; c++) {
    const n = num(hrow[c])
    if (n !== null) classes.push({ classNo: n, col: c })
  }
  if (!classes.length) warnings.push('A: 반(열)을 찾지 못함')

  const FOOTER = new Set(['응시생수', '총점', '평균'])
  const rows = [] // 번호별 { no, scores:{classNo:score} }
  const footer = {}
  for (let r = headerRow + 1; r < grid.length; r++) {
    const c0 = noSpace(cellStr(grid, r, 0))
    if (c0 === '') continue
    if (FOOTER.has(c0)) {
      const vals = {}
      for (const cl of classes) vals[cl.classNo] = num(cell(grid, r, cl.col))
      footer[c0] = vals
      continue
    }
    const no = num(cell(grid, r, 0))
    if (no === null) continue
    const scores = {}
    for (const cl of classes) scores[cl.classNo] = num(cell(grid, r, cl.col))
    rows.push({ no, scores })
  }
  if (!rows.length) warnings.push('A: 데이터 행을 찾지 못함')

  return { data: { classes: classes.map((c) => c.classNo), rows, footer }, warnings }
}
