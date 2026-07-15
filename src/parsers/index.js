// 파싱 오케스트레이터: 업로드 파일 → 판별 → 메타 추출 → 타입별 정규화.
import { readGrid, headText, fullText } from './workbook.js'
import { detectFileType, FILE_TYPE_LABELS } from './detect.js'
import * as M from './meta.js'
import { parseA } from './parseA.js'
import { parseB } from './parseB.js'
import { parseC } from './parseC.js'
import { parseD } from './parseD.js'
import { parseE } from './parseE.js'

export const FILE_TYPES = ['A', 'B', 'C', 'D', 'E']
export { detectFileType, FILE_TYPE_LABELS }

const PARSERS = { A: parseA, B: parseB, C: parseC, D: parseD, E: parseE }

/**
 * 공통 메타 추출. examRound는 회차 개념이 있는 A·B에만 적용(D·E 헤더의 "1차시험" 오탐 방지).
 */
function extractMeta(grid, type) {
  const head = headText(grid, 10)
  const full = fullText(grid)
  return {
    school: M.extractSchool(full),
    year: M.extractYear(head),
    semester: M.extractSemester(head),
    grade: M.extractGrade(head),
    klass: M.extractClass(head),
    examRound: type === 'A' || type === 'B' ? M.extractExamRound(head) : null,
    teachers: M.extractTeachers(head),
  }
}

/**
 * 엑셀 ArrayBuffer → 정규화 결과.
 * @param {ArrayBuffer} arrayBuffer
 * @param {string} fileName
 * @returns {import('./model.js').ParsedFile & {recognized:boolean, typeLabel:string}}
 */
export function parseArrayBuffer(arrayBuffer, fileName = '') {
  const { grid } = readGrid(arrayBuffer)
  const type = detectFileType(grid)
  if (!type) {
    return { type: null, recognized: false, typeLabel: '인식 불가 – 분석 제외', fileName, meta: null, data: null, warnings: ['판별 실패: 5종 제목 문구와 일치하지 않음'] }
  }
  const meta = extractMeta(grid, type)
  let parsed
  try {
    parsed = PARSERS[type](grid)
  } catch (err) {
    return { type, recognized: false, typeLabel: FILE_TYPE_LABELS[type], fileName, meta, data: null, warnings: [`파싱 오류: ${err.message}`] }
  }
  return { type, recognized: true, typeLabel: FILE_TYPE_LABELS[type], fileName, meta, data: parsed.data, warnings: parsed.warnings || [] }
}

/**
 * 브라우저 File → 정규화 결과(비동기).
 * @param {File} file
 */
export async function parseFile(file) {
  const buf = await file.arrayBuffer()
  return parseArrayBuffer(buf, file.name)
}
