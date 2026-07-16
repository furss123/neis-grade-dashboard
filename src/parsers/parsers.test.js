import { describe, it, expect } from 'vitest'
import { parseArrayBuffer } from './index.js'
import { computeWeightedScore } from '../utils/analysis.js'
import { fixtureA, fixtureB, fixtureC, fixtureD, fixtureE, fixtureUnknown } from './testFixtures.js'

describe('판별(detection)', () => {
  it('5종 제목 문구로 A~E 판별, 그 외는 인식 불가', () => {
    expect(parseArrayBuffer(fixtureA(), 'a').type).toBe('A')
    expect(parseArrayBuffer(fixtureB(), 'b').type).toBe('B')
    expect(parseArrayBuffer(fixtureC(), 'c').type).toBe('C')
    expect(parseArrayBuffer(fixtureD(), 'd').type).toBe('D')
    expect(parseArrayBuffer(fixtureE(), 'e').type).toBe('E')
    const u = parseArrayBuffer(fixtureUnknown(), 'u')
    expect(u.type).toBeNull()
    expect(u.recognized).toBe(false)
  })
})

describe('A: 교과목별 일람표', () => {
  const r = parseArrayBuffer(fixtureA(), 'a')
  it('메타: 회차/교사', () => {
    expect(r.meta.examRound).toBe(1)
    expect(r.meta.teachers).toEqual(['홍길동', '김철수'])
    expect(r.meta.maxScore ?? 100).toBe(100)
  })
  it('번호×반 매트릭스', () => {
    expect(r.data.classes).toEqual([1, 2, 3])
    expect(r.data.rows).toHaveLength(2)
    expect(r.data.rows[0].scores).toEqual({ 1: 50.4, 2: 60.1, 3: 70.2 })
    expect(r.data.footer['평균'][1]).toBe(65.2)
  })
})

describe('B: 학급별 일람표 — 동적 과목 컬럼', () => {
  it('1차 2과목', () => {
    const r = parseArrayBuffer(fixtureB({ round: 1 }), 'b')
    expect(r.meta.examRound).toBe(1)
    expect(r.meta.klass).toEqual({ num: 4, kind: '반' })
    expect(r.data.subjects.map((s) => s.name)).toEqual(['공통국어1', '공통수학1'])
    expect(r.data.subjects[0].credit).toBe(4)
    expect(r.data.students).toHaveLength(2)
    expect(r.data.students[0]).toMatchObject({ no: 1, name: '김가나', scores: { 공통국어1: 80, 공통수학1: 60 } })
  })
  it('2차엔 과목이 하나 더(가변 컬럼)', () => {
    const r = parseArrayBuffer(fixtureB({ round: 2, extraSubject: true }), 'b2')
    expect(r.meta.examRound).toBe(2)
    expect(r.data.subjects.map((s) => s.name)).toEqual(['공통국어1', '공통수학1', '기술·가정'])
    expect(r.data.students[0].scores['기술·가정']).toBe(55)
  })
})

describe('C: 학기말 종합일람표 — 5행 블록', () => {
  const r = parseArrayBuffer(fixtureC(), 'c')
  it('과목/평균/분포', () => {
    expect(r.data.subjects.map((s) => s.name)).toEqual(['공통국어1', '공통수학1'])
    expect(r.data.subjects[0].avg).toBe(72.4)
    expect(r.data.subjects[0].distribution).toEqual({ A: 20, B: 30, C: 30, D: 15, E: 5 })
  })
  it('합계(원점수) 분해 + 성취도/석차/석차등급/수강자수', () => {
    const rec = r.data.students[0].subjects['공통국어1']
    expect(rec).toMatchObject({ rawSum: 67.25, score: 67, achievement: 'C', rankGrade: 4, rank: 157, enrolled: 235 })
  })
  it('미도달 라벨 보존', () => {
    expect(r.data.students[1].subjects['공통수학1'].achievement).toBe('미도달')
  })
})

describe('D: 전과목 일람표 — 가변 폭 + 원점수 공식', () => {
  const r = parseArrayBuffer(fixtureD(), 'd')
  const subj = r.data.subjects[0]
  it('과목/수행항목/반영비율', () => {
    expect(subj.name).toBe('공통국어1')
    expect(subj.credit).toBe(4)
    expect(subj.cols.perf.map((p) => p.name)).toEqual(['수행1', '수행2'])
    expect(subj.cols.perf.map((p) => p.weight)).toEqual([0.25, 0.15])
    expect(subj.weights).toMatchObject({ exam: 0.6, perf: 0.4, round1: 0.3, round2: 0.3 })
  })
  it('학생 레코드 + 원점수 = Σ(항목×비율) 일치', () => {
    const rec = r.data.students[0].subjects['공통국어1']
    expect(rec).toMatchObject({ round1: 60, round2: 60, rawSum: 76, score: 76, achievement: 'B', rankGrade: 3, rank: 100, enrolled: 235 })
    const weights = { round1: subj.weights.round1, round2: subj.weights.round2, perf: subj.cols.perf }
    expect(computeWeightedScore(rec, weights)).toBeCloseTo(76, 6)
  })
})

describe('E: 과목 정기/수행 — 강의실 반복', () => {
  const r = parseArrayBuffer(fixtureE(), 'e')
  it('과목/반영비율/강의실', () => {
    expect(r.data.subject).toMatchObject({ name: '통합사회1', credit: 3 })
    expect(r.data.weights.round1).toBe(0.3)
    expect(r.data.weights.perf.map((p) => p.weight)).toEqual([0.25, 0.15])
    expect(r.data.rooms).toHaveLength(2)
  })
  it('반/번호 파싱 + 강의실 배분', () => {
    expect(r.data.students).toHaveLength(3)
    expect(r.data.students[0]).toMatchObject({ cls: 1, no: 1, name: '고경남', round1: 50.4, round2: 70.1 })
    expect(r.data.rooms[0].count).toBe(2)
    expect(r.data.rooms[1].count).toBe(1)
  })
})
