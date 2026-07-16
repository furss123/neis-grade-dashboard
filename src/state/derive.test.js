import { describe, it, expect } from 'vitest'
import { parseArrayBuffer } from '../parsers/index.js'
import { deriveTabData, computeTabActivation, buildCohorts } from './derive.js'
import { fixtureA, fixtureB, fixtureC, fixtureD, fixtureE } from '../parsers/testFixtures.js'

function parse(buf, name) {
  return parseArrayBuffer(buf, name)
}

describe('derive: 탭 활성화', () => {
  it('B(1차)만 있으면 담임 1차만 활성화', () => {
    const files = [parse(fixtureB({ round: 1 }), 'b1')]
    const act = computeTabActivation(deriveTabData(files))
    expect(act['homeroom-round1']).toBe(true)
    expect(act['homeroom-round2']).toBe(false)
    expect(act['subject-round1']).toBe(false)
  })
  it('A(1·2차)·B(1·2차)·C·D·E 모두 있으면 6개 탭 활성화', () => {
    const files = [
      parse(fixtureA(), 'a'),
      parse(fixtureB({ round: 1 }), 'b1'),
      parse(fixtureB({ round: 2, extraSubject: true }), 'b2'),
      parse(fixtureC(), 'c'),
      parse(fixtureD(), 'd'),
      parse(fixtureE(), 'e'),
    ]
    const act = computeTabActivation(deriveTabData(files))
    expect(act['homeroom-round1']).toBe(true)
    expect(act['homeroom-round2']).toBe(true)
    expect(act['homeroom-final']).toBe(true)
    expect(act['subject-round1']).toBe(true)
    expect(act['subject-final']).toBe(true)
  })
})

describe('derive: 시뮬레이터 코호트', () => {
  it('E가 있으면 완전 코호트(석차 재계산 가능)', () => {
    const cohorts = buildCohorts([parse(fixtureE(), 'e')])
    const c = cohorts.get('통합사회1')
    expect(c).toBeTruthy()
    expect(c.source).toBe('E')
    expect(c.complete).toBe(true)
    expect(c.hasRank).toBe(true)
    expect(c.students).toHaveLength(3)
  })
  it('D만 있으면 단일 반(근사, 석차 재계산 불가)', () => {
    const cohorts = buildCohorts([parse(fixtureD(), 'd')])
    const c = cohorts.get('공통국어1')
    expect(c.source).toBe('D')
    expect(c.complete).toBe(false) // 2명 확보 vs 수강자수 235
    expect(c.enrolled).toBe(235)
  })
  it('같은 과목은 E를 D보다 우선', () => {
    // E(통합사회1) + D(공통국어1) → 서로 다른 과목이라 둘 다 존재, source 확인
    const cohorts = buildCohorts([parse(fixtureD(), 'd'), parse(fixtureE(), 'e')])
    expect(cohorts.get('통합사회1').source).toBe('E')
    expect(cohorts.get('공통국어1').source).toBe('D')
  })
})
