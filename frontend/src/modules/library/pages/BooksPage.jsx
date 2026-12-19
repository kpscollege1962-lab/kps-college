import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Plus, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { addCopiesService, bookService, booksService, createBookService, updateBookService, updateCopyService } from '../api/library.api'
import { COPY_STATUS, fmtDay, rs } from '../utils/libraryFormat'

// Books & stock: the catalogue (titles) with their copies (each with an accession number). Add a
// book with N copies (numbered automatically, or typed), add more copies later, mark a copy lost /
// damaged / withdrawn (stock record). URL-less filters: search (title, author, ISBN, accession no.),
// category, only available.
export default function BooksPage() {
  const { campusId, canWrite } = useOutletContext()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState(null)
  const params = { ...(q ? { q } : {}), ...(category !== 'all' ? { category } : {}), ...(onlyAvailable ? { available: true } : {}) }
  const list = useFeeQuery(`${campusId}|lib-books|${JSON.stringify(params)}`, () => booksService(campusId, params))
  const books = list.data?.books ?? []
  const categories = list.data?.categories ?? []
  const totals = books.reduce((t, b) => ({ copies: t.copies + b.copies.total, available: t.available + b.copies.available, issued: t.issued + b.copies.issued }), { copies: 0, available: 0, issued: 0 })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()) }}>
          <Input className="h-8 w-64" value={text} onChange={(e) => setText(e.target.value)} placeholder="Title, author, ISBN or accession no." />
          <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
        </form>
        <Select value={category} onValueChange={(v) => v && setCategory(v)}>
          <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => (v === 'all' ? 'Every category' : v)}</SelectValue></SelectTrigger>
          <SelectContent><SelectItem value="all">Every category</SelectItem>{categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm"><Switch checked={onlyAvailable} onCheckedChange={setOnlyAvailable} />Only available</label>
        <span className="text-xs text-muted-foreground">{books.length} title(s) · {totals.copies} copies · {totals.available} available · {totals.issued} lent out</span>
        {canWrite && <Button type="button" size="sm" className="ml-auto" onClick={() => setAdding(true)}><Plus className="mr-1 size-3.5" />Add book</Button>}
      </div>
      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && !books.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No books{q || category !== 'all' ? ' match' : ' yet'}.{canWrite && !q ? ' Press “Add book”.' : ''}</div>}
      {books.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Title', 'Author', 'Category', 'Shelf', 'Price', 'Copies', 'Available', 'Lent out', 'Lost / damaged'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {books.map((b) => (
                <tr key={b.id} onClick={() => setOpenId(b.id)} className="cursor-pointer hover:bg-accent/30">
                  <td className="px-3 py-2 font-medium" dir="auto">{b.title}{b.isbn && <span className="block font-mono text-[11px] font-normal text-muted-foreground">ISBN {b.isbn}</span>}</td>
                  <td className="px-3 py-2">{b.author}</td>
                  <td className="px-3 py-2">{b.category}</td>
                  <td className="px-3 py-2">{b.shelf}</td>
                  <td className="whitespace-nowrap px-3 py-2">{b.price != null ? rs(b.price) : ''}</td>
                  <td className="px-3 py-2">{b.copies.total}</td>
                  <td className={cn('px-3 py-2', b.copies.available ? 'font-medium text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>{b.copies.available}</td>
                  <td className="px-3 py-2">{b.copies.issued}</td>
                  <td className="px-3 py-2">{b.copies.lost + b.copies.damaged || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <BookForm campusId={campusId} categories={categories} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); list.reload(); if (id) setOpenId(id) }} />}
      {openId && <BookDialog campusId={campusId} bookId={openId} canWrite={canWrite} categories={categories} onClose={() => setOpenId(null)} onChanged={() => list.reload()} />}
    </div>
  )
}

const EMPTY = { title: '', author: '', publisher: '', isbn: '', category: '', edition: '', publishYear: '', language: '', shelf: '', price: '', notes: '' }

