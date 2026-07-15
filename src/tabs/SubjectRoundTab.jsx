import { useMemo, useState } from 'react'
import { fmt } from '../components/StatGrid.jsx'
import Histogram from '../components/Histogram.jsx'
import DataTable from '../components/DataTable.jsx'
import { DEFAULT_THRESHOLDS } from '../utils/analysis.js'
import { mean, stdev, zScores, histogram } from '../utils/stats.js'

// 교과 · 1차/2차 시험 (데이터: A, 담당 전체 반). files: 같은 회차의 A 파일들(과목이 다를 수 있어 선택).
export default function SubjectRoundTab({ files, prevFiles, round }) {
  const [fileIdx, setFileIdx] = useState(0)
  const file = files[fileIdx]

  const classSummaries = useMemo(() => {
    if (!file) return []
    return file.data.classes.map((cls) => {
      const scores = file.data.rows.map((r) => r.scores[cls])
      return { cls, avg: mean(scores), stdev: stdev(scores), max: Math.max(...scores.filter((x) => x != null)), min: Math.min(...scores.filter((x) => x != null)), count: scores.filter((x) => x != null).length }
    })
  }, [file])

  const [selectedClass, setSelectedClass] = useState(null)
  const activeClass = selectedClass ?? file?.data.classes[0]

  const zByClass = useMemo(() => {
    if (!file) return {}
    const out = {}
    for (const cls of file.data.classes) {
      const scores = file.data.rows.map((r) => r.scores[cls])
      out[cls] = zScores(scores)
    }
    return out
  }, [file])

  const activeHist = useMemo(() => {
    if (!file) return []
    const scores = file.data.rows.map((r) => r.scores[activeClass])
    return histogram(scores, { min: 0, max: 100, binSize: 10 })
  }, [file, activeClass])

  // 조기경보(2차부터): 반별 급락 학생(같은 번호로 매칭 — 반이 유지된다는 전제)
  const drops = useMemo(() => {
    if (round !== 2 || !prevFiles?.length || !file) return []
    const prev = prevFiles.find((p) => p.data.classes.join(',') === file.data.classes.join(','))
    if (!prev) return []
    const out = []
    for (const cls of file.data.classes) {
      for (const row of file.data.rows) {
        const prevRow = prev.data.rows.find((r) => r.no === row.no)
        const curr = row.scores[cls]
        const before = prevRow?.scores[cls]
        if (curr == null || before == null) continue
        if (curr - before <= -DEFAULT_THRESHOLDS.dropThreshold) out.push({ cls, no: row.no, before, curr, delta: curr - before })
      }
    }
    return out
  }, [file, prevFiles, round])

  if (!file) return <div className="tab-panel"><p>A(정기시험 교과목별 일람표) 파일을 업로드하세요.</p></div>

  return (
    <div className="tab-panel">
      <h2>교과 · {round}차 시험</h2>
      {files.length > 1 && (
        <div className="section-head">
          <span>과목 선택</span>
          <select value={fileIdx} onChange={(e) => setFileIdx(Number(e.target.value))}>
            {files.map((f, i) => <option key={i} value={i}>{f.meta.teachers.join(',')} ({i + 1})</option>)}
          </select>
        </div>
      )}
      <p className="tab-sub">담당교사: {file.meta.teachers.join(', ')} · 만점 {file.meta.maxScore ?? 100} · 반 {file.data.classes.length}개</p>

      <section>
        <h3>담당 전체 반 비교</h3>
        <DataTable
          columns={[
            { key: 'cls', label: '반' },
            { key: 'count', label: '응시자수' },
            { key: 'avg', label: '평균', render: (r) => fmt(r.avg) },
            { key: 'stdev', label: '표준편차', render: (r) => fmt(r.stdev) },
            { key: 'max', label: '최고', render: (r) => fmt(r.max) },
            { key: 'min', label: '최저', render: (r) => fmt(r.min) },
          ]}
          rows={classSummaries}
          rowKey={(r) => r.cls}
        />
      </section>

      {drops.length > 0 && (
        <section>
          <h3>⚠ 조기경보 — 직전 대비 {DEFAULT_THRESHOLDS.dropThreshold}점 이상 급락</h3>
          <ul className="warn-list">
            {drops.map((d, i) => (
              <li key={i}>{d.cls}반 {d.no}번: {fmt(d.before)}→{fmt(d.curr)} ({fmt(d.delta)})</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head">
          <h3>반별 분포 · Z-score 비교(반 난이도 보정)</h3>
          <select value={activeClass} onChange={(e) => setSelectedClass(Number(e.target.value))}>
            {file.data.classes.map((c) => <option key={c} value={c}>{c}반</option>)}
          </select>
        </div>
        <Histogram bins={activeHist} />
      </section>

      <section>
        <h3>번호 × 반 원점수 매트릭스 (Z-score)</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>번호</th>
                {file.data.classes.map((c) => <th key={c}>{c}반</th>)}
              </tr>
            </thead>
            <tbody>
              {file.data.rows.map((row) => (
                <tr key={row.no}>
                  <td>{row.no}</td>
                  {file.data.classes.map((c) => {
                    const idx = file.data.rows.indexOf(row)
                    const z = zByClass[c]?.[idx]
                    return (
                      <td key={c} title={z != null ? `z=${fmt(z, 2)}` : ''}>
                        {fmt(row.scores[c])}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
