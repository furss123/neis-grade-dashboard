// A4 블록 단위 PDF 생성. 각 .pdf-block은 그 자체로 완결되며 페이지 중간에서 잘리지 않는다.
// 전체 리포트를 한 캔버스로 찍어 픽셀로 자르는 방식은 표·카드가 잘려서 쓰지 않고,
// 블록별로 개별 렌더링 → 남은 여백과 다음 블록 높이를 비교해 배치(기획서 8번 섹션).
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'

const A4 = { w: 210, h: 297 } // mm
const MARGIN = 15 // mm
const GAP = 4 // 블록 사이 간격(mm)
const USABLE_W = A4.w - MARGIN * 2 // 180
const USABLE_H = A4.h - MARGIN * 2 // 267

/**
 * 리포트 DOM(.pdf-block 들 포함) → PDF.
 * @param {HTMLElement} reportEl
 * @param {{filename?:string, output?:'save'|'arraybuffer'|'datauristring', scale?:number, quality?:number}} opts
 */
export async function generatePdf(reportEl, { filename = 'report.pdf', output = 'save', scale = 1.6, quality = 0.85, onProgress } = {}) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const blocks = [...reportEl.querySelectorAll('.pdf-block')]
  let y = MARGIN
  let firstPlacement = true

  for (let bi = 0; bi < blocks.length; bi++) {
    const block = blocks[bi]
    const canvas = await html2canvas(block, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false })
    const imgH = canvas.height * (USABLE_W / canvas.width)
    const forceBreak = block.classList.contains('pdf-break-before')

    if (imgH <= USABLE_H) {
      // 일반 블록: 안 들어가면 새 페이지
      if (!firstPlacement && (forceBreak || y + imgH > MARGIN + USABLE_H)) {
        pdf.addPage()
        y = MARGIN
      }
      pdf.addImage(canvas.toDataURL('image/jpeg', quality), 'JPEG', MARGIN, y, USABLE_W, imgH)
      y += imgH + GAP
      firstPlacement = false
    } else {
      // 블록이 한 페이지보다 큼(예: 과목이 매우 많은 표) → 세로로 페이지 단위 슬라이스
      const pagePx = USABLE_H * (canvas.width / USABLE_W) // usable 한 페이지에 해당하는 캔버스 px
      let sy = 0
      while (sy < canvas.height) {
        if (!firstPlacement) pdf.addPage()
        const sliceH = Math.min(pagePx, canvas.height - sy)
        const slice = document.createElement('canvas')
        slice.width = canvas.width
        slice.height = sliceH
        slice.getContext('2d').drawImage(canvas, 0, sy, canvas.width, sliceH, 0, 0, canvas.width, sliceH)
        pdf.addImage(slice.toDataURL('image/jpeg', quality), 'JPEG', MARGIN, MARGIN, USABLE_W, sliceH * (USABLE_W / canvas.width))
        sy += sliceH
        firstPlacement = false
      }
      pdf.addPage()
      y = MARGIN
    }
    onProgress?.(bi + 1, blocks.length)
    await new Promise((r) => setTimeout(r, 0)) // 브라우저에 양보(대량 생성 시 응답성 유지)
  }

  if (output === 'arraybuffer') return pdf.output('arraybuffer')
  if (output === 'datauristring') return pdf.output('datauristring')
  pdf.save(filename)
  return null
}
