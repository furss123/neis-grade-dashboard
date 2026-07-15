// 엑셀 → 문자열/값 그리드 변환 + 셀 접근 헬퍼.
// 나이스 파일은 병합셀(merges)이 없고, 연속 행에서 번호/성명이 빈 칸으로 남으므로
// 파서 단계에서 carry-forward로 채운다.
import * as XLSX from 'xlsx'

/**
 * ArrayBuffer(엑셀) → 첫 시트의 2차원 그리드(raw 값 유지, 빈 셀은 null).
 * @param {ArrayBuffer} arrayBuffer
 * @returns {{ sheetName: string, grid: Array<Array<string|number|null>> }}
 */
export function readGrid(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' })
  const sheetName = wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const grid = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  })
  return { sheetName, grid }
}

/** 셀 원본 값(없으면 null). */
export function cell(grid, r, c) {
  const row = grid[r]
  if (!row) return null
  const v = row[c]
  return v === undefined ? null : v
}

/** 값 → 공백 정규화 문자열. null/undefined는 ''. */
export function str(v) {
  if (v === null || v === undefined) return ''
  return String(v).replace(/\s+/g, ' ').trim()
}

/** 셀 → 정규화 문자열. */
export function cellStr(grid, r, c) {
  return str(cell(grid, r, c))
}

/** 숫자 파싱(콤마/공백 제거). 실패 시 null. */
export function num(v) {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') return Number.isNaN(v) ? null : v
  const s = String(v).replace(/[,\s]/g, '')
  if (s === '') return null
  const n = Number(s)
  return Number.isNaN(n) ? null : n
}

/**
 * 상단 maxRows 행의 모든 문자열 셀을 하나의 텍스트로 병합(판별/메타 추출용).
 * @param {Array<Array<any>>} grid
 * @param {number} maxRows
 */
export function headText(grid, maxRows = 8) {
  const parts = []
  const limit = Math.min(grid.length, maxRows)
  for (let r = 0; r < limit; r++) {
    const row = grid[r] || []
    for (const v of row) {
      const s = str(v)
      if (s) parts.push(s)
    }
  }
  return parts.join(' │ ')
}

/** 그리드 전체의 문자열 셀 병합(학교명 등 위치가 불확실한 값 스캔용). */
export function fullText(grid) {
  const parts = []
  for (const row of grid) {
    if (!row) continue
    for (const v of row) {
      const s = str(v)
      if (s) parts.push(s)
    }
  }
  return parts.join(' │ ')
}

/**
 * 조건을 만족하는 첫 행 인덱스.
 * @param {Array<Array<any>>} grid
 * @param {(rowStrs: string[], r: number) => boolean} pred
 */
export function findRow(grid, pred) {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r] || []
    const strs = row.map(str)
    if (pred(strs, r)) return r
  }
  return -1
}
