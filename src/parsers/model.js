// 내부 표준 데이터 모델 정의(JSDoc 타입) — 모든 파서는 이 모델로 정규화한다.
// 탭/통계/시뮬레이터는 원본 파일 구조가 아니라 이 모델만 바라본다.

/**
 * @typedef {Object} FileMeta
 * @property {string|null} school   학교명
 * @property {number|null} year     학년도
 * @property {number|null} semester 학기
 * @property {number|null} grade    학년
 * @property {{num:number,kind:'반'|'강의실'}|null} klass 반/강의실
 * @property {number|null} examRound 회차(A·B 전용, 1|2)
 * @property {string[]} teachers    담당/담임 교사
 */

/**
 * @typedef {Object} SubjectRef 과목 식별 정보
 * @property {string} key      매칭 키(과목명)
 * @property {string} name     과목명 예:'공통국어1'
 * @property {number|null} credit 단위수
 * @property {string|null} area 교과영역 예:'사회(역사/도덕포함)'
 */

/**
 * @typedef {Object} ParsedFile
 * @property {'A'|'B'|'C'|'D'|'E'} type
 * @property {FileMeta} meta
 * @property {string} fileName
 * @property {Object} data  타입별 페이로드(각 parseX 참고)
 * @property {string[]} warnings 파싱 중 감지된 예외(결시/컬럼 이상 등)
 */

/** 과목명 → 매칭 키(현재는 과목명 그대로). 학교·학년 내 유일하다고 가정. */
export function subjectKey(name) {
  return String(name ?? '').trim()
}

/** (반, 번호, 성명) → 학생 매칭 키. 동명이인 방지. */
export function studentKey(klass, no, name) {
  return `${klass ?? ''}-${no ?? ''}-${String(name ?? '').trim()}`
}
