const TAB_META = [
  { key: 'homeroom-round1', label: '담임 · 1차 시험' },
  { key: 'homeroom-round2', label: '담임 · 2차 시험' },
  { key: 'homeroom-final', label: '담임 · 학기말' },
  { key: 'subject-round1', label: '교과 · 1차 시험' },
  { key: 'subject-round2', label: '교과 · 2차 시험' },
  { key: 'subject-final', label: '교과 · 학기말' },
  { key: 'growth-trend', label: '성장 추이' },
]

export default function TabNav({ activation, active, onChange }) {
  return (
    <nav className="tabnav">
      {TAB_META.map((t) => (
        <button
          key={t.key}
          type="button"
          className={`tabnav-btn${active === t.key ? ' active' : ''}${!activation[t.key] && t.key !== 'growth-trend' ? ' disabled' : ''}`}
          disabled={!activation[t.key] && t.key !== 'growth-trend'}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </nav>
  )
}

export { TAB_META }
