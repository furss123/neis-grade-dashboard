import { useState } from 'react'
import './App.css'
import FileUpload from './components/FileUpload.jsx'
import FileList from './components/FileList.jsx'

function App() {
  const [files, setFiles] = useState([])

  return (
    <div className="app-shell">
      <header>
        <h1>나이스 성적 분석</h1>
        <p>나이스 다운로드 엑셀을 업로드하면 담임/교과 성적을 분석합니다. 데이터는 브라우저 안에서만 처리됩니다.</p>
      </header>
      <main>
        <FileUpload onParsed={(results) => setFiles((prev) => [...prev, ...results])} />
        <FileList files={files} onClear={() => setFiles([])} />
      </main>
    </div>
  )
}

export default App
