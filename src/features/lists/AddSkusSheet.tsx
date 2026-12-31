import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { itemLabel, searchCanonicalItems, type CanonicalItem } from '@/features/product-detail/itemLink'
import { addProjectSkus, listErrorMessage, type ListCard } from './api'

/** Pick the SKUs a buyer chose, from the current Item Library, and add them to the project. */
export function AddSkusSheet({ project, onClose, onAdded }: { project: ListCard; onClose: () => void; onAdded: () => void }) {
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<CanonicalItem[]>([])
  const [searching, setSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<CanonicalItem[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      if (!term.trim()) { setResults([]); setSearching(false); setFailed(false); return }
      setSearching(true)
      searchCanonicalItems(term)
        .then((page) => { if (current) { setResults(page.items); setFailed(false) } })
        .catch((error) => { console.error(error); if (current) { setResults([]); setFailed(true) } })
        .finally(() => { if (current) setSearching(false) })
    }, 300)
    return () => { current = false; clearTimeout(timer) }
  }, [term])

  async function add() {
    setSaving(true)
    try {
      const added = await addProjectSkus(project.id, chosen.map((item) => item.item_id))
      const already = chosen.length - added
      toast.success(`${added} ${added === 1 ? 'SKU' : 'SKUs'} added.${already ? ` ${already} already on this project.` : ''}`)
      onAdded()
    } catch (error) {
      toast.error(listErrorMessage(error))
      setSaving(false)
    }
  }

  const chosenIds = new Set(chosen.map((item) => item.item_id))
  const available = results.filter((item) => !chosenIds.has(item.item_id))

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Add SKUs</SheetTitle>
          <SheetDescription>{project.name}</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4">
          <Input autoFocus aria-label="Search the Item Library" placeholder="Item number or description" value={term} onChange={(event) => setTerm(event.target.value)} />
          {chosen.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Chosen SKUs">
              {chosen.map((item) => (
                <li key={item.item_id}>
                  <button className="flex items-center gap-1 rounded-md bg-[#E4F1FF] px-2 py-1 text-[12px] font-semibold text-[#1B2840]" aria-label={`Remove ${item.item_number}`} onClick={() => setChosen((current) => current.filter((entry) => entry.item_id !== item.item_id))}>
                    {item.item_number} <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
            {available.map((item) => (
              <li key={item.item_id}>
                <button disabled={item.is_current === false} className="w-full px-1 py-2 text-left text-sm hover:bg-muted disabled:opacity-50" onClick={() => setChosen((current) => [...current, item])}>
                  <span className="block font-medium">{itemLabel(item)}</span>
                  {item.description && <span className="block text-[13px] text-muted-foreground">{item.description}</span>}
                </button>
              </li>
            ))}
          </ul>
          <p role="status" className="text-sm text-muted-foreground">
            {searching ? 'Searching…' : failed ? 'The Item Library could not be searched. Try again.' : term.trim() && results.length === 0 ? 'No items found.' : ''}
          </p>
        </div>
        <div className="border-t p-4">
          <button disabled={!chosen.length || saving} onClick={() => void add()} className="w-full rounded-md bg-[#0074CC] py-2 text-sm font-semibold text-white disabled:opacity-50">
            {saving ? 'Adding…' : chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'SKU' : 'SKUs'}` : 'Choose SKUs to add'}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
