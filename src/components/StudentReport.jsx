import './report.css'

// 학생 개인별 리포트(블록 단위). PDF 생성·브라우저 인쇄 공용.
// report: { meta, generatedAt, students: [{ no, name, avg, incomplete[], warnings[], rows[] }] }
// rows: [{ name, round1, round2, score, achievement, rankGrade, rank, tied, enrolled, z }]

const ROWS_PER_BLOCK = 16 // A4 한 블록에 담을 과목 행 수(넘치면 헤더 반복하며 다음 블록)

const f = (n, d = 1) => (n === null || n === undefined || Number.isNaN(n) ? '–' : Number(n).toFixed(d))
const isFail = (a) => a === 'E' || /미도달/.test(String(a ?? ''))

function chunk(arr, size) {
  const out = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

// 과목 강약 레이더(직접 그린 SVG — html2canvas·인쇄 안정). z는 [-3,3] → 반지름 0~1.
function Radar({ rows, size = 300 }) {
  const data = rows.filter((r) => r.z !== null && r.z !== undefined)
  if (data.length < 3) return null
  const cx = size / 2
  const cy = size / 2
  const R = size / 2 - 46
  const clamp = (z) => Math.max(0, Math.min(1, (z + 3) / 6))
  const pt = (i, radius) => {
    const ang = -Math.PI / 2 + (2 * Math.PI * i) / data.length
    return [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)]
  }
  const rings = [0.25, 0.5, 0.75, 1]
  const poly = data.map((r, i) => pt(i, R * clamp(r.z)).join(',')).join(' ')
  return (
    <div className="radar-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {rings.map((ring, k) => (
          <polygon key={k} points={data.map((_, i) => pt(i, R * ring).join(',')).join(' ')} fill="none" stroke="#e0e0e0" strokeWidth="1" />
        ))}
        {data.map((_, i) => {
          const [x, y] = pt(i, R)
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#e0e0e0" strokeWidth="1" />
        })}
        <polygon points={poly} fill="rgba(42,120,214,0.28)" stroke="#2a78d6" strokeWidth="2" />
        {data.map((r, i) => {
          const [x, y] = pt(i, R + 14)
          return (
            <text key={i} x={x} y={y} fontSize="10" fill="#444" textAnchor="middle" dominantBaseline="middle">
              {r.name.length > 6 ? r.name.slice(0, 6) : r.name}
            </text>
          )
        })}
      </svg>
    </div>
  )
}

function SubjectTableBlock({ rows, part, total, breakBefore }) {
  return (
    <div className={`pdf-block${breakBefore ? ' pdf-break-before' : ''}`}>
      <h2>과목별 성적표{total > 1 ? ` (${part}/${total})` : ''}</h2>
      <table className="pdf-table">
        <thead>
          <tr>
            <th>과목</th><th>1차</th><th>2차</th><th>원점수</th><th>성취도</th><th>석차등급</th><th>석차/수강자수</th><th>Z</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="subj">{r.name}</td>
              <td>{f(r.round1)}</td>
              <td>{f(r.round2)}</td>
              <td>{f(r.score)}</td>
              <td className={isFail(r.achievement) ? 'fail' : ''}>{r.achievement ?? '–'}</td>
              <td>{r.rankGrade ?? '–'}</td>
              <td>{r.rank != null ? `${r.rank}${r.tied > 1 ? `(${r.tied})` : ''}/${r.enrolled ?? '–'}` : '–'}</td>
              <td>{f(r.z, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OneStudent({ meta, s, generatedAt, first }) {
  const tableChunks = chunk(s.rows, ROWS_PER_BLOCK)
  return (
    <>
      <div className={`pdf-block report-head${first ? '' : ' pdf-break-before'}`}>
        <div>
          <p className="rh-title">학기말 성적 리포트</p>
          <p className="rh-meta" style={{ textAlign: 'left', marginTop: 4 }}>{s.no}번 {s.name}</p>
        </div>
        <div className="rh-meta">
          {[meta.school, meta.grade ? `${meta.grade}학년` : null, meta.klass ? `${meta.klass.num}${meta.klass.kind}` : null].filter(Boolean).join(' ')}
          <br />생성일 {generatedAt}
        </div>
      </div>

      <div className="pdf-block">
        <h2>요약</h2>
        <div className="pdf-info-grid">
          <div className="cell"><div className="k">과목 수</div><div className="v">{s.rows.length}</div></div>
          <div className="cell"><div className="k">평균 원점수</div><div className="v">{f(s.avg)}</div></div>
          <div className="cell"><div className="k">미이수 위험</div><div className="v">{s.incomplete.length}과목</div></div>
          <div className="cell"><div className="k">조기경보</div><div className="v">{s.warnings.length ? '있음' : '없음'}</div></div>
        </div>
        {(s.incomplete.length > 0 || s.warnings.length > 0) && (
          <div className="pdf-badges" style={{ marginTop: 8 }}>
            {s.incomplete.length > 0 && <span className="pdf-badge crit">미이수 위험: {s.incomplete.join(', ')}</span>}
            {s.warnings.map((w, i) => <span key={i} className="pdf-badge warn">{w}</span>)}
          </div>
        )}
      </div>

      {tableChunks.map((rows, i) => (
        <SubjectTableBlock key={i} rows={rows} part={i + 1} total={tableChunks.length} breakBefore={false} />
      ))}

      {s.rows.some((r) => r.z != null) && (
        <div className="pdf-block">
          <h2>과목 강약 프로파일 (Z-score)</h2>
          <Radar rows={s.rows} />
          <p className="pdf-note">중심=학급 평균−3σ, 바깥쪽일수록 학급 평균 대비 강함(중간 고리=평균).</p>
        </div>
      )}
    </>
  )
}

export default function StudentReport({ report, innerRef }) {
  if (!report) return null
  return (
    <div className="pdf-report" ref={innerRef}>
      {report.students.map((s, i) => (
        <OneStudent key={i} meta={report.meta} s={s} generatedAt={report.generatedAt} first={i === 0} />
      ))}
    </div>
  )
}
