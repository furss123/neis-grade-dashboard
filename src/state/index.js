// 업로드된 파일 → 정규화 데이터 모델 → 탭 활성화 상태 관리. 4단계에서 확장.
import { DEFAULT_THRESHOLDS } from '../utils/analysis.js'

export const TABS = [
  'homeroom-round1',
  'homeroom-round2',
  'homeroom-final',
  'subject-round1',
  'subject-round2',
  'subject-final',
  'growth-trend',
]

// 분석 기준 기본값(설정 화면에서 조정). 등급제(5|9)는 학년/교육과정에 따라 사용자가 선택.
export const DEFAULT_SETTINGS = {
  ...DEFAULT_THRESHOLDS,
  gradeSystem: 5, // 2025+ 고1 기본. 이전 학년은 9.
}
