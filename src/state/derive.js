// 업로드된 ParsedFile[] → 탭별로 필요한 데이터 그룹핑 + 활성화 상태 계산.
// 파일 개수·학교/과목 수와 무관하게 동일 규칙 적용(기획서 5번 섹션).

function classNum(meta) {
  return meta?.klass?.num ?? null
}

/**
 * @param {Array} files parseArrayBuffer/parseFile 결과 배열(recognized 여부 무관)
 */
export function deriveTabData(files) {
  const ok = files.filter((f) => f.recognized)
  const byType = { A: [], B: [], C: [], D: [], E: [] }
  for (const f of ok) byType[f.type]?.push(f)

  const bRound1 = byType.B.filter((f) => f.meta.examRound === 1)
  const bRound2 = byType.B.filter((f) => f.meta.examRound === 2)
  const aRound1 = byType.A.filter((f) => f.meta.examRound === 1)
  const aRound2 = byType.A.filter((f) => f.meta.examRound === 2)

  // 담임 학기말: 같은 반의 C + D 매칭(반이 특정 안 되면 있는 것끼리 1:1로 봄)
  const homeroomFinal = byType.C.map((c) => {
    const d = byType.D.find((d) => classNum(d.meta) === classNum(c.meta)) || byType.D[0] || null
    return { c, d, klass: c.meta.klass }
  })

  // 교과 학기말: 과목별로 E 1개 + 매칭되는 C들(여러 반) 묶음
  const subjectKeys = [...new Set(byType.E.map((e) => e.data.subject?.key).filter(Boolean))]
  const subjectFinal = subjectKeys.map((key) => {
    const e = byType.E.find((f) => f.data.subject?.key === key)
    const cs = byType.C.filter((c) => c.data.subjects.some((s) => s.key === key))
    return { subjectKey: key, subjectName: e?.data.subject?.name ?? key, e, cs }
  })

  return {
    counts: { A: byType.A.length, B: byType.B.length, C: byType.C.length, D: byType.D.length, E: byType.E.length },
    homeroom: {
      round1: bRound1[0] || null,
      round2: bRound2[0] || null,
      final: homeroomFinal[0] || null,
    },
    subject: {
      round1: aRound1,
      round2: aRound2,
      final: subjectFinal,
    },
    unrecognized: files.filter((f) => !f.recognized),
  }
}

/**
 * 탭 활성화 여부. 기획서 5번 섹션 규칙.
 */
export function computeTabActivation(derived) {
  return {
    'homeroom-round1': !!derived.homeroom.round1,
    'homeroom-round2': !!derived.homeroom.round2,
    'homeroom-final': !!(derived.homeroom.final?.c || derived.homeroom.final?.d),
    'subject-round1': derived.subject.round1.length > 0,
    'subject-round2': derived.subject.round2.length > 0,
    'subject-final': derived.subject.final.length > 0,
  }
}
