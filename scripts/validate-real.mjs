// 실데이터 회귀 검증(로컬 전용) — 실제 나이스 파일을 저장소에 넣지 않고,
// 지정한 폴더의 .xlsx를 읽어 나이스 자체 값과 계산 결과를 대조한다.
//
//   node scripts/validate-real.mjs <파일들이 있는 폴더>
//   REAL_DATA_DIR=/path node scripts/validate-real.mjs
//
// 파일이 없으면 건너뛰고(정상 종료), 불일치가 있으면 종료코드 1.
import fs from 'node:fs'
import path from 'node:path'
import { parseArrayBuffer } from '../src/parsers/index.js'
import { computeWeightedScore } from '../src/utils/analysis.js'
import { rankToGrade } from '../src/utils/grading.js'
import { mean } from '../src/utils/stats.js'

const dir = process.argv[2] || process.env.REAL_DATA_DIR
if (!dir) {
  console.log('실데이터 폴더가 지정되지 않아 건너뜁니다. 사용법: node scripts/validate-real.mjs <폴더>')
  process.exit(0)
}

function walk(d) {
  const out = []
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else if (/\.xlsx?$/i.test(e.name)) out.push(p)
  }
  return out
}

if (!fs.existsSync(dir)) {
  console.log(`폴더 없음: ${dir} — 건너뜁니다.`)
  process.exit(0)
}

const files = walk(dir)
if (!files.length) {
  console.log(`${dir} 에 xlsx 없음 — 건너뜁니다.`)
  process.exit(0)
}

const toAB = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
const parsed = files.map((f) => ({ f, r: parseArrayBuffer(toAB(fs.readFileSync(f)), path.basename(f)) }))

console.log(`\n■ ${files.length}개 파일 판별`)
for (const { f, r } of parsed) console.log(`  ${r.type ?? '?'}  ${path.basename(f)}${r.warnings?.length ? '  ⚠ ' + r.warnings.join(', ') : ''}`)

let fails = 0
const check = (name, ok, total, detail) => {
  const bad = total - ok
  fails += bad
  console.log(`  ${bad === 0 ? '✓' : '✗'} ${name}: ${ok}/${total}${detail && bad ? '\n' + detail : ''}`)
}

// 1) B 학급평균 vs footer 평균
console.log('\n■ B: 학급평균 대조')
for (const { r } of parsed.filter((p) => p.r.type === 'B')) {
  let ok = 0, total = 0, det = []
  for (const s of r.data.subjects) {
    const neis = r.data.footer['평균']?.bySubject?.[s.key]
    const calc = mean(r.data.students.map((st) => st.scores[s.key]))
    if (neis == null || calc == null) continue
    total++
    if (Math.abs(calc - neis) <= 0.1) ok++
    else det.push(`      ${s.name}: calc=${calc.toFixed(2)} vs ${neis}`)
  }
  if (total) check(`${r.meta.klass?.num}반 ${r.meta.examRound}차`, ok, total, det.join('\n'))
}

// 2) D 원점수 공식 + 석차등급
console.log('\n■ D: 원점수 공식 & 석차등급')
for (const { r } of parsed.filter((p) => p.r.type === 'D')) {
  let sOk = 0, sTot = 0, gOk = 0, gTot = 0, det = []
  for (const stu of r.data.students) {
    for (const subj of r.data.subjects) {
      const rec = stu.subjects[subj.key]
      if (!rec) continue
      if (rec.rawSum != null) {
        const w = { round1: subj.weights.round1, round2: subj.weights.round2, perf: subj.cols.perf }
        const calc = computeWeightedScore(rec, w)
        sTot++
        if (calc != null && Math.abs(calc - rec.rawSum) <= 0.05) sOk++
        else if (det.length < 6) det.push(`      원점수 ${stu.name}/${subj.name}: ${calc?.toFixed(2)} vs ${rec.rawSum}`)
      }
      if (rec.rankGrade != null && rec.rank != null && rec.enrolled != null) {
        gTot++
        if (rankToGrade(rec.rank, rec.enrolled, { system: 5, tied: rec.tied ?? 1 }) === rec.rankGrade) gOk++
        else if (det.length < 6) det.push(`      등급 ${stu.name}/${subj.name}: 석차${rec.rank}/${rec.enrolled}`)
      }
    }
  }
  check('원점수 공식', sOk, sTot, det.join('\n'))
  check('석차등급(5등급)', gOk, gTot, det.join('\n'))
}

// 3) E 원점수 산출 vs D(이름 매칭, 동명이인 제외)
console.log('\n■ E↔D: 원점수 산출 교차검증')
for (const { r: e } of parsed.filter((p) => p.r.type === 'E')) {
  const key = e.data.subject?.key
  const dFile = parsed.find((p) => p.r.type === 'D' && p.r.data.subjects.some((s) => s.key === key))?.r
  if (!dFile) continue
  const dSubj = dFile.data.subjects.find((s) => s.key === key)
  const dByName = new Map(), dDup = new Set()
  for (const stu of dFile.data.students) {
    const sc = stu.subjects[dSubj.key]?.score
    if (sc == null) continue
    if (dByName.has(stu.name)) dDup.add(stu.name)
    dByName.set(stu.name, sc)
  }
  const eDup = new Set(), eSeen = new Set()
  for (const s of e.data.students) { if (eSeen.has(s.name)) eDup.add(s.name); eSeen.add(s.name) }
  let ok = 0, total = 0, det = []
  for (const s of e.data.students) {
    if (dDup.has(s.name) || eDup.has(s.name) || !dByName.has(s.name)) continue
    total++
    const calc = Math.round(computeWeightedScore(s, e.data.weights))
    if (calc === dByName.get(s.name)) ok++
    else if (det.length < 6) det.push(`      ${s.name}: ${calc} vs ${dByName.get(s.name)}`)
  }
  if (total) check(`${e.data.subject.name}`, ok, total, det.join('\n'))
}

console.log(fails === 0 ? '\n✅ 실데이터 회귀: 전부 통과' : `\n❌ 실데이터 회귀: ${fails}건 불일치`)
process.exit(fails === 0 ? 0 : 1)