function BookForm({ campusId, categories, book, onClose, onSaved }) {
  const isNew = !book
  const [f, setF] = useState(() => (book ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, book[k] ?? ''])) : EMPTY))
  const [copies, setCopies] = useState('1')
  const [numbers, setNumbers] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (p) => setF((x) => ({ ...x, ...p }))
  const save = async () => {
    setBusy(true)
    const data = { ...f, publishYear: f.publishYear ? Number(f.publishYear) : null, price: f.price === '' ? null : Number(f.price) }
    const typed = numbers.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)
    const r = isNew
      ? await createBookService(campusId, { ...data, ...(typed.length ? { accessionNos: typed } : { copies: Number(copies) || 1 }) })
      : await updateBookService(campusId, book.id, data)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(isNew ? `Book added: copies ${r.data.accessionNos.join(', ')}` : 'Book saved')
    onSaved(isNew ? r.data.id : null)
  }
  const field = (k, label, props = {}) => (
    <div className={cn('space-y-1', props.wide && 'sm:col-span-2')}>
      <Label htmlFor={`bk-${k}`} className="text-xs">{label}</Label>
      <Input id={`bk-${k}`} dir="auto" value={f[k]} onChange={(e) => set({ [k]: e.target.value })} {...(props.input ?? {})} />
    </div>
  )
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add a book' : 'Edit book'}</DialogTitle>
          <DialogDescription>The title once; each physical copy gets its own accession number (written / stamped in the book).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('title', 'Title *', { wide: true, input: { maxLength: 255, autoFocus: true } })}
          {field('author', 'Author', { input: { maxLength: 200 } })}
          {field('publisher', 'Publisher', { input: { maxLength: 200 } })}
          {field('isbn', 'ISBN', { input: { maxLength: 30 } })}
          <div className="space-y-1">
            <Label htmlFor="bk-category" className="text-xs">Category</Label>
            <Input id="bk-category" list="lib-categories" value={f.category} maxLength={80} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Novel, Science, Islamic" />
            <datalist id="lib-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          {field('edition', 'Edition', { input: { maxLength: 40 } })}
          {field('publishYear', 'Year', { input: { type: 'number', min: 1000, max: 2100 } })}
          {field('language', 'Language', { input: { maxLength: 40, placeholder: 'English, Urdu …' } })}
          {field('shelf', 'Shelf / rack', { input: { maxLength: 60 } })}
          {field('price', 'Price (Rs; charged when lost)', { input: { type: 'number', min: 0, step: 'any' } })}
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="bk-notes" className="text-xs">Notes</Label>
            <Textarea id="bk-notes" rows={2} value={f.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} /></div>
          {isNew && (
            <>
              <div className="space-y-1"><Label htmlFor="bk-copies" className="text-xs">Number of copies (numbered automatically)</Label>
                <Input id="bk-copies" type="number" min="1" max="200" value={copies} disabled={Boolean(numbers.trim())} onChange={(e) => setCopies(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="bk-numbers" className="text-xs">…or type their accession numbers</Label>
                <Input id="bk-numbers" value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder="e.g. 1201, 1202, 1203" /></div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !f.title.trim()} onClick={save}>{busy ? 'Saving…' : isNew ? 'Add book' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BookDialog({ campusId, bookId, canWrite, categories, onClose, onChanged }) {
  const [stamp, setStamp] = useState(0)
  const q = useFeeQuery(`${campusId}|lib-book|${bookId}|${stamp}`, () => bookService(campusId, bookId))
  const [editing, setEditing] = useState(false)
  const [more, setMore] = useState('1')
  const reload = () => { setStamp((n) => n + 1); onChanged() }
  const d = q.data
  const addCopies = async () => {
    const r = await addCopiesService(campusId, bookId, { count: Number(more) || 1 })
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Copies added: ${r.data.accessionNos.join(', ')}`)
    reload()
  }
  const setStatus = async (c, status) => {
    const r = await updateCopyService(campusId, c.id, { status })
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Copy ${c.accessionNo}: ${COPY_STATUS[status][0].toLowerCase()}`)
    reload()
  }
  const toggleActive = async () => {
    const r = await updateBookService(campusId, bookId, { isActive: !d.book.isActive })
    if (!r.success) { toast.error(r.message); return }
    reload()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {!d ? <Skeleton className="h-40 w-full" /> : (
          <>
            <DialogHeader>
              <DialogTitle dir="auto">{d.book.title}{!d.book.isActive && <span className="ml-2 text-xs text-muted-foreground">(switched off)</span>}</DialogTitle>
              <DialogDescription>
                {[d.book.author, d.book.publisher, d.book.edition, d.book.publishYear, d.book.language].filter(Boolean).join(' · ') || 'No details'}
                {d.book.category ? ` · ${d.book.category}` : ''}{d.book.shelf ? ` · shelf ${d.book.shelf}` : ''}{d.book.price != null ? ` · ${rs(d.book.price)}` : ''}
              </DialogDescription>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">{d.book.copies.total} copies · {d.book.copies.available} available · {d.book.copies.issued} lent out · {d.book.copies.lost} lost · {d.book.copies.damaged} damaged · {d.book.copies.withdrawn} withdrawn</p>
            <div className="divide-y divide-border rounded-xl border border-border">
              {d.copies.map((c) => {
                const [label, cls] = COPY_STATUS[c.status]
                return (
                  <div key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    <span className="w-20 font-mono">#{c.accessionNo}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', cls)}>{label}</span>
                    {c.loan && <span className={cn('text-xs', c.loan.overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground')}>{c.loan.borrower.name} · due {fmtDay(c.loan.dueOn)}{c.loan.overdue ? ' (overdue)' : ''}</span>}
                    {canWrite && c.status !== 'issued' && (
                      <Select value={c.status} onValueChange={(v) => v && v !== c.status && setStatus(c, v)}>
                        <SelectTrigger className="ml-auto h-7 w-36 text-xs"><SelectValue>{(v) => COPY_STATUS[v]?.[0]}</SelectValue></SelectTrigger>
                        <SelectContent>{['available', 'lost', 'damaged', 'withdrawn'].map((s) => <SelectItem key={s} value={s}>{COPY_STATUS[s][0]}</SelectItem>)}</SelectContent>
                      </Select>
                    )}
                  </div>
                )
              })}
            </div>
            {canWrite && (
              <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                <div className="flex items-center gap-1">
                  <Input type="number" min="1" max="200" className="h-8 w-16" value={more} onChange={(e) => setMore(e.target.value)} />
                  <Button type="button" size="sm" variant="outline" onClick={addCopies}><Plus className="mr-1 size-3.5" />Add copies</Button>
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={toggleActive}>{d.book.isActive ? 'Switch off title' : 'Switch on title'}</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Edit details</Button>
                </div>
              </DialogFooter>
            )}
            {editing && <BookForm campusId={campusId} categories={categories} book={d.book} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload() }} />}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
