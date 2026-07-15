import { useCallback, useRef, useState } from 'react'
import { parseFile } from '../parsers/index.js'

// 최소 업로드 UI(2단계 검증용). 디자인은 6단계에서.
export default function FileUpload({ onParsed }) {
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)

  const handleFiles = useCallback(
    async (fileList) => {
      const files = [...fileList].filter((f) => /\.xlsx?$/i.test(f.name))
      if (!files.length) return
      setBusy(true)
      const results = []
      for (const f of files) {
        try {
          results.push(await parseFile(f))
        } catch (err) {
          results.push({ type: null, recognized: false, typeLabel: '읽기 실패', fileName: f.name, meta: null, data: null, warnings: [String(err.message || err)] })
        }
      }
      setBusy(false)
      onParsed?.(results)
    },
    [onParsed],
  )

  return (
    <div
      className={`dropzone${dragOver ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files) }}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        multiple
        hidden
        onChange={(e) => handleFiles(e.target.files)}
      />
      <p className="dz-title">나이스 엑셀 파일을 여기에 끌어다 놓거나 클릭해서 선택</p>
      <p className="dz-sub">{busy ? '분석 중…' : '여러 개 동시 업로드 가능 · 파일은 브라우저 밖으로 전송되지 않습니다'}</p>
    </div>
  )
}
