// 파일 내부 텍스트에서 학교/학년/반/회차/과목/만점/교사/평가요소를 정규식으로 동적 추출.
// 특정 학교·과목 하드코딩 금지 — 어느 학교의 어느 과목 파일이든 동일 규칙 적용.

/** "남악고등학교" → { name } */
export function extractSchool(text) {
  const m = text.match(/([가-힣A-Za-z0-9·]+(?:초등학교|중학교|고등학교))/)
  return m ? m[1] : null
}

/** "2026학년도" → 2026 */
export function extractYear(text) {
  const m = text.match(/(\d{4})\s*학년도/)
  return m ? Number(m[1]) : null
}

/** "1학기" → 1 */
export function extractSemester(text) {
  const m = text.match(/제?\s*(\d)\s*학기/)
  return m ? Number(m[1]) : null
}

/** "1학년" → 1 (학년도의 4자리와 혼동 방지: 학년도 먼저 제거) */
export function extractGrade(text) {
  const cleaned = text.replace(/\d{4}\s*학년도/g, '')
  const m = cleaned.match(/(\d+)\s*학년/)
  return m ? Number(m[1]) : null
}

/** "4반" 또는 "1강의실" → { num, kind } */
export function extractClass(text) {
  const m = text.match(/(\d+)\s*(반|강의실)/)
  return m ? { num: Number(m[1]), kind: m[2] } : null
}

/** "고사 : 2차시험" → 2 */
export function extractExamRound(text) {
  const m = text.match(/(\d)\s*차\s*시험/)
  return m ? Number(m[1]) : null
}

/** "만점 : 100.00" → 100 */
export function extractMaxScore(text) {
  const m = text.match(/만점\s*[:：]?\s*([\d.]+)/)
  return m ? Number(m[1]) : null
}

/** "30 명" → 30 */
export function extractHeadcount(text) {
  const m = text.match(/(\d+)\s*명/)
  return m ? Number(m[1]) : null
}

/**
 * "교과담당교사 : 김효성, 조경숙" 또는 "담임교사 : (김효성) 인" 또는
 * "교과담당교사 (김효성,조경숙) 인" → ['김효성','조경숙']
 */
export function extractTeachers(text) {
  const m = text.match(/(?:교과담당교사|담임교사)\s*[:：]?\s*[(]?\s*([^)|│]+?)\s*[)]?\s*(?:인|$|│)/)
  if (!m) return []
  return m[1]
    .split(/[,，]/)
    .map((s) => s.replace(/[()인\s]/g, '').trim())
    .filter(Boolean)
}

/**
 * 과목 헤더 셀 파싱. 교과영역 접두사와 과목명(단위수)을 분리.
 * "국어:공통국어1(4)"                     → { area:'국어', name:'공통국어1', credit:4 }
 * "사회(역사/도덕포함):통합사회1(3)"        → { area:'사회(역사/도덕포함)', name:'통합사회1', credit:3 }
 * "공통국어1(4)"                          → { area:null, name:'공통국어1', credit:4 }
 * "통합사회1(3)과목 정기시험/수행평가 ..."   → { area:null, name:'통합사회1', credit:3 }  (뒤 문구 무시)
 */
export function parseSubjectHeader(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  // 과목명(단위수) 패턴을 문자열 어디서든 첫 매치로 찾음(단위수는 1~2자리).
  const m = s.match(/([^:：]+?)\((\d{1,2})\)/)
  if (!m) return null
  let head = m[1].trim()
  let area = null
  // 교과영역 접두사 "국어:" 또는 "사회(역사/도덕포함):" 분리 — 마지막 ':' 기준.
  const colonIdx = Math.max(head.lastIndexOf(':'), head.lastIndexOf('：'))
  if (colonIdx >= 0) {
    area = head.slice(0, colonIdx).trim()
    head = head.slice(colonIdx + 1).trim()
  }
  return { area, name: head, credit: Number(m[2]) }
}

/**
 * "1차시험(30.00%)", "문화권 조사 및 여행 계획서 작성하기(15.00%)" → { name, weight }
 * weight는 0~1 소수(0.3, 0.15 …).
 */
export function parseWeightedItem(raw) {
  const s = String(raw ?? '').trim()
  const m = s.match(/^(.*?)\(\s*([\d.]+)\s*%\s*\)\s*$/)
  if (!m) return null
  return { name: m[1].trim(), weight: Number(m[2]) / 100 }
}

/**
 * "67.25(67)" → { raw: 67.25, rounded: 67 } / 순수 숫자 "82" → { raw:82, rounded:82 }
 * "미도달" 등 비숫자 → { raw:null, rounded:null, label:'미도달' }
 */
export function parseScoreWithRounded(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return { raw: null, rounded: null, label: null }
  const m = s.match(/^([\d.]+)\s*\(\s*([\d.]+)\s*\)$/)
  if (m) return { raw: Number(m[1]), rounded: Number(m[2]), label: null }
  const n = Number(s.replace(/[,\s]/g, ''))
  if (!Number.isNaN(n) && s.replace(/[,\s]/g, '') !== '') {
    return { raw: n, rounded: n, label: null }
  }
  return { raw: null, rounded: null, label: s }
}

/**
 * 성취도별 분포비율 "A(21.7)B(42.6)C(28.5)D(4.3)E(3.0)" → { A:21.7, B:42.6, ... }
 */
export function parseAchievementDistribution(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const out = {}
  const re = /([A-E])\(\s*([\d.]+)\s*\)/g
  let m
  while ((m = re.exec(s))) out[m[1]] = Number(m[2])
  return Object.keys(out).length ? out : null
}

/**
 * "157" 또는 "157(3)" (동석차수) → { rank:157, tied:3 }  / tied 없으면 tied:1
 */
export function parseRankWithTies(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return { rank: null, tied: null }
  const m = s.match(/^(\d+)\s*(?:\(\s*(\d+)\s*\))?$/)
  if (!m) return { rank: null, tied: null }
  return { rank: Number(m[1]), tied: m[2] ? Number(m[2]) : 1 }
}
