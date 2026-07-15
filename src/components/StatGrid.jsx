// 통계 요약 카드 그리드(응시자수/평균/표준편차/최고/최저 등).
export default function StatGrid({ items }) {
  return (
    <div className="stat-grid">
      {items.map(({ label, value }, i) => (
        <div className="stat-card" key={i}>
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value ?? '–'}</div>
        </div>
      ))}
    </div>
  )
}

export function fmt(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '–'
  return Number(n).toFixed(digits)
}
