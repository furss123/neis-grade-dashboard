import { useMemo, useState } from 'react'
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer } from 'recharts'
import DataTable from '../components/DataTable.jsx'
import { fmt } from '../components/StatGrid.jsx'
import { isIncomplete, isFailingAchievement, earlyWarning, detectDrops, tiedRankGroups, examVsPerfGap, isGradeBoundary, DEFAULT_THRESHOLDS } from '../utils/analysis.js'
import { mean, stdev, zScore } from '../utils/stats.js'
import { gradeBoundaries } from '../utils/grading.js'
import Simulator from './Simulator.jsx'

// 담임 · 학기말 성적 (데이터: C + D). round1B/round2B는 추이·조기경보 보강용(선택).
export default function HomeroomFinalTab({ c, d, round1B, round2B, settings, cohorts }) {
  const gradeSystem = settings?.gradeSystem ?? 5
  const students = useMemo(() => d?.data.students ?? c?.data.students ?? [], [d, c])
  const subjectsD = useMemo(() => d?.data.subjects ?? [], [d])
  const subjectsC = useMemo(() => c?.data.subjects ?? [], [c])
  const subjectList = useMemo(() => (subjectsD.length ? subjectsD : subjectsC.map((s) => ({ key: s.key, name: s.name }))), [subjectsD, subjectsC])

  // 시뮬레이터용 코호트: 이 반 과목들을 과목별 코호트(E 우선, 없으면 D)로 매핑.
  const simCohorts = useMemo(
    () => subjectList.map((s) => cohorts?.get(s.key)).filter(Boolean),
    [subjectList, cohorts],
  )

  const [studentIdx, setStudentIdx] = useState(0)
  const student = students[studentIdx]

  // 학급 종합: 과목별 우리반 평균 vs 학년(과목평균, C 제공)
  const overview = useMemo(() => {
    return subjectList.map((s) => {
      const cSubj = subjectsC.find((x) => x.key === s.key)
      const classScores = (c?.data.students ?? []).map((stu) => stu.subjects[s.key]?.score).filter((x) => x != null)
      return {
        key: s.key,
        name: s.name,
        classAvg: mean(classScores),
        gradeAvg: cSubj?.avg ?? null,
        distribution: cSubj?.distribution ?? null,
      }
    })
  }, [subjectList, c, subjectsC])

  // 학생별 미이수·조기경보·급락 판정
  const perStudentFlags = useMemo(() => {
    return students.map((stu) => {
      const subjAch = {}
      const incomplete = []
      for (const s of subjectList) {
        const rec = (d ? stu.subjects?.[s.key] : c.data.students.find((x) => x.no === stu.no)?.subjects[s.key])
        if (!rec) continue
        subjAch[s.key] = rec.achievement
        if (isIncomplete(rec.score, 100, DEFAULT_THRESHOLDS.incompleteCut, rec.achievement)) incomplete.push(s.name)
      }
      let drops = []
      if (round2B && round1B) {
        const r2 = round2B.data.students.find((x) => x.no === stu.no && x.name === stu.name)
        const r1 = round1B.data.students.find((x) => x.no === stu.no && x.name === stu.name)
        if (r1 && r2) drops = detectDrops(r1.scores, r2.scores, DEFAULT_THRESHOLDS.dropThreshold)
      }
      const warn = earlyWarning({ subjectsAchievement: subjAch, drops, thresholds: DEFAULT_THRESHOLDS })
      return { student: stu, incomplete, ...warn }
    })
  }, [students, subjectList, d, c, round1B, round2B])

  const warningStudents = perStudentFlags.filter((f) => f.warn)
  const incompleteStudents = perStudentFlags.filter((f) => f.incomplete.length > 0)

  // 동석차 그룹(과목별)
  const [tieSubjectKey, setTieSubjectKey] = useState(subjectList[0]?.key)
  const tieGroups = useMemo(() => {
    if (!d || !tieSubjectKey) return []
    return tiedRankGroups(students, (stu) => stu.subjects[tieSubjectKey]?.rank)
  }, [students, tieSubjectKey, d])

  // 지필 vs 수행 괴리(과목별 학급 평균 기준)
  const examPerfGaps = useMemo(() => {
    if (!d) return []
    return subjectsD.map((s) => {
      const w = s.weights
      const examW = (w.round1 ?? 0) + (w.round2 ?? 0)
      const perfW = w.perf ?? 0
      const rows = students.map((stu) => {
        const rec = stu.subjects[s.key]
        if (!rec) return null
        const examRaw = (rec.round1 ?? 0) * (w.round1 ?? 0) + (rec.round2 ?? 0) * (w.round2 ?? 0)
        const perfRaw = rec.perf.reduce((sum, p, i) => sum + (p.score ?? 0) * (s.cols.perf[i]?.weight ?? 0), 0)
        const examScore = examW ? examRaw / examW : null
        const perfScore = perfW ? perfRaw / perfW : null
        return examVsPerfGap(examScore, perfScore)
      }).filter(Boolean)
      const flagged = rows.filter((r) => r.flagged)
      return { key: s.key, name: s.name, examAvg: mean(rows.map((r) => r.exam)), perfAvg: mean(rows.map((r) => r.perf)), flaggedCount: flagged.length }
    })
  }, [subjectsD, students, d])

  // 석차등급 경계 학생
  const boundaries = gradeBoundaries(gradeSystem)
  const boundaryStudents = useMemo(() => {
    if (!d) return []
    const out = []
    for (const stu of students) {
      for (const s of subjectList) {
        const rec = stu.subjects[s.key]
        if (!rec || rec.rank == null || rec.enrolled == null) continue
        const ratio = (rec.rank / rec.enrolled) * 100
        if (isGradeBoundary(ratio, boundaries, 3)) out.push({ student: stu, subject: s.name, rank: rec.rank, enrolled: rec.enrolled, rankGrade: rec.rankGrade })
      }
    }
    return out
  }, [students, subjectList, d, boundaries])

  // 선택 학생: 과목별 Z-score, 레이더, 개인 카드
  const studentCard = useMemo(() => {
    if (!student || !d) return null
    return subjectList.map((s) => {
      const rec = student.subjects[s.key]
      const classScores = (c?.data.students ?? d.data.students).map((stu) => stu.subjects[s.key]?.score).filter((x) => x != null)
      const m = mean(classScores)
      const sd = stdev(classScores)
      return { key: s.key, name: s.name, rec, z: rec ? zScore(rec.score, m, sd) : null }
    })
  }, [student, subjectList, d, c])

  const radarData = studentCard?.map((s) => ({ subject: s.name, z: s.z != null ? Math.round((s.z + 3) * 10) / 10 : 0 })) ?? []

  if (!c && !d) return <div className="tab-panel"><p>C(학기말 종합일람표) 또는 D(전과목 성적 일람표) 파일을 업로드하세요.</p></div>

  return (
    <div className="tab-panel">
      <h2>담임 · 학기말 성적</h2>
      <p className="tab-sub">{c?.meta.school ?? ''} {c?.meta.grade ?? d?.meta.grade}학년 {(c ?? d)?.meta.klass?.num}반 · 학생 {students.length}명</p>
      {!d && <p className="note">D(전과목 성적 일람표)가 없어 세부 항목별 점수·지필/수행 괴리·동석차는 표시할 수 없습니다. C만으로 가능한 항목만 표시합니다.</p>}

      <section>
        <h3>학급 종합 — 과목별 원점수 평균 (우리 반 vs 학년)</h3>
        <DataTable
          columns={[
            { key: 'name', label: '과목' },
            { key: 'classAvg', label: '우리 반 평균', render: (r) => fmt(r.classAvg) },
            { key: 'gradeAvg', label: '학년 전체 평균', render: (r) => fmt(r.gradeAvg) },
            { key: 'diff', label: '차이', render: (r) => (r.classAvg != null && r.gradeAvg != null ? ((r.classAvg - r.gradeAvg >= 0 ? '+' : '') + fmt(r.classAvg - r.gradeAvg)) : '–') },
          ]}
          rows={overview}
          rowKey={(r) => r.key}
        />
      </section>

      {warningStudents.length > 0 && (
        <section>
          <h3>⚠ 조기경보 리스트 ({warningStudents.length}명)</h3>
          <ul className="warn-list">
            {warningStudents.map((w, i) => (
              <li key={i}><b>{w.student.name}</b>: {w.reasons.join(' / ')}</li>
            ))}
          </ul>
        </section>
      )}

      {incompleteStudents.length > 0 && (
        <section>
          <h3>🚩 미이수 위험(학업성취율 {DEFAULT_THRESHOLDS.incompleteCut * 100}% 미만)</h3>
          <ul className="warn-list critical">
            {incompleteStudents.map((w, i) => (
              <li key={i}><b>{w.student.name}</b>: {w.incomplete.join(', ')}</li>
            ))}
          </ul>
        </section>
      )}

      {d && (
        <section>
          <h3>지필 vs 수행 괴리 분석</h3>
          <DataTable
            columns={[
              { key: 'name', label: '과목' },
              { key: 'examAvg', label: '지필(환산100) 평균', render: (r) => fmt(r.examAvg) },
              { key: 'perfAvg', label: '수행(환산100) 평균', render: (r) => fmt(r.perfAvg) },
              { key: 'flaggedCount', label: `괴리 20점↑ 학생수` },
            ]}
            rows={examPerfGaps}
            rowKey={(r) => r.key}
          />
        </section>
      )}

      {d && (
        <section>
          <div className="section-head">
            <h3>동석차 그룹</h3>
            <select value={tieSubjectKey} onChange={(e) => setTieSubjectKey(e.target.value)}>
              {subjectList.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>
          </div>
          {tieGroups.length === 0 ? <p className="note">동석차 없음</p> : (
            <ul className="warn-list">
              {tieGroups.map((g) => (
                <li key={g.rank}>{g.rank}등 ({g.members.length}명): {g.members.map((m) => m.name).join(', ')}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {d && boundaryStudents.length > 0 && (
        <section>
          <h3>석차등급 경계 학생 (±3%p 이내)</h3>
          <DataTable
            columns={[
              { key: 'name', label: '이름', render: (r) => r.student.name },
              { key: 'subject', label: '과목' },
              { key: 'rank', label: '석차/수강자수', render: (r) => `${r.rank}/${r.enrolled}` },
              { key: 'rankGrade', label: '현재 등급' },
            ]}
            rows={boundaryStudents}
            rowKey={(r, i) => `${r.student.no}-${r.subject}-${i}`}
          />
        </section>
      )}

      <section>
        <div className="section-head">
          <h3>학생 개인별 종합 카드</h3>
          <select value={studentIdx} onChange={(e) => setStudentIdx(Number(e.target.value))}>
            {students.map((s, i) => <option key={s.no} value={i}>{s.no}. {s.name}</option>)}
          </select>
        </div>
        {studentCard && (
          <>
            <DataTable
              columns={[
                { key: 'name', label: '과목' },
                { key: 'round1', label: '1차', render: (r) => fmt(r.rec?.round1) },
                { key: 'round2', label: '2차', render: (r) => fmt(r.rec?.round2) },
                { key: 'score', label: '원점수', render: (r) => fmt(r.rec?.score) },
                { key: 'achievement', label: '성취도', render: (r) => r.rec?.achievement ?? '–' },
                { key: 'rankGrade', label: '석차등급', render: (r) => r.rec?.rankGrade ?? '–' },
                { key: 'rank', label: '석차', render: (r) => (r.rec?.rank != null ? `${r.rec.rank}(${r.rec.tied ?? 1})` : '–') },
                { key: 'z', label: 'Z-score', render: (r) => fmt(r.z, 2) },
              ]}
              rows={studentCard}
              rowKey={(r) => r.key}
              highlight={(r) => isFailingAchievement(r.rec?.achievement)}
            />
            <h4>과목 강약 프로파일 (Z-score 기반)</h4>
            <ResponsiveContainer width="100%" height={280}>
              <RadarChart data={radarData} outerRadius="75%">
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                <PolarRadiusAxis domain={[0, 6]} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <Radar dataKey="z" stroke="var(--series-1)" fill="var(--series-1)" fillOpacity={0.3} />
              </RadarChart>
            </ResponsiveContainer>
            <p className="note">중심=평균-3σ, 바깥쪽일수록 학급 평균 대비 강함(3=평균).</p>
          </>
        )}
      </section>

      <section>
        <h3>학기말 성적 시뮬레이터</h3>
        {simCohorts.length
          ? <Simulator cohorts={simCohorts} defaultSettings={settings} />
          : <p className="note">시뮬레이션에 필요한 데이터(D 또는 E)가 없습니다.</p>}
      </section>

      <section className="deferred-note">
        <p>세특 초안 자동생성·PDF 리포트는 후속 단계에서 구현됩니다.</p>
      </section>
    </div>
  )
}
