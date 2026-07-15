// (선택) 성장 추이 — 다학기 누적 분석. 2개 이상 학기 데이터가 있어야 활성화(기획서 6번 섹션).
export default function GrowthTrendTab({ semesterCount }) {
  return (
    <div className="tab-panel">
      <h2>성장 추이 (다학기 누적)</h2>
      <p className="note">
        현재 업로드된 학기 데이터: {semesterCount}개. 이 탭은 서로 다른 학기의 파일 세트를 2개 이상 업로드해야 의미 있는 비교가 가능합니다.
      </p>
      <p>학기별 원점수·석차등급·성취도 추이, 과목별 장기 성장/하락 패턴, 학년 진급에 따른 석차등급제 변경 구간 안내는 후속 단계에서 구현됩니다.</p>
    </div>
  )
}
