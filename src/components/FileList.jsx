import { FILE_TYPE_LABELS } from '../parsers/index.js'

// 업로드된 파일의 판별 결과·메타·요약 표시(2단계 검증용).
function metaLine(meta) {
  if (!meta) return ''
  const parts = []
  if (meta.school) parts.push(meta.school)
  if (meta.year) parts.push(`${meta.year}학년도`)
  if (meta.semester) parts.push(`${meta.semester}학기`)
  if (meta.grade) parts.push(`${meta.grade}학년`)
  if (meta.klass) parts.push(`${meta.klass.num}${meta.klass.kind}`)
  if (meta.examRound) parts.push(`${meta.examRound}차`)
  if (meta.teachers?.length) parts.push(`교사: ${meta.teachers.join(', ')}`)
  return parts.join(' · ')
}

function summary(r) {
  const d = r.data
  if (!d) return null
  switch (r.type) {
    case 'A': return `반 ${d.classes.length}개 · 번호 ${d.rows.length}행`
    case 'B': return `과목 ${d.subjects.length}개 · 학생 ${d.students.length}명`
    case 'C': return `과목 ${d.subjects.length}개 · 학생 ${d.students.length}명`
    case 'D': return `과목 ${d.subjects.length}개 · 학생 ${d.students.length}명`
    case 'E': return `${d.subject?.name ?? '?'} · 강의실 ${d.rooms.length}개 · 수강생 ${d.students.length}명`
    default: return null
  }
}

export default function FileList({ files, onClear }) {
  if (!files.length) return null
  return (
    <section className="filelist">
      <div className="fl-head">
        <h2>업로드된 파일 ({files.length})</h2>
        <button type="button" onClick={onClear}>모두 지우기</button>
      </div>
      <ul>
        {files.map((r, i) => (
          <li key={i} className={r.recognized ? 'ok' : 'bad'}>
            <div className={`fl-badge type-${r.type ?? 'none'}`}>{r.type ?? '?'}</div>
            <div className="fl-body">
              <div className="fl-name">{r.fileName}</div>
              <div className="fl-type">{r.typeLabel || FILE_TYPE_LABELS[r.type] || '인식 불가'}</div>
              <div className="fl-meta">{metaLine(r.meta)}</div>
              {summary(r) && <div className="fl-sum">{summary(r)}</div>}
              {r.warnings?.length > 0 && (
                <div className="fl-warn">⚠ {r.warnings.join(' / ')}</div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
