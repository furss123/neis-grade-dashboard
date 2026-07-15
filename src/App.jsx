import { useMemo, useState } from 'react'
import './App.css'
import FileUpload from './components/FileUpload.jsx'
import FileList from './components/FileList.jsx'
import TabNav from './components/TabNav.jsx'
import HomeroomRoundTab from './tabs/HomeroomRoundTab.jsx'
import HomeroomFinalTab from './tabs/HomeroomFinalTab.jsx'
import SubjectRoundTab from './tabs/SubjectRoundTab.jsx'
import SubjectFinalTab from './tabs/SubjectFinalTab.jsx'
import GrowthTrendTab from './tabs/GrowthTrendTab.jsx'
import { deriveTabData, computeTabActivation, buildCohorts } from './state/derive.js'
import { DEFAULT_SETTINGS } from './state/index.js'

function App() {
  const [files, setFiles] = useState([])
  const [activeTab, setActiveTab] = useState('homeroom-round1')
  const settings = DEFAULT_SETTINGS

  const derived = useMemo(() => deriveTabData(files), [files])
  const activation = useMemo(() => computeTabActivation(derived), [derived])
  const cohorts = useMemo(() => buildCohorts(files), [files])

  function handleParsed(results) {
    setFiles((prev) => [...prev, ...results])
  }

  function renderTab() {
    switch (activeTab) {
      case 'homeroom-round1':
        return derived.homeroom.round1 ? <HomeroomRoundTab file={derived.homeroom.round1} round={1} /> : <EmptyTab need="B(1차 정기시험 학급별 일람표)" />
      case 'homeroom-round2':
        return derived.homeroom.round2 ? <HomeroomRoundTab file={derived.homeroom.round2} prevFile={derived.homeroom.round1} round={2} /> : <EmptyTab need="B(2차 정기시험 학급별 일람표)" />
      case 'homeroom-final':
        return (derived.homeroom.final?.c || derived.homeroom.final?.d) ? (
          <HomeroomFinalTab
            c={derived.homeroom.final?.c}
            d={derived.homeroom.final?.d}
            round1B={derived.homeroom.round1}
            round2B={derived.homeroom.round2}
            settings={settings}
            cohorts={cohorts}
          />
        ) : <EmptyTab need="C(학기말 성적 종합일람표) 또는 D(전과목 성적 일람표)" />
      case 'subject-round1':
        return derived.subject.round1.length ? <SubjectRoundTab files={derived.subject.round1} round={1} /> : <EmptyTab need="A(1차 정기시험 교과목별 일람표)" />
      case 'subject-round2':
        return derived.subject.round2.length ? <SubjectRoundTab files={derived.subject.round2} prevFiles={derived.subject.round1} round={2} /> : <EmptyTab need="A(2차 정기시험 교과목별 일람표)" />
      case 'subject-final':
        return derived.subject.final.length ? <SubjectFinalTab group={derived.subject.final[0]} settings={settings} cohorts={cohorts} /> : <EmptyTab need="E(과목 정기시험/수행평가 성적 일람표)" />
      case 'growth-trend':
        return <GrowthTrendTab semesterCount={files.length ? 1 : 0} />
      default:
        return null
    }
  }

  return (
    <div className="app-shell">
      <header>
        <h1>나이스 성적 분석</h1>
        <p>나이스 다운로드 엑셀을 업로드하면 담임/교과 성적을 분석합니다. 데이터는 브라우저 안에서만 처리됩니다.</p>
      </header>
      <main>
        <FileUpload onParsed={handleParsed} />
        <FileList files={files} onClear={() => setFiles([])} />

        {files.length > 0 && (
          <>
            <TabNav activation={activation} active={activeTab} onChange={setActiveTab} />
            {renderTab()}
          </>
        )}
      </main>
    </div>
  )
}

function EmptyTab({ need }) {
  return (
    <div className="tab-panel">
      <p className="note">이 탭을 활성화하려면 {need} 파일이 필요합니다.</p>
    </div>
  )
}

export default App
