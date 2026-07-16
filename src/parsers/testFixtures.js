// 테스트 전용: 나이스 5종 레이아웃을 재현한 합성 xlsx(ArrayBuffer) 생성기.
// 실제 학생 데이터를 저장소에 넣지 않고도 파서 회귀를 검증하기 위한 픽스처.
import * as XLSX from 'xlsx'

/** 2차원 배열(aoa) → xlsx ArrayBuffer */
export function aoaToArrayBuffer(aoa) {
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'sheet1')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
}

// A: 정기시험 교과목별 일람표 — 번호(행) × 반(열)
export function fixtureA() {
  return aoaToArrayBuffer([
    [null, null, null, null, null, '2026.07.15.'],
    [null, null, null, null, '정기시험 교과목별 일람표'],
    ['2026학년도 1학기 주간 1학년'],
    ['고사 : 1차시험 교과목 : 사회(역사/도덕포함):통합사회1(3) 만점 : 100.00', null, null, null, null, null, null, null, null, null, '교과담당교사 : 홍길동, 김철수'],
    ['반번호', 1, 2, 3],
    [1, 50.4, 60.1, 70.2],
    [2, 80.0, 90.0, 55.5],
    ['응시생수', '2 명', '2 명', '2 명'],
    ['총 점', 130.4, 150.1, 125.7],
    ['평 균', 65.2, 75.05, 62.85],
  ])
}

// B: 정기시험 학급별 일람표 — 학생(행) × 과목(열), 동적 컬럼
export function fixtureB({ round = 1, extraSubject = false } = {}) {
  const header = ['번호', '학번', '성명', '국어:공통국어1(4)', '수학:공통수학1(4)']
  const maxRow = [null, null, null, '만점:100', '만점:100']
  const s1 = [1, 'S1', '김가나', 80, 60]
  const s2 = [2, 'S2', '이다라', 40, 90]
  if (extraSubject) {
    header.push('기술·가정/정보:기술·가정(3)')
    maxRow.push('만점:100')
    s1.push(55)
    s2.push(70)
  }
  header.push('합 계', '평균')
  return aoaToArrayBuffer([
    [null, null, null, null, null, null, '2026.07.15.'],
    [null, null, null, null, null, null, '정기시험 학급별 일람표'],
    ['2026학년도 1학기 주간 일반계 1학년 4반'],
    [`고사 : ${round}차시험 담임교사 : (홍길동) 인`],
    header,
    maxRow,
    s1,
    s2,
    ['응시생수', null, null, '2 명', '2 명'],
    ['평 균', null, null, 60, 75],
  ])
}

// C: 학기말 성적 종합일람표 — 학생 1명 = 5행 블록
export function fixtureC() {
  const student = (no, name, s1, s2) => [
    [no, name, '합계(원점수)', s1.sum, s2.sum],
    [null, null, '성취도', s1.ach, s2.ach],
    [null, null, '석차등급', s1.grade, s2.grade],
    [null, null, '석차', s1.rank, s2.rank],
    [null, null, '수강자수', s1.enr, s2.enr],
  ]
  return aoaToArrayBuffer([
    [null, null, null, null, '2026.07.15.'],
    [null, null, null, null, '학기말 성적 종합일람표'],
    ['2026학년도 1학기 1학년 4반 담임교사 : (홍길동) 인'],
    ['번호', '성명', '교과목', '공통국어1(4)', '공통수학1(4)'],
    ['과목평균', null, null, 72.4, 68.2],
    ['성취도별 분포비율', null, null, 'A(20.0)B(30.0)C(30.0)D(15.0)E(5.0)', 'A(21.7)B(41.3)C(19.1)D(14.5)E(3.4)'],
    ...student(1, '김가나', { sum: '67.25(67)', ach: 'C', grade: 4, rank: 157, enr: 235 }, { sum: '84.22(84)', ach: 'A', grade: 1, rank: 23, enr: 235 }),
    ...student(2, '이다라', { sum: '35.77(36)', ach: 'E', grade: 5, rank: 229, enr: 235 }, { sum: '21.08(21)', ach: '미도달', grade: 5, rank: 231, enr: 235 }),
  ])
}

// D: 전과목 성적 일람표(받은점수기준) — 과목 블록 가변 폭. 1과목 최소 구성.
export function fixtureD() {
  return aoaToArrayBuffer([
    ['2026학년도 제1학기'],
    [null, null, null, null, null, null, '전과목 성적 일람표 (받은점수기준)'],
    ['1학년 4반'],
    ['평가방법(반영비율)', null, '공통국어1(4)'],
    [null, null, '정기시험(60.00%)', null, '수행평가(40.00%)'],
    ['명칭,영역 (반영비율) 번호,성명', null, '1차시험(30.00%)', '2차시험(30.00%)', '수행1(25.00%)', '수행2(15.00%)', '합계', '원점수', '성취도', '석차등급', '석차(동석차수)', '수강자수'],
    [1, '김가나', 60, 60, 100, 100, 76, 76, 'B', 3, 100, 235],
    [2, '이다라', 0, 10, 50, 40, 20.5, 21, 'E', 5, 230, 235],
  ])
}

// E: [과목] 정기시험/수행평가 성적 일람표(받은점수기준) — 강의실 반복 블록
export function fixtureE() {
  const room = (label, rows) => [
    [label, null, null, null, null, null, null, '교과담당교사 (홍길동,김철수) 인'],
    ['평가방법(반영비율)', null, '정기시험(60.00%)', null, '수행평가(40.00%)', null, null, '합계'],
    ['명칭,영역 (반영비율) 반/번호,성명', null, '1차시험(30.00%)', '2차시험(30.00%)', '수행1(25.00%)', '수행2(15.00%)'],
    ...rows,
  ]
  return aoaToArrayBuffer([
    ['2026학년도 제1학기'],
    [null, '통합사회1(3)과목 정기시험/수행평가 성적 일람표 (받은점수기준)'],
    ...room('1학년 1강의실', [
      ['1/1', '고경남', 50.4, 70.1, 95, 25, null, 240.5],
      ['1/2', '김래은', 73.6, 85.7, 100, 95, null, 354.3],
    ]),
    ...room('1학년 2강의실', [
      ['2/1', '박서준', 60, 60, 80, 80, null, 280],
    ]),
  ])
}

// 인식 불가 파일
export function fixtureUnknown() {
  return aoaToArrayBuffer([
    ['출결 현황'],
    ['번호', '성명', '결석', '지각'],
    [1, '김가나', 0, 1],
  ])
}
