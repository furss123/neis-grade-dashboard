// 파일 유형(A~E) 판별. 나이스가 공통 고정 출력하는 '제목 문구'만 사용하고,
// 과목명·학교명 등 가변 값은 판별에 쓰지 않는다.
import { headText } from './workbook.js'

/**
 * @param {Array<Array<any>>} grid
 * @returns {'A'|'B'|'C'|'D'|'E'|null}
 */
export function detectFileType(grid) {
  const head = headText(grid, 10)

  // D·E는 둘 다 "(받은점수기준)". 더 구체적인 D를 먼저 판별.
  if (/전과목\s*성적\s*일람표/.test(head) && /받은점수기준/.test(head)) return 'D'
  if (/정기시험\s*\/\s*수행평가\s*성적\s*일람표/.test(head) && /받은점수기준/.test(head)) return 'E'

  if (/학기말\s*성적\s*종합일람표/.test(head)) return 'C'
  if (/정기시험\s*교과목별\s*일람표/.test(head)) return 'A'
  if (/정기시험\s*학급별\s*일람표/.test(head)) return 'B'

  return null
}

export const FILE_TYPE_LABELS = {
  A: '정기시험 교과목별 일람표',
  B: '정기시험 학급별 일람표',
  C: '학기말 성적 종합일람표',
  D: '전과목 성적 일람표(받은점수기준)',
  E: '과목 정기시험/수행평가 성적 일람표(받은점수기준)',
}
