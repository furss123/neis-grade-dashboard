import { useEffect, useMemo, useState } from 'react'
import { fmt } from '../components/StatGrid.jsx'
import DataTable from '../components/DataTable.jsx'
import { cohortScores, simulate, gradeUpCandidates } from '../utils/simulator.js'
import { DEFAULT_THRESHOLDS } from '../utils/analysis.js'

const ITEM_MAX = 100 // 받은점수 기준 척도(만점 100). 초과 입력 차단.

// 학생의 items → 편집용 평탄화 배열 [{id, label, weight, value}]
function itemsToRows(items, weights) {
  const rows = []
  if (weights.round1 != null) rows.push({ id: 'round1', label: '1차시험', weight: weights.round1, value: items.round1 ?? 0 })
  if (weights.round2 != null) rows.push({ id: 'round2', label: '2차시험', weight: weights.round2, value: items.round2 ?? 0 })
  const perfWeights = weights.perf || []
  const perf = items.perf || []
  perf.forEach((p, i) => {
    const w = perfWeights.find((x) => x.name === p.name)?.weight ?? perfWeights[i]?.weight ?? 0
    rows.push({ id: `perf:${i}`, label: p.name, weight: w, value: p.score ?? 0 })
  })
  return rows
}

// 편집용 rows → items 구조 복원
function rowsToItems(rows, weights) {
  const items = { round1: null, round2: null, perf: [] }
  const perfWeights = weights.perf || []
  for (const r of rows) {
    if (r.id === 'round1') items.round1 = r.value
    else if (r.id === 'round2') items.round2 = r.value
    else if (r.id.startsWith('perf:')) {
      const i = Number(r.id.split(':')[1])
      items.perf[i] = { name: perfWeights[i]?.name ?? r.label, score: r.value }
    }
  }
  return items
}

const gradeArrow = (base, sim) => {
  if (base == null || sim == null || base === sim) return ''
  return sim < base ? ' ▲' : ' ▼' // 등급/석차는 숫자가 작을수록 좋음
}

const ACHIEVEMENT_RANK = { A: 5, B: 4, C: 3, D: 2, E: 1 }

// 변화 방향에 따른 강조 클래스. higherIsBetter=false면 숫자가 작을수록(석차·등급) 좋음.
function changeClass(base, sim, { higherIsBetter = true, achievement = false } = {}) {
  if (base == null || sim == null) return ''
  if (achievement) {
    const b = ACHIEVEMENT_RANK[base] ?? 0
    const s = ACHIEVEMENT_RANK[sim] ?? 0
    if (s === b) return ''
    return s > b ? 'sim-chg-good' : 'sim-chg-bad'
  }
  if (sim === base) return ''
  const improved = higherIsBetter ? sim > base : sim < base
  return improved ? 'sim-chg-good' : 'sim-chg-bad'
}

