import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { MoreHorizontal, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { TaskDetailModal } from '@/components/TaskDetailModal'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { productToSummary } from '@/domain/products/adapters'
import { stageColor } from '@/domain/products/presentation'
import type { ProductSummary } from '@/domain/products/types'
import { fetchPipelineProductById } from '@/features/pipeline/api'
import { useAppState } from '@/lib/appState'
import { AddSkusSheet } from './AddSkusSheet'
import {
  fetchLicensedLists, fetchListColumns, fetchListPage, listErrorMessage, moveListCard, setSkuState,
  type LicensedList, type ListCard, type ListColumn, type ListPage, type SkuState,
} from './api'

const BUYER_PICKS = 'project:600'

export function LicensedListsPage() {
  const { searchQuery } = useAppState()
  const [lists, setLists] = useState<LicensedList[]>([])
  const [listId, setListId] = useState<string | null>(null)
  const [columns, setColumns] = useState<ListColumn[]>([])
  const [cards, setCards] = useState<ListCard[]>([])
  const [next, setNext] = useState<ListPage['next']>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [dragging, setDragging] = useState<ListCard | null>(null)
  const [openTask, setOpenTask] = useState<ProductSummary | null>(null)
  const [addingTo, setAddingTo] = useState<ListCard | null>(null)
  const [search, setSearch] = useState(searchQuery)
  const version = useRef(0)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))
  const list = lists.find((entry) => entry.id === listId) ?? null

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchQuery), 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    fetchLicensedLists()
      .then((rows) => { setLists(rows); setListId(rows[0]?.id ?? null); if (!rows.length) setState('ready') })
      .catch((error) => { console.error(error); setState('error') })
  }, [])

  const load = useCallback(async () => {
    if (!listId) return
    const mine = ++version.current
    try {
      const [cols, page] = await Promise.all([fetchListColumns(listId), fetchListPage(listId, search)])
      if (mine !== version.current) return
      setColumns(cols)
      setCards(page.cards)
      setNext(page.next)
      setState('ready')
    } catch (error) {
      console.error(error)
      if (mine === version.current) setState('error')
    }
  }, [listId, search])

  useEffect(() => { queueMicrotask(() => void load()) }, [load])

  async function loadMore() {
    if (!listId || !next) return
    const mine = version.current
    try {
      const page = await fetchListPage(listId, search, next)
      if (mine !== version.current) return
      setCards((current) => [...new Map([...current, ...page.cards].map((card) => [card.id, card])).values()])
      setNext(page.next)
    } catch (error) {
      console.error(error)
      toast.error('Could not load more products.')
    }
  }

  async function move(card: ListCard, columnKey: string) {
    if (!listId || card.columnKey === columnKey) return
    const place = (key: string) =>
      setCards((current) => current.map((entry) => (entry.id === card.id ? { ...entry, columnKey: key } : entry)))
    place(columnKey)
    try {
      await moveListCard(card.id, listId, columnKey)
    } catch (error) {
      place(card.columnKey)
      toast.error(listErrorMessage(error))
    }
  }

  async function changeState(card: ListCard, next: SkuState) {
    try {
      await setSkuState(card.id, next)
      setCards((current) => current.filter((entry) => entry.id !== card.id))
      toast.success(`${card.name} was ${next}.`, {
        action: {
          label: 'Undo',
          onClick: () => void setSkuState(card.id, 'active').then(load).catch((error) => toast.error(listErrorMessage(error))),
        },
      })
    } catch (error) {
      toast.error(listErrorMessage(error))
    }
  }

  async function open(card: ListCard) {
    try {
      const product = await fetchPipelineProductById(card.id)
      if (product) setOpenTask(productToSummary(product))
    } catch (error) {
      console.error(error)
      toast.error('Could not open this product.')
    }
  }

  const byColumn = useMemo(() => {
    const map = new Map<string, ListCard[]>()
    for (const card of cards) map.set(card.columnKey, [...(map.get(card.columnKey) ?? []), card])
    return map
  }, [cards])

  function onDragEnd(event: DragEndEvent) {
    setDragging(null)
    const card = cards.find((entry) => entry.id === event.active.id)
    if (card && event.over) void move(card, String(event.over.id))
  }

  const actions = { list, columns, open, move, changeState, addSkus: setAddingTo }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex shrink-0 flex-wrap gap-1 px-6 pt-4" role="tablist" aria-label="Licensed lists">
        {lists.map((entry) => (
          <button
            key={entry.id}
            role="tab"
            aria-selected={entry.id === listId}
            onClick={() => { if (entry.id !== listId) { setListId(entry.id); setCards([]); setNext(null); setState('loading') } }}
            className="rounded-lg px-3 py-1.5 text-[13px] font-medium"
            style={entry.id === listId ? { background: '#E4F1FF', color: '#1B2840' } : { color: '#5A6883' }}
          >
            {entry.name}
          </button>
        ))}
      </div>

      {state !== 'ready' ? (
        <div className="flex flex-1 items-center justify-center text-sm" role="status" style={{ color: '#5A6883' }}>
          {state === 'loading' ? 'Loading list…' : (
            <span>This list could not load. <button className="font-semibold underline" onClick={() => void load()}>Try again</button></span>
          )}
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={(event) => setDragging(cards.find((entry) => entry.id === event.active.id) ?? null)}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDragging(null)}
        >
          <div className="flex min-h-0 flex-1 gap-[14px] overflow-x-auto px-6 py-4">
            {columns.map((column) => (
              <Column key={column.key} column={column} cards={byColumn.get(column.key) ?? []} actions={actions} />
            ))}
          </div>
          <DragOverlay>{dragging && <CardBody card={dragging} />}</DragOverlay>
        </DndContext>
      )}

      {next && (
        <button className="shrink-0 border-t py-2 text-[12px] font-semibold" style={{ borderColor: '#EAEEF5', color: '#1B2840' }} onClick={() => void loadMore()}>
          Showing the {cards.length.toLocaleString()} most recent. Load more
        </button>
      )}

      <TaskDetailModal task={openTask} onClose={() => { setOpenTask(null); void load() }} />
      {addingTo && (
        <AddSkusSheet project={addingTo} onClose={() => setAddingTo(null)} onAdded={() => { setAddingTo(null); void load() }} />
      )}
    </div>
  )
}

