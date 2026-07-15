import { useMemo, useState } from 'react'
import StatGrid, { fmt } from '../components/StatGrid.jsx'
import Histogram from '../components/Histogram.jsx'
import DataTable from '../components/DataTable.jsx'
import { analyzeSubject, detectDrops, DEFAULT_THRESHOLDS } from '../utils/analysis.js'
import { mean } from '../utils/stats.js'

// 담임 · 1차/2차 시험 (데이터: B). round=1|2. prev는 2차일 때 1차 B 결과(있으면 증감/조기경보 계산).
export default function HomeroomRoundTab({ file, prevFile, round }) {
  const [subjectKey, setSubjectKey] = useState(null)
  const subjects = file.data.subjects
  const activeKey = subjectKey ?? subjects[0]?.key

  const classOverview = useMemo(() => {
    const students = file.data.students
    const sumScores = students.map((s) => s.sum)
    const avgScores = students.map((s) => s.avg)
    return {
      count: students.length,
      classSum: mean(sumScores),
      classAvg: mean(avgScores),
      perSubject: subjects.map((s) => {
        const scores = students.map((st) => st.scores[s.key])
        return { key: s.key, name: s.name, avg: mean(scores), max: Math.max(...scores.filter((x) => x != null)), min: Math.min(...scores.filter((x) => x != null)) }
      }),
    }
  }, [file, subjects])

  const activeSubject = subjects.find((s) => s.key === activeKey)
  const analysis = useMemo(() => {
    if (!activeSubject) return null
    return analyzeSubject(file.data.students, (s) => s.scores[activeKey], { maxScore: activeSubject.maxScore ?? 100 })
  }, [file, activeKey, activeSubject])

  // 조기경보(2차부터): 과목별 급락 학생
  const dropWarnings = useMemo(() => {
    if (round !== 2 || !prevFile) return []
    const prevByStudent = new Map(prevFile.data.students.map((s) => [`${s.no}-${s.name}`, s.scores]))
    const out = []
    for (const s of file.data.students) {
      const prevScores = prevByStudent.get(`${s.no}-${s.name}`)
      if (!prevScores) continue
      const drops = detectDrops(prevScores, s.scores, DEFAULT_THRESHOLDS.dropThreshold)
      if (drops.length) out.push({ student: s, drops })
    }
    return out
  }, [file, prevFile, round])

  // 1차 대비 반 평균 추이(2차 전용)
  const roundTrend = useMemo(() => {
    if (round !== 2 || !prevFile) return null
    const prevAvg = mean(prevFile.data.students.map((s) => s.avg))
    const currAvg = mean(file.data.students.map((s) => s.avg))
    return { prevAvg, currAvg, delta: currAvg - prevAvg }
  }, [file, prevFile, round])

  const footerAvg = file.data.footer['평균']
  const gradeAvgForActive = footerAvg?.bySubject?.[activeKey]

  return (
    <div className="tab-panel">
      <h2>담임 · {round}차 시험</h2>
      <p className="tab-sub">{file.meta.school ?? ''} {file.meta.grade}학년 {file.meta.klass?.num}반 · {file.meta.teachers.join(', ')}</p>

      <section>
        <h3>학급 개요</h3>
        <StatGrid
          items={[
            { label: '응시자수', value: `${classOverview.count}명` },
            { label: '학급 합계평균', value: fmt(classOverview.classSum) },
            { label: '학급 평균', value: fmt(classOverview.classAvg) },
          ]}
        />
        <DataTable
          columns={[
            { key: 'name', label: '과목' },
            { key: 'avg', label: '평균', render: (r) => fmt(r.avg) },
            { key: 'max', label: '최고', render: (r) => fmt(r.max) },
            { key: 'min', label: '최저', render: (r) => fmt(r.min) },
          ]}
          rows={classOverview.perSubject}
          rowKey={(r) => r.key}
        />
      </section>

      {roundTrend && (
        <section>
          <h3>1차 대비 정기고사 합산 평균 추이</h3>
          <StatGrid
            items={[
              { label: '1차 평균', value: fmt(roundTrend.prevAvg) },
              { label: '2차 평균', value: fmt(roundTrend.currAvg) },
              { label: '증감', value: (roundTrend.delta >= 0 ? '+' : '') + fmt(roundTrend.delta) },
            ]}
          />
        </section>
      )}

      {dropWarnings.length > 0 && (
        <section>
          <h3>⚠ 조기경보 — 직전 대비 {DEFAULT_THRESHOLDS.dropThreshold}점 이상 급락</h3>
          <ul className="warn-list">
            {dropWarnings.map((w, i) => (
              <li key={i}>
                <b>{w.student.name}</b>: {w.drops.map((d) => `${subjects.find((s) => s.key === d.subjectKey)?.name ?? d.subjectKey} ${fmt(d.prev)}→${fmt(d.curr)} (${fmt(d.delta)})`).join(', ')}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head">
          <h3>과목별 상세</h3>
          <select value={activeKey ?? ''} onChange={(e) => setSubjectKey(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.key} value={s.key}>{s.name}</option>
            ))}
          </select>
        </div>

        {gradeAvgForActive != null && classOverview.classAvg != null && (
          <p className="note">
            학년 전체(학과) 평균 {fmt(gradeAvgForActive)}점 대비 우리 반 이 과목 평균 {fmt(analysis?.stats.mean)}점
            {analysis && gradeAvgForActive != null && (analysis.stats.mean - gradeAvgForActive >= 0 ? ' (▲ 높음)' : ' (▼ 낮음)')}
          </p>
        )}

        {analysis && (
          <>
            <Histogram bins={analysis.stats.distribution} />
            <div className="two-col">
              <div>
                <h4>상위 5명</h4>
                <DataTable
                  columns={[
                    { key: 'rank', label: '석차' },
                    { key: 'name', label: '이름', render: (r) => r.student.name },
                    { key: 'score', label: '점수', render: (r) => fmt(r.score) },
                  ]}
                  rows={analysis.top}
                  rowKey={(r) => r.student.no}
                />
              </div>
              <div>
                <h4>하위 5명</h4>
                <DataTable
                  columns={[
                    { key: 'rank', label: '석차' },
                    { key: 'name', label: '이름', render: (r) => r.student.name },
                    { key: 'score', label: '점수', render: (r) => fmt(r.score) },
                  ]}
                  rows={analysis.bottom}
                  rowKey={(r) => r.student.no}
                />
              </div>
            </div>
          </>
        )}
      </section>

      <section>
        <h3>학생별 성적표</h3>
        <DataTable
          columns={[
            { key: 'no', label: '번호' },
            { key: 'name', label: '이름' },
            ...subjects.map((s) => ({ key: s.key, label: s.name, render: (r) => fmt(r.scores[s.key]) })),
            { key: 'sum', label: '합계', render: (r) => fmt(r.sum) },
            { key: 'avg', label: '평균', render: (r) => fmt(r.avg) },
          ]}
          rows={file.data.students}
          rowKey={(r) => r.no}
          highlight={(r) => subjects.some((s) => {
            const rate = (r.scores[s.key] ?? 100) / (s.maxScore ?? 100)
            return rate < DEFAULT_THRESHOLDS.incompleteCut
          })}
        />
        <p className="note">붉은 배경: 한 과목이라도 학업성취율 {DEFAULT_THRESHOLDS.incompleteCut * 100}% 미만(과락 위험)</p>
      </section>
    </div>
  )
}