// 학기말 성적 시뮬레이터. cohorts: 과목별 코호트 배열(1개 이상).
export default function Simulator({ cohorts, defaultSettings }) {
  const list = cohorts.filter(Boolean)
  const [subjectIdx, setSubjectIdx] = useState(0)
  const cohort = list[Math.min(subjectIdx, list.length - 1)]

  const [studentIdx, setStudentIdx] = useState(0)
  const [gradeSystem, setGradeSystem] = useState(defaultSettings?.gradeSystem ?? 5)
  const [cuts, setCuts] = useState(defaultSettings?.achievementCuts ?? DEFAULT_THRESHOLDS.achievementCuts)
  const [rows, setRows] = useState([])

  const student = cohort?.students[Math.min(studentIdx, (cohort?.students.length ?? 1) - 1)]

  // 코호트 전체 원점수(고정 분포) — 다른 학생 홀드.
  const baseScores = useMemo(() => (cohort ? cohortScores(cohort.students, cohort.weights) : []), [cohort])

  // 학생/과목 변경 시 편집 상태 초기화
  useEffect(() => {
    if (student && cohort) setRows(itemsToRows(student.items, cohort.weights))
  }, [student, cohort])

  const settings = useMemo(
    () => ({ gradeSystem, achievementCuts: cuts, hasRank: Boolean(cohort?.hasRank && cohort?.complete) }),
    [gradeSystem, cuts, cohort],
  )
  const total = cohort?.complete ? cohort.students.length : cohort?.enrolled

  const myIndex = cohort?.students.indexOf(student) ?? -1
  const otherScores = useMemo(() => baseScores.filter((_, j) => j !== myIndex), [baseScores, myIndex])

  const base = useMemo(
    () => (student && cohort ? simulate({ items: student.items, weights: cohort.weights, otherScores, total, settings }) : null),
    [student, cohort, otherScores, total, settings],
  )
  const sim = useMemo(
    () => (cohort && rows.length ? simulate({ items: rowsToItems(rows, cohort.weights), weights: cohort.weights, otherScores, total, settings }) : null),
    [rows, cohort, otherScores, total, settings],
  )

  const candidates = useMemo(() => {
    if (!cohort || !settings.hasRank) return []
    return gradeUpCandidates({ cohortStudents: cohort.students, baseScores, weights: cohort.weights, total, settings, topN: 20 })
  }, [cohort, baseScores, total, settings])

  if (!cohort || !student) return <p className="note">시뮬레이션할 데이터가 없습니다.</p>

  const setRowValue = (id, raw) => {
    const v = Math.max(0, Math.min(ITEM_MAX, Number(raw)))
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, value: Number.isNaN(v) ? 0 : v } : r)))
  }
  const reset = () => setRows(itemsToRows(student.items, cohort.weights))
  const edited = rows.some((r, i) => {
    const orig = itemsToRows(student.items, cohort.weights)[i]
    return orig && orig.value !== r.value
  })

  return (
    <div className="simulator">
      <div className="sim-controls">
        {list.length > 1 && (
          <label>과목
            <select value={subjectIdx} onChange={(e) => { setSubjectIdx(Number(e.target.value)); setStudentIdx(0) }}>
              {list.map((c, i) => <option key={c.subjectKey} value={i}>{c.subjectName}</option>)}
            </select>
          </label>
        )}
        <label>학생
          <select value={studentIdx} onChange={(e) => setStudentIdx(Number(e.target.value))}>
            {cohort.students.map((s, i) => <option key={i} value={i}>{s.cls ? `${s.cls}반 ` : ''}{s.no ? `${s.no}. ` : ''}{s.name}</option>)}
          </select>
        </label>
        <label>등급제
          <select value={gradeSystem} onChange={(e) => setGradeSystem(Number(e.target.value))}>
            <option value={5}>5등급제</option>
            <option value={9}>9등급제</option>
          </select>
        </label>
        <span className="sim-source">
          {cohort.source === 'E' ? '전체 수강생 데이터' : `단일 반(${cohort.students.length}명)`} · {cohort.complete ? '석차·등급 재계산 가능' : '석차·등급 근사 불가'}
        </span>
      </div>

      <div className="sim-cuts">
        성취도 컷:
        {['A', 'B', 'C', 'D'].map((g) => (
          <label key={g}>{g}
            <input type="number" min="0" max="100" value={cuts[g]} onChange={(e) => setCuts((c) => ({ ...c, [g]: Number(e.target.value) }))} />
          </label>
        ))}
      </div>

      <div className="sim-body">
        <div className="sim-items">
          <div className="sim-items-head">
            <h4>평가 항목 (가상 조정)</h4>
            {edited && <button type="button" onClick={reset}>초기화</button>}
          </div>
          <table className="data-table">
            <thead>
              <tr><th>항목</th><th>반영비율</th><th>점수</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ textAlign: 'left' }}>{r.label}</td>
                  <td>{fmt(r.weight * 100, 0)}%</td>
                  <td>
                    <input className="sim-num" type="number" min="0" max={ITEM_MAX} step="0.1" value={r.value}
                      onChange={(e) => setRowValue(r.id, e.target.value)} />
                  </td>
                  <td style={{ width: '40%' }}>
                    <input type="range" min="0" max={ITEM_MAX} step="0.1" value={r.value}
                      onChange={(e) => setRowValue(r.id, e.target.value)} style={{ width: '100%' }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="sim-result">
          <h4>재계산 결과</h4>
          <table className="data-table sim-result-table">
            <thead><tr><th></th><th>현재</th><th>시뮬레이션</th></tr></thead>
            <tbody>
              <tr><td>원점수</td><td>{fmt(base?.score)}</td><td className={changeClass(base?.score, sim?.score)}>{fmt(sim?.score)}</td></tr>
              <tr><td>성취도</td><td>{base?.achievement ?? '–'}</td><td className={changeClass(base?.achievement, sim?.achievement, { achievement: true })}>{sim?.achievement ?? '–'}</td></tr>
              {settings.hasRank ? (
                <>
                  <tr><td>석차</td><td>{base?.rank ?? '–'}{base?.tied > 1 ? `(${base.tied})` : ''}/{total}</td>
                    <td className={changeClass(base?.rank, sim?.rank, { higherIsBetter: false })}>{sim?.rank ?? '–'}{sim?.tied > 1 ? `(${sim.tied})` : ''}/{total}{gradeArrow(base?.rank, sim?.rank)}</td></tr>
                  <tr><td>석차등급</td><td>{base?.grade ?? '–'}</td>
                    <td className={changeClass(base?.grade, sim?.grade, { higherIsBetter: false })}>{sim?.grade ?? '–'}{gradeArrow(base?.grade, sim?.grade)}</td></tr>
                </>
              ) : (
                <tr><td>석차·등급</td><td colSpan={2} className="note" style={{ textAlign: 'left' }}>전체 수강생 데이터(E 또는 전 반 C) 필요 — 원점수·성취도만 시뮬레이션</td></tr>
              )}
            </tbody>
          </table>

          {settings.hasRank && (
            <div className="sim-nextto">
              {sim?.toNextGrade && sim.toNextGrade.feasible && sim.toNextGrade.delta > 0 && (
                <p>▲ {sim.toNextGrade.targetGrade}등급까지 <b>약 {fmt(sim.toNextGrade.delta)}점</b> (원점수 {fmt(sim.toNextGrade.neededScore)} 필요)</p>
              )}
              {sim?.toNextGrade && sim.toNextGrade.delta === 0 && <p>현재 점수로 {sim.grade}등급 유지 중</p>}
              {sim?.toNextRank && sim.toNextRank.delta > 0 && (
                <p>△ {sim.toNextRank.targetRank}등까지 약 {fmt(sim.toNextRank.delta)}점 (원점수 {fmt(sim.toNextRank.neededScore)} 필요)</p>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="note">
        ⚠ 표준 기준 적용 시 예상치입니다. 실제 등급컷·성취기준·재적수는 학교/과목/교육과정에 따라 다를 수 있습니다.
        {!cohort.complete && ' 이 과목은 일부 반만 확보되어 석차·등급은 재계산하지 않습니다.'}
      </p>

      {settings.hasRank && candidates.length > 0 && (
        <div className="sim-candidates">
          <h4>등급 경계 — 조금만 더 받으면 등급이 오르는 학생 (전체 정렬)</h4>
          <DataTable
            columns={[
              { key: 'name', label: '학생', render: (r) => `${r.student.cls ? r.student.cls + '반 ' : ''}${r.student.name}` },
              { key: 'score', label: '현재 원점수', render: (r) => fmt(r.score) },
              { key: 'grade', label: '현재 등급' },
              { key: 'targetGrade', label: '목표 등급' },
              { key: 'delta', label: '필요 점수', render: (r) => `약 ${fmt(r.delta)}점` },
            ]}
            rows={candidates}
            rowKey={(r, i) => `${r.student.name}-${i}`}
          />
        </div>
      )}
    </div>
  )
}
