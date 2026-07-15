// E: [과목] 정기시험/수행평가 성적 일람표(받은점수기준) — 강의실마다 헤더 블록 반복.
// 성취도·석차 없음. 합계는 '받은점수'의 단순 합(가중 아님) → 원점수는 반영비율로 별도 산출(3·5단계).
import { cell, cellStr, num, findRow } from './workbook.js'
import { parseSubjectHeader, parseWeightedItem, extractClass } from './meta.js'
import { subjectKey } from './model.js'

const noSpace = (s) => String(s ?? '').replace(/\s+/g, '')

export function parseE(grid) {
  const warnings = []

  // 과목명: 제목 행(정기시험/수행평가 성적 일람표)에서 추출
  const titleRow = findRow(grid, (s) => s.some((x) => /정기시험\s*\/\s*수행평가\s*성적\s*일람표/.test(String(x))))
  let subject = null
  if (titleRow >= 0) {
    const titleCell = (grid[titleRow] || []).map(String).find((x) => /성적\s*일람표/.test(x)) || ''
    const parsed = parseSubjectHeader(titleCell)
    if (parsed) subject = { key: subjectKey(parsed.name), name: parsed.name, credit: parsed.credit, area: parsed.area }
  }
  if (!subject) warnings.push('E: 과목명을 추출하지 못함')

  // 첫 상세헤더(명칭) 블록에서 컬럼 레이아웃 파악
  const detailRow0 = findRow(grid, (s) => noSpace(s[0]).includes('명칭'))
  if (detailRow0 < 0) throw new Error('E: 상세헤더 행(명칭)을 찾지 못함')
  const methodRow0 = detailRow0 - 1

  const layout = { round1: null, round2: null, perf: [], sum: null }
  const drow = grid[detailRow0] || []
  for (let c = 1; c < drow.length; c++) {
    const wi = parseWeightedItem(cellStr(grid, detailRow0, c))
    if (!wi) continue
    if (/1차/.test(wi.name)) { layout.round1 = { col: c, weight: wi.weight } }
    else if (/2차/.test(wi.name)) { layout.round2 = { col: c, weight: wi.weight } }
    else layout.perf.push({ name: wi.name, weight: wi.weight, col: c })
  }
  // 합계 컬럼: 평가방법 행에서 '합계'
  const mrow = grid[methodRow0] || []
  for (let c = 1; c < mrow.length; c++) {
    if (noSpace(mrow[c]) === '합계') { layout.sum = c; break }
  }

  const rooms = new Map() // roomLabel → { room, students:[] }
  let curRoom = null
  const students = []

  for (let r = 0; r < grid.length; r++) {
    const c0 = cellStr(grid, r, 0)
    if (!c0) continue

    // 강의실/반 헤더 행
    if (/(강의실|반)\s*$/.test(c0) || /\d+\s*(강의실|반)/.test(c0)) {
      const cls = extractClass(c0)
      if (cls) {
        const label = c0
        curRoom = { room: cls, label, students: [] }
        rooms.set(label, curRoom)
        continue
      }
    }
    // 데이터 행: "반/번호" 형태
    const m = c0.match(/^(\d+)\s*\/\s*(\d+)$/)
    if (!m) continue
    const cls = Number(m[1])
    const no = Number(m[2])
    const name = cellStr(grid, r, 1)
    const perf = layout.perf.map((p) => ({ name: p.name, score: num(cell(grid, r, p.col)) }))
    const rec = {
      room: curRoom ? curRoom.room : (cls ? { num: cls, kind: '강의실' } : null),
      cls,
      no,
      name,
      round1: layout.round1 ? num(cell(grid, r, layout.round1.col)) : null,
      round2: layout.round2 ? num(cell(grid, r, layout.round2.col)) : null,
      perf,
      rawSum: layout.sum != null ? num(cell(grid, r, layout.sum)) : null,
    }
    students.push(rec)
    if (curRoom) curRoom.students.push(rec)
  }
  if (!students.length) warnings.push('E: 학생 행을 찾지 못함')

  // 반영비율(수행항목 + 1·2차)을 과목 레벨로 노출(원점수 산출용)
  const weights = {
    round1: layout.round1?.weight ?? null,
    round2: layout.round2?.weight ?? null,
    perf: layout.perf.map((p) => ({ name: p.name, weight: p.weight })),
  }

  return { data: { subject, weights, students, rooms: [...rooms.values()].map((r) => ({ room: r.room, label: r.label, count: r.students.length })) }, warnings }
}