interface CardActions {
  list: LicensedList | null
  columns: ListColumn[]
  open: (card: ListCard) => void
  move: (card: ListCard, columnKey: string) => void
  changeState: (card: ListCard, state: SkuState) => void
  addSkus: (card: ListCard) => void
}

function Column({ column, cards, actions }: { column: ListColumn; cards: ListCard[]; actions: CardActions }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key })
  return (
    <section
      ref={setNodeRef}
      aria-label={column.name}
      className="flex w-[280px] shrink-0 flex-col rounded-xl"
      style={{ background: isOver ? '#E4F1FF' : '#F6F8FC' }}
    >
      <div className="flex items-center gap-2 px-3 py-3">
        <span className="size-2 shrink-0 rounded-full" style={{ background: stageColor(column.name).dot }} />
        <h2 className="text-[14px] font-bold" style={{ color: '#1B2840' }}>{column.name}</h2>
        <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: '#EAEEF5', color: '#5A6883' }}>{cards.length}</span>
      </div>
      <div className="flex min-h-2 flex-col gap-[9px] overflow-y-auto px-2 pb-3">
        {cards.map((card) => <DraggableCard key={card.id} card={card} actions={actions} />)}
      </div>
    </section>
  )
}

function DraggableCard({ card, actions }: { card: ListCard; actions: CardActions }) {
  const followsSkus = card.activeSkuCount > 0
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id, disabled: followsSkus })
  const kind = actions.list?.kind
  const isSku = kind === 'sku_concept' || kind === 'sku_sampling'
  const canAddSkus = kind === 'project' && (followsSkus || card.columnKey === BUYER_PICKS)
  // A project card only has its own steps; the later ones come from its SKUs.
  const targets = actions.columns.filter((column) =>
    column.key !== card.columnKey && (kind !== 'project' || column.key.startsWith('project:')))
  return (
    <div ref={setNodeRef} className="relative" style={{ opacity: isDragging ? 0.4 : 1 }}>
      <div {...listeners} {...attributes} onClick={() => actions.open(card)} onKeyDown={(event) => { if (event.key === 'Enter') actions.open(card) }}>
        <CardBody card={card} />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={`Actions for ${card.name}`} className="absolute right-1.5 top-1.5 rounded p-1 hover:bg-[#EAEEF5]" style={{ color: '#5A6883' }}>
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
          {canAddSkus && <DropdownMenuItem onSelect={() => actions.addSkus(card)}><Plus className="size-4" /> Add SKUs</DropdownMenuItem>}
          {isSku && <DropdownMenuItem onSelect={() => actions.changeState(card, 'discontinued')}>Discontinued by the licensor</DropdownMenuItem>}
          {isSku && <DropdownMenuItem onSelect={() => actions.changeState(card, 'dropped')}>Dropped by the buyer</DropdownMenuItem>}
          {!followsSkus && <DropdownMenuLabel>Move to</DropdownMenuLabel>}
          {!followsSkus && targets.map((column) => (
            <DropdownMenuItem key={column.key} onSelect={() => actions.move(card, column.key)}>{column.name}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function CardBody({ card }: { card: ListCard }) {
  const context = [card.customerName, card.licensorName, card.propertyName].filter(Boolean).join(' · ')
  return (
    <div className="cursor-pointer rounded-lg border bg-white p-3 pr-8 text-left shadow-sm" style={{ borderColor: '#EAEEF5' }}>
      <div className="line-clamp-2 text-[13px] font-semibold" style={{ color: '#1B2840' }}>{card.name}</div>
      {context && <div className="mt-1 text-[12px]" style={{ color: '#5A6883' }}>{context}</div>}
      {card.projectName && <div className="mt-1 text-[12px]" style={{ color: '#5A6883' }}>Project: {card.projectName}</div>}
      {card.activeSkuCount > 0 && (
        <div className="mt-1 text-[12px]" style={{ color: '#5A6883' }}>
          {card.activeSkuCount} {card.activeSkuCount === 1 ? 'SKU' : 'SKUs'}, shown at the earliest step
        </div>
      )}
    </div>
  )
}
