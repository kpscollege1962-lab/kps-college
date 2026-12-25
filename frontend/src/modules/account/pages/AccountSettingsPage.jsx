import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { toast } from 'sonner'
import { Camera, IdCard, KeyRound, Mail, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { updateUser } from '@/modules/auth/store/auth.slice'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useMyProfile } from '../hooks/useMyProfile'
import {
  updateMyContactService, updateMyStaffDetailsService, updateMyPhotoService, changeMyPasswordService,
} from '../services/account.service'
import PersonAvatar from '../components/PersonAvatar'
import PhotoUploadDialog from '@/components/photo/PhotoUploadDialog'
import AppearanceCard from '../components/AppearanceCard'
import MySignatureCard from '@/modules/signatures/components/MySignatureCard'
import MyDetails from '../components/MyDetails'
import StaffDialog from '@/modules/staff/components/StaffDialog'

const roleText = (name) =>
  String(name ?? '').toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

// Sidebar → Settings: everything about the signed-in person on one page (every role).
//   Top: photo, name, role, username (the photo is changed here).
//   Your details: the staff / student record. Staff edit their own (name, CNIC, email, phones,
//   qualifications... via "Edit my details"; employment stays with the office); students read
//   only (the school office changes it). Admin accounts with no such record skip it.
//   Then email and phone, password, appearance.
// (The old top-right "My Profile" page now opens here.)
export default function AccountSettingsPage() {
  const { profile, loading, error, reload } = useMyProfile()
  const { activeRole } = useRoleContext()

  if (loading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)}
      </div>
    )
  }
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>

  const { user, staff, student } = profile
  const name = staff?.full_name ?? student?.full_name ?? [user.first_name, user.last_name].filter(Boolean).join(' ')

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Your profile, contact details, password and how the app looks.</p>
      </div>

      <ProfileHeader user={user} name={name} activeRole={activeRole} onSaved={reload} />

      {(staff || student) && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold"><IdCard className="size-4" />Your details</h2>
            <p className="text-xs text-muted-foreground">
              {staff
                ? 'From the school records. Keep them up to date; your employment details are changed by the school office.'
                : 'From the school records. To change any of these (including your name), please ask the school office.'}
            </p>
          </div>
          {staff && <EditMyDetails staff={staff} onSaved={reload} />}
        </div>
        <MyDetails profile={profile} />
      </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ContactCard key={`${user.email ?? ''}|${user.phone ?? ''}`} user={user} onSaved={reload} />
        <PasswordCard />
      </div>
      <MySignatureCard />
      <AppearanceCard />
    </div>
  )
}

// Staff only: the same form the office uses (no Employment tab when editing). The server keeps
// the login account in step (name, email, phone; the username when it was the CNIC).
function EditMyDetails({ staff, onSaved }) {
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const openChange = (next) => {
    if (saving) return
    setOpen(next)
    if (!next) { setError(null); setFieldErrors({}) }
  }

  const save = async (data) => {
    setSaving(true)
    setError(null)
    setFieldErrors({})
    const result = await updateMyStaffDetailsService(data)
    setSaving(false)
    if (!result.success) {
      setError(result.message)
      setFieldErrors(result.data?.errors?.fieldErrors ?? result.data?.fieldErrors ?? {})
      return
    }
    dispatch(updateUser(result.data.user))
    setOpen(false)
    toast.success(result.data.usernameChanged
      ? `Your details were saved. You now sign in with ${result.data.user.username}.`
      : 'Your details were saved')
    onSaved()
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-3.5" /> Edit my details
      </Button>
      {open && (
        <StaffDialog
          open
          onOpenChange={openChange}
          initialData={staff}
          onSubmit={save}
          saving={saving}
          error={error}
          fieldErrors={fieldErrors}
          title="Edit your details"
          description="Your name, CNIC, contact numbers and qualifications. If you change your CNIC, you sign in with the new one."
        />
      )}
    </>
  )
}

// photo + name + role + username; the photo is changed from here
function ProfileHeader({ user, name, activeRole, onSaved }) {
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)

  const save = async (file) => {
    const formData = new FormData()
    formData.append('photo', file)
    const result = await updateMyPhotoService(formData)
    if (result.success) {
      dispatch(updateUser({ profile_photo: result.data.user.profile_photo }))
      onSaved()
    }
    return result
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-4 pt-6">
        <button type="button" className="group relative rounded-full" onClick={() => setOpen(true)} title={user.profile_photo ? 'Change photo' : 'Upload photo'}>
          <PersonAvatar user={user} className="size-20 text-xl" />
          <span className="absolute -bottom-0.5 -right-0.5 flex size-7 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground">
            <Camera className="size-3.5" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">
            {[...(activeRole?.roleNames ?? [activeRole?.roleName]).map(roleText), activeRole?.campusName].filter(Boolean).join(' · ')}
          </p>
          <p className="text-xs text-muted-foreground">
            Username: <span className="font-mono">{user.username}</span>
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <Camera className="mr-1.5 size-4" />
          {user.profile_photo ? 'Change photo' : 'Upload photo'}
        </Button>
        <PhotoUploadDialog
          open={open}
          onOpenChange={setOpen}
          title="Profile photo"
          currentUrl={user.profile_photo}
          onSave={save}
        />
      </CardContent>
    </Card>
  )
}

function ContactCard({ user, onSaved }) {
  const dispatch = useDispatch()
  const [email, setEmail] = useState(user.email ?? '')
  const [phone, setPhone] = useState(user.phone ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const changed = email.trim() !== (user.email ?? '') || phone.trim() !== (user.phone ?? '')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const result = await updateMyContactService({ email: email.trim(), phone: phone.trim() })
    setSaving(false)
    if (!result.success) return setError(result.message)
    dispatch(updateUser({ email: result.data.user.email, phone: result.data.user.phone }))
    toast.success('Contact details saved')
    onSaved()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Mail className="size-4" />Email and phone</CardTitle>
        <CardDescription>Your email is used to reset a forgotten password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="set-email">Email</Label>
              <Input id="set-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={saving} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="set-phone">Phone</Label>
              <Input id="set-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx-xxxxxxx" disabled={saving} />
            </div>
          </div>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="flex justify-end">
            <Button type="submit" disabled={saving || !changed}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function PasswordCard() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  let problem = null
  if (form.newPassword && form.newPassword.length < 8) problem = 'The new password must be at least 8 characters.'
  else if (form.confirm && form.confirm !== form.newPassword) problem = 'The two new passwords do not match.'

  const canSave = !saving && !problem && form.currentPassword && form.newPassword && form.confirm

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError(null)
    const result = await changeMyPasswordService({ currentPassword: form.currentPassword, newPassword: form.newPassword })
    setSaving(false)
    if (!result.success) return setError(result.message)
    setForm({ currentPassword: '', newPassword: '', confirm: '' })
    toast.success('Password changed')
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><KeyRound className="size-4" />Password</CardTitle>
        <CardDescription>At least 8 characters.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pw-current">Current password</Label>
              <Input id="pw-current" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} disabled={saving} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pw-new">New password</Label>
              <Input id="pw-new" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} disabled={saving} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pw-confirm">Confirm new password</Label>
              <Input id="pw-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} disabled={saving} />
            </div>
          </div>
          {problem && <p className="text-xs text-amber-600 dark:text-amber-400">{problem}</p>}
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="flex justify-end">
            <Button type="submit" disabled={!canSave}>{saving ? 'Saving…' : 'Change password'}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
