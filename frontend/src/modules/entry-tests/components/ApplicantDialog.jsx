import { useState } from 'react'
import { toast } from 'sonner'
import { Camera } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { stripNameTitle } from '@/lib/personName'
import { createApplicantService, updateApplicantService } from '../services/entryTests.service'
import PhotoUploadDialog from '@/components/photo/PhotoUploadDialog'

const FIELDS = ['fullName', 'fatherName', 'gender', 'dateOfBirth', 'bFormNo', 'fatherCnic', 'phone', 'address', 'previousSchool', 'previousClass', 'remarks']

// Register / edit an applicant (the admission form): the child, the father, phone, previous
// school, the class applied for and a photo (printed on the roll number slip).
export default function ApplicantDialog({ target, campusId, test, onClose, onSaved }) {
  const isNew = target && !target.id
  const key = target ? (target.id ?? 'new') : null
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const [photoOpen, setPhotoOpen] = useState(false)
  if (key !== null && formFor !== key) {
    setFormFor(key)
    const f = Object.fromEntries(FIELDS.map((k) => [k, target[k] ?? '']))
    f.fullName = stripNameTitle(f.fullName)
    f.fatherName = stripNameTitle(f.fatherName)
    setForm({ ...f, classGroupId: target.classGroupId ? String(target.classGroupId) : '', photo: null })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  if (!target || !form) return null
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const classes = test.classes ?? []
  const invalid = !form.fullName.trim() || !form.classGroupId

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const fd = new FormData()
    for (const k of FIELDS) fd.append(k, typeof form[k] === 'string' ? form[k].trim() : form[k] ?? '')
    fd.append('classGroupId', form.classGroupId)
    if (form.photo) fd.append('photo', form.photo)
    const result = isNew ? await createApplicantService(campusId, test.id, fd) : await updateApplicantService(campusId, test.id, target.id, fd)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(isNew ? `Registered: form no. ${result.data.applicant.formNo}` : 'Saved')
    onSaved?.(result.data.applicant, isNew)
    onClose()
  }

  const photo = form.photo ? URL.createObjectURL(form.photo) : target.photoUrl
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{isNew ? 'Register an applicant' : `Applicant · form ${target.formNo}`}</DialogTitle>
            <DialogDescription>{test.name}. Names without “Mr.” / “Miss”: the software adds them.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-4">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ap-name">Child&apos;s name</Label>
                <Input id="ap-name" value={form.fullName} maxLength={150} autoFocus onChange={(e) => set({ fullName: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ap-father">Father&apos;s name</Label>
                <Input id="ap-father" value={form.fatherName} maxLength={150} onChange={(e) => set({ fatherName: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={form.gender || 'none'} onValueChange={(v) => set({ gender: v === 'none' ? '' : v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => ({ male: 'Male', female: 'Female' }[v] ?? 'Choose')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Class applied for</Label>
                <Select value={form.classGroupId} onValueChange={(v) => set({ classGroupId: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => { const c = classes.find((x) => String(x.id) === v); return c ? <RichText text={classNameText(c.name)} ordinal /> : 'Choose' }}</SelectValue></SelectTrigger>
                  <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Date of birth</Label>
                <DatePicker value={form.dateOfBirth} onChange={(v) => set({ dateOfBirth: v ?? '' })} fromYear={2000} toYear={new Date().getFullYear()} />
              </div>
            </div>
            <div className="shrink-0 space-y-1 text-center">
              <PhotoUploadDialog
                open={photoOpen}
                onOpenChange={setPhotoOpen}
                title="Applicant's photo"
                currentUrl={photo}
                onSave={async (file) => { set({ photo: file }); return { success: true } }}
                successMessage="Photo ready: it is saved with the form"
              />
              <button type="button" onClick={() => setPhotoOpen(true)}
                className="flex h-32 w-26 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:bg-muted">
                {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1"><Camera className="size-5" />Photo</span>}
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ap-phone">Phone (father / guardian)</Label>
              <Input id="ap-phone" value={form.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} placeholder="03xx-xxxxxxx" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ap-bform">B-Form No.</Label>
              <Input id="ap-bform" value={form.bFormNo} maxLength={20} onChange={(e) => set({ bFormNo: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ap-cnic">Father&apos;s CNIC</Label>
              <Input id="ap-cnic" value={form.fatherCnic} maxLength={20} onChange={(e) => set({ fatherCnic: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="ap-address">Address</Label>
              <Input id="ap-address" value={form.address} maxLength={255} onChange={(e) => set({ address: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ap-prev">Previous school</Label>
              <Input id="ap-prev" value={form.previousSchool} maxLength={150} onChange={(e) => set({ previousSchool: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ap-prevc">Class there</Label>
              <Input id="ap-prevc" value={form.previousClass} maxLength={50} onChange={(e) => set({ previousClass: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="ap-rem">Remarks</Label>
              <Input id="ap-rem" value={form.remarks} maxLength={255} onChange={(e) => set({ remarks: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : isNew ? 'Register' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
