import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/lib/supabaseQuery', async () => ({
  dynamicApi: () => ({ rpc: mocks.rpc }),
  unwrap: (result: { data: unknown; error: { message: string } | null }) => {
    if (result.error) throw new Error(result.error.message)
    return result.data
  },
}))

import { addProjectSkus, fetchListPage, listErrorMessage, moveListCard } from './api'

const row = (id: string) => ({
  product_id: id, name: `Product ${id}`, column_key: 'sku:700', project_name: null, active_sku_count: '2',
  company_name: null, licensor_name: null, property_name: null, item_number: null, updated_at: '2026-12-31T00:00:00Z',
})

describe('Licensed lists', () => {
  beforeEach(() => mocks.rpc.mockReset())

  it('offers another page only when the page is full', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: [row('a')], error: null })
    const short = await fetchListPage('list', '  ')
    expect(short.next).toBeNull()
    expect(short.cards[0]).toMatchObject({ id: 'a', columnKey: 'sku:700', activeSkuCount: 2 })
    expect(mocks.rpc).toHaveBeenLastCalledWith('pm_list_board_page', expect.objectContaining({ p_search: null, p_after_id: null }))

    mocks.rpc.mockResolvedValueOnce({ data: Array.from({ length: 200 }, (_, i) => row(String(i))), error: null })
    const full = await fetchListPage('list', 'frame', { updatedAt: 'x', id: 'y' })
    expect(full.next).toEqual({ updatedAt: '2026-12-31T00:00:00Z', id: '199' })
    expect(mocks.rpc).toHaveBeenLastCalledWith('pm_list_board_page', expect.objectContaining({ p_search: 'frame', p_after_id: 'y' }))
  })

  it('passes a refused move on and explains it in words', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'PM_JOIN_NOT_READY' } })
    const error = await moveListCard('p', 'l', 'joined:1600').catch((e: unknown) => e)
    expect(listErrorMessage(error)).toBe('PPS Submitted needs both the concept approval and PPS Received.')
    expect(listErrorMessage(new Error('connection reset'))).toBe('The change was not saved. Reload and try again.')
  })

  it('reports how many SKUs were really added', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ product_id: 'n' }], error: null })
    expect(await addProjectSkus('p', ['a', 'b'])).toBe(1)
  })
})
