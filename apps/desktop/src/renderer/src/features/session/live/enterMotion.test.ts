import { describe, expect, it } from 'vitest'
import type { Item } from '@pixelsky/protocol'
import { newItemIds } from './enterMotion'

const a = (id: string): Item => ({ kind: 'assistant', id, text: '', status: 'completed' })

describe('newItemIds', () => {
  it('刚打开时不算新的；之后只算多出来的 id', () => {
    expect(newItemIds(null, [a('1'), a('2')])).toEqual([])
    expect(newItemIds(new Set(['1', '2']), [a('1'), a('2'), a('3')])).toEqual(['3'])
  })
  it('整批换掉（换了会话）不算新出现', () => {
    expect(newItemIds(new Set(['1', '2']), [a('x'), a('y')])).toEqual([])
    expect(newItemIds(new Set(), [a('x')])).toEqual(['x'])
  })

  it('往前补出来的更早条目不算', () => {
    expect(newItemIds(new Set(['3']), [a('1'), a('2'), a('3')])).toEqual([])
    expect(newItemIds(new Set(['3']), [a('1'), a('3'), a('4')])).toEqual(['4'])
  })
})
