import { dynamicApi, unwrap } from '@/lib/supabaseQuery'

/**
 * The PopPIM Licensed lists. The database owns the step order; see shared-db
 * docs/business-rules/product-development-workflow.md, "PopPIM Licensed lists".
 */
export type BoardKind = 'project' | 'sku_concept' | 'sku_sampling' | 'admin'
export type SkuState = 'active' | 'discontinued' | 'dropped'

export interface LicensedList {
  id: string
  name: string
  kind: BoardKind
}

export interface ListColumn {
  key: string
  name: string
}

export interface ListCard {
  id: string
  name: string
  columnKey: string
  projectName: string | null
  activeSkuCount: number
  customerName: string | null
  licensorName: string | null
  propertyName: string | null
  itemNumber: string | null
  updatedAt: string
}

export interface ListPage {
  cards: ListCard[]
  next: { updatedAt: string; id: string } | null
}

const PAGE_SIZE = 200

export async function fetchLicensedLists(): Promise<LicensedList[]> {
  const rows = unwrap<Array<{ list_id: string; name: string; board_kind: BoardKind }>>(
    await dynamicApi().rpc('pm_list_boards'))
  return rows.map((row) => ({ id: row.list_id, name: row.name, kind: row.board_kind }))
}

export async function fetchListColumns(listId: string): Promise<ListColumn[]> {
  const rows = unwrap<Array<{ column_key: string; name: string }>>(
    await dynamicApi().rpc('pm_list_board_columns', { p_list_id: listId }))
  return rows.map((row) => ({ key: row.column_key, name: row.name }))
}

interface CardRow {
  product_id: string
  name: string
  column_key: string
  project_name: string | null
  active_sku_count: number | string
  company_name: string | null
  licensor_name: string | null
  property_name: string | null
  item_number: string | null
  updated_at: string
}

export async function fetchListPage(listId: string, search: string, after: ListPage['next'] = null): Promise<ListPage> {
  const rows = unwrap<CardRow[]>(await dynamicApi().rpc('pm_list_board_page', {
    p_list_id: listId,
    p_search: search.trim() || null,
    p_limit: PAGE_SIZE,
    p_after_updated_at: after?.updatedAt ?? null,
    p_after_id: after?.id ?? null,
  }))
  const last = rows.at(-1)
  return {
    cards: rows.map((row) => ({
      id: row.product_id,
      name: row.name,
      columnKey: row.column_key,
      projectName: row.project_name,
      activeSkuCount: Number(row.active_sku_count),
      customerName: row.company_name,
      licensorName: row.licensor_name,
      propertyName: row.property_name,
      itemNumber: row.item_number,
      updatedAt: row.updated_at,
    })),
    next: rows.length === PAGE_SIZE && last ? { updatedAt: last.updated_at, id: last.product_id } : null,
  }
}

export async function moveListCard(productId: string, listId: string, columnKey: string): Promise<void> {
  unwrap(await dynamicApi().rpc('pm_set_list_stage', {
    p_product_id: productId, p_list_id: listId, p_column_key: columnKey,
  }))
}

export async function addProjectSkus(projectId: string, itemIds: string[]): Promise<number> {
  return unwrap<unknown[]>(await dynamicApi().rpc('pm_add_project_skus', {
    p_project_product_id: projectId, p_item_ids: itemIds,
  })).length
}

export async function setSkuState(productId: string, state: SkuState): Promise<void> {
  unwrap(await dynamicApi().rpc('pm_set_sku_state', { p_product_id: productId, p_state: state }))
}

const MESSAGES: Record<string, string> = {
  PM_STEP_SKIPPED: 'That skips a step this product still needs. Move it to the next step.',
  PM_BACK_ONE_STEP_ONLY: 'Move back one step at a time, or straight to Ready to Submit.',
  PM_JOIN_NOT_READY: 'PPS Submitted needs both the concept approval and PPS Received.',
  PM_STEP_NOT_ON_LIST: 'This product does not use that step.',
  PM_PROJECT_FOLLOWS_SKUS: 'This project follows its SKUs. Move the SKUs in Licensing Management.',
  PM_PROJECT_NOT_AT_BUYER_PICKS: 'Move the project to Buyer Picks before adding SKUs.',
  PM_ITEM_NOT_CURRENT: 'One of these items is retired or a test item. Remove it and try again.',
  PM_SKU_ON_ANOTHER_PROJECT: 'This SKU is already active on another project.',
  PM_SKU_NOT_ACTIVE: 'This SKU was discontinued or dropped. Reload the board.',
  PM_ITEMS_1_TO_200: 'Choose between 1 and 200 SKUs.',
  PM_WRITE_NOT_ALLOWED: 'You can see this board but your role cannot change it.',
}

/** The database answers with a code; staff see a sentence. */
export function listErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : ''
  return MESSAGES[code] ?? 'The change was not saved. Reload and try again.'
}
