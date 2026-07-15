import { useMemo } from 'react'
import StatGrid, { fmt } from '../components/StatGrid.jsx'
import Histogram from '../components/Histogram.jsx'
import DataTable from '../components/DataTable.jsx'
import {
  computeWeightedScore,
  isIncomplete,
  examVsPerfGap,
  tiedRankGroups,
  isGradeBoundary,
  DEFAULT_THRESHOLDS,
} from '../utils/analysis.js'
import { mean, stdev, histogram } from '../utils/stats.js'
import { gradeBoundaries } from '../utils/grading.js'
import Simulator from './Simulator.jsx'

const studentMatchKey = (name) => String(name ?? '').trim()

// 교과 · 학기말 성적 (데이터: E + C 취합). group: { subjectKey, subjectName, e, cs }
export default function SubjectFinalTab({ group, settings, cohorts }) {
  const gradeSystem = settings?.gradeSystem ?? 5
  const e = group.e
  const students = useMemo(() => e?.data.students ?? [], [e])

  // 원점수 계산(항목×반영비율) — E에는 원점수가 없으므로 3단계 공식으로 산출.
  const withScore = useMemo(() => {
    return students.map((s) => ({ ...s, computedScore: computeWeightedScore(s, e.data.weights) }))
  }, [students, e])

  // C 매칭(이름 기준) — 업로드된 반만큼만 성취도/석차 확보.
  const cIndex = useMemo(() => {
    const idx = new Map()
    for (const cFile of group.cs) {
      const subj = cFile.data.subjects.find((s) => s.key === group.subjectKey)
      if (!subj) continue
      for (const stu of cFile.data.students) {
        const rec = stu.subjects[group.subjectKey]
        if (rec) idx.set(studentMatchKey(stu.name), { ...rec, klass: cFile.meta.klass })
      }
    }
    return idx
  }, [group])

  // 동명이인 감지: E 236명 중 이름이 중복되면 어느 쪽이 C의 그 학생인지 알 수 없으므로
  // 매칭에서 제외한다(반/번호 정보가 E·C 사이에서 호환되지 않아 이름만으로는 특정 불가).
  const ambiguousNames = useMemo(() => {
    const counts = new Map()
    for (const s of students) counts.set(studentMatchKey(s.name), (counts.get(studentMatchKey(s.name)) ?? 0) + 1)
    return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name))
  }, [students])

  const merged = useMemo(
    () => withScore.map((s) => ({ ...s, cRec: ambiguousNames.has(studentMatchKey(s.name)) ? null : cIndex.get(studentMatchKey(s.name)) ?? null })),
    [withScore, cIndex, ambiguousNames],
  )
  const matchedCount = merged.filter((s) => s.cRec).length

  const overallStats = useMemo(() => {
    const scores = merged.map((s) => s.computedScore)
    return { count: scores.filter((x) => x != null).length, avg: mean(scores), stdev: stdev(scores), distribution: histogram(scores, { min: 0, max: 100, binSize: 10 }) }
  }, [merged])

  const achievementDist = useMemo(() => {
    const counts = {}
    for (const s of merged) {
      const label = s.cRec?.achievement
      if (!label) continue
      counts[label] = (counts[label] || 0) + 1
    }
    return counts
  }, [merged])

  // 수행평가 항목별 평균
  const perfItemStats = useMemo(() => {
    const names = e?.data.weights.perf.map((p) => p.name) ?? []
    return names.map((name) => {
      const scores = students.map((s) => s.perf.find((p) => p.name === name)?.score).filter((x) => x != null)
      return { name, avg: mean(scores), stdev: stdev(scores), count: scores.length }
    })
  }, [students, e])

  // 미이수 위험(원점수 기준, 전체 236명 가능)
  const incompleteStudents = merged.filter((s) => isIncomplete(s.computedScore, 100, DEFAULT_THRESHOLDS.incompleteCut, s.cRec?.achievement))

  // 반(강의실)별 Z-score + 평균 편차
  const roomStats = useMemo(() => {
    const byRoom = new Map()
    for (const s of merged) {
      const key = s.cls
      if (!byRoom.has(key)) byRoom.set(key, [])
      byRoom.get(key).push(s.computedScore)
    }
    return [...byRoom.entries()].map(([cls, scores]) => ({ cls, avg: mean(scores), stdev: stdev(scores), count: scores.filter((x) => x != null).length })).sort((a, b) => a.cls - b.cls)
  }, [merged])

  // 지필 vs 수행 괴리
  const examPerfGaps = useMemo(() => {
    const w = e?.data.weights
    const examW = (w?.round1 ?? 0) + (w?.round2 ?? 0)
    const perfW = w?.perf.reduce((a, p) => a + p.weight, 0) ?? 0
    const rows = students.map((s) => {
      const examRaw = (s.round1 ?? 0) * (w.round1 ?? 0) + (s.round2 ?? 0) * (w.round2 ?? 0)
      const perfRaw = s.perf.reduce((sum, p, i) => sum + (p.score ?? 0) * (w.perf[i]?.weight ?? 0), 0)
      return examVsPerfGap(examW ? examRaw / examW : null, perfW ? perfRaw / perfW : null)
    })
    return { examAvg: mean(rows.map((r) => r.exam)), perfAvg: mean(rows.map((r) => r.perf)), flaggedCount: rows.filter((r) => r.flagged).length, examWeight: examW, perfWeight: perfW }
  }, [students, e])

  // 동석차(매칭된 C 데이터 기준)
  const tieGroups = useMemo(() => tiedRankGroups(merged.filter((s) => s.cRec), (s) => s.cRec.rank), [merged])

  // 석차등급 경계
  const boundaries = gradeBoundaries(gradeSystem)
  const boundaryStudents = merged.filter((s) => s.cRec?.rank != null && s.cRec?.enrolled && isGradeBoundary((s.cRec.rank / s.cRec.enrolled) * 100, boundaries, 3))

  if (!e) return <div className="tab-panel"><p>E(과목 정기시험/수행평가 성적 일람표) 파일을 업로드하세요.</p></div>

  return (
    <div className="tab-panel">
      <h2>교과 · 학기말 성적 — {group.subjectName}</h2>
      <p className="tab-sub">수강생 {students.length}명 · 강의실 {e.data.rooms.length}개</p>
      <p className="note">C(학기말 종합일람표) {group.cs.length}개 반 확보 · 이름 매칭 {matchedCount}명 성취도/석차 반영 (미확보 학생은 원점수 기준 항목만 표시)</p>
      {ambiguousNames.size > 0 && (
        <p className="note">⚠ 동명이인 {ambiguousNames.size}명({[...ambiguousNames].join(', ')})은 반/번호 정보가 E·C 파일 간 호환되지 않아 성취도·석차 매칭에서 제외했습니다.</p>
      )}

      <section>
        <h3>수강생 전체 원점수 분포</h3>
        <StatGrid items={[
          { label: '평균', value: fmt(overallStats.avg) },
          { label: '표준편차', value: fmt(overallStats.stdev) },
          { label: '표본수', value: `${overallStats.count}명` },
        ]} />
        <Histogram bins={overallStats.distribution} />
      </section>

      {Object.keys(achievementDist).length > 0 && (
        <section>
          <h3>성취도 등급분포 ({matchedCount}명 기준)</h3>
          <DataTable
            columns={['A', 'B', 'C', 'D', 'E'].map((g) => ({ key: g, label: g }))}
            rows={[{ A: achievementDist.A ?? 0, B: achievementDist.B ?? 0, C: achievementDist.C ?? 0, D: achievementDist.D ?? 0, E: achievementDist.E ?? 0 }]}
            rowKey={() => 'dist'}
          />
        </section>
      )}

      <section>
        <h3>수행평가 항목별 평균/분포 (채점 형평성 점검)</h3>
        <DataTable
          columns={[
            { key: 'name', label: '항목' },
            { key: 'avg', label: '평균', render: (r) => fmt(r.avg) },
            { key: 'stdev', label: '표준편차', render: (r) => fmt(r.stdev) },
            { key: 'count', label: '응시자수' },
          ]}
          rows={perfItemStats}
          rowKey={(r) => r.name}
        />
      </section>

      <section>
        <h3>정기고사 vs 수행평가 기여율 분해</h3>
        <StatGrid items={[
          { label: '정기고사 반영비율', value: `${fmt(examPerfGaps.examWeight * 100, 0)}%` },
          { label: '수행평가 반영비율', value: `${fmt(examPerfGaps.perfWeight * 100, 0)}%` },
          { label: '지필 평균(환산100)', value: fmt(examPerfGaps.examAvg) },
          { label: '수행 평균(환산100)', value: fmt(examPerfGaps.perfAvg) },
          { label: '괴리 20점↑ 학생수', value: `${examPerfGaps.flaggedCount}명` },
        ]} />
      </section>

      <section>
        <h3>반(강의실) 간 평균 편차 점검 · Z-score 보정</h3>
        <DataTable
          columns={[
            { key: 'cls', label: '강의실' },
            { key: 'count', label: '인원' },
            { key: 'avg', label: '평균', render: (r) => fmt(r.avg) },
            { key: 'stdev', label: '표준편차', render: (r) => fmt(r.stdev) },
          ]}
          rows={roomStats}
          rowKey={(r) => r.cls}
        />
      </section>

      {incompleteStudents.length > 0 && (
        <section>
          <h3>🚩 미이수 위험 (학업성취율 {DEFAULT_THRESHOLDS.incompleteCut * 100}% 미만, {incompleteStudents.length}명)</h3>
          <ul className="warn-list critical">
            {incompleteStudents.map((s, i) => <li key={i}>{s.cls}반 {s.no}번 {s.name} — 원점수 {fmt(s.computedScore)}</li>)}
          </ul>
        </section>
      )}

      {tieGroups.length > 0 && (
        <section>
          <h3>동석차 그룹 (매칭된 {matchedCount}명 기준)</h3>
          <ul className="warn-list">
            {tieGroups.map((g) => <li key={g.rank}>{g.rank}등 ({g.members.length}명): {g.members.map((m) => m.name).join(', ')}</li>)}
          </ul>
        </section>
      )}

      {boundaryStudents.length > 0 && (
        <section>
          <h3>석차등급 경계 학생 (±3%p 이내)</h3>
          <DataTable
            columns={[
              { key: 'name', label: '이름' },
              { key: 'rank', label: '석차/수강자수', render: (r) => `${r.cRec.rank}/${r.cRec.enrolled}` },
              { key: 'rankGrade', label: '현재 등급', render: (r) => r.cRec.rankGrade },
            ]}
            rows={boundaryStudents}
            rowKey={(r) => r.no + r.name}
          />
        </section>
      )}

      <section>
        <h3>학기말 성적 시뮬레이터</h3>
        {cohorts?.get(group.subjectKey)
          ? <Simulator cohorts={[cohorts.get(group.subjectKey)]} defaultSettings={settings} />
          : <p className="note">시뮬레이션에 필요한 데이터가 없습니다.</p>}
      </section>

      <section className="deferred-note">
        <p>세특 초안 자동생성·PDF 리포트는 후속 단계에서 구현됩니다.</p>
      </section>
    </div>
  )
}
