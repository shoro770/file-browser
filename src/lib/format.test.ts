import { describe, expect, it } from 'vitest'
import { describeContents, describeFilteredCount } from './format'

describe('describeContents', () => {
  it('says Empty at zero', () => expect(describeContents(0, 0)).toBe('Empty'))
  it('uses singular and plural forms', () => {
    expect(describeContents(1, 0)).toBe('1 folder')
    expect(describeContents(0, 1)).toBe('1 file')
    expect(describeContents(2, 3)).toBe('2 folders, 3 files')
    expect(describeContents(1, 2)).toBe('1 folder, 2 files')
  })
})

describe('describeFilteredCount', () => {
  it('says No items when there is nothing to show', () => {
    expect(describeFilteredCount(0, 0)).toBe('No items')
  })
  it('gives the plain total when nothing is filtered out', () => {
    expect(describeFilteredCount(1, 1)).toBe('1 item')
    expect(describeFilteredCount(10, 10)).toBe('10 items')
  })
  it('gives shown of total when a filter hides items', () => {
    expect(describeFilteredCount(3, 10)).toBe('3 of 10 items')
    expect(describeFilteredCount(0, 5)).toBe('0 of 5 items')
    expect(describeFilteredCount(1, 2)).toBe('1 of 2 items')
  })
})
