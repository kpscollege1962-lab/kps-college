import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { RefreshCw } from 'lucide-react'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import CampusesPage from '@/modules/campuses/pages/CampusesPage'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useCampusSettings } from '../hooks/useCampusSettings'
import CampusSettingsForm from '../components/CampusSettingsForm'
import CampusStampCard from '@/modules/signatures/components/CampusStampCard'
import SigningModesCard from '@/modules/signatures/components/SigningModesCard'

function CampusSettingsBody({ campusId, campusFilter, canStamp, canSigning }) {

  const { settings, loading, error, saving, saveError, fetchSettings, updateSettings } =
    useCampusSettings()

  const [formError, setFormError]             = useState(null)
  const [formFieldErrors, setFormFieldErrors] = useState({})

  useEffect(() => {
    fetchSettings(campusId)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleFormSubmit = async (data) => {
    const result = await updateSettings(campusId, data)

    if (result.success) {
      setFormError(null)
      setFormFieldErrors({})
      fetchSettings(campusId)
    } else {
      setFormError(result.message)
      const fe = result.data?.errors?.fieldErrors ?? result.data?.fieldErrors ?? {}
      setFormFieldErrors(fe)
    }
  }

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground">Campus Settings</h1>
          <p className="text-xs text-muted-foreground">
            Configure operational defaults for this campus
          </p>
        </div>
        <div className="flex items-center gap-2">
          {campusFilter}
          <Tooltip>
            <TooltipTrigger>
              <Button size="icon-sm" variant="ghost" onClick={() => fetchSettings(campusId)} disabled={loading}>
                <RefreshCw className={loading ? 'animate-spin' : ''} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">Refresh</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Loading state */}
      {loading && !settings && (
        <div className="bg-card border border-border rounded-2xl p-6 space-y-6">
          <Skeleton className="h-4 w-24" />
          <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-8 w-full" />
          </div>
          <Skeleton className="h-4 w-36" />
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
          <Skeleton className="h-4 w-40" />
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        </div>
      )}

      {/* Error state */}
      {error && !settings && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Form card */}
      {settings && (
        <div className="bg-card border border-border rounded-2xl p-6">
          <CampusSettingsForm
            initialData={settings}
            onSubmit={handleFormSubmit}
            saving={saving}
            error={formError ?? saveError}
            fieldErrors={formFieldErrors}
          />
        </div>
      )}

      {/* School stamp (Super Admin): printed beside the Principal's digital signature */}
      {canStamp && <CampusStampCard campusId={campusId} />}

      {/* Signatures: Manual (by hand) or Digital (saved signatures print by themselves), per document */}
      {campusId && <SigningModesCard campusId={campusId} canEdit={canSigning} />}

    </div>
  )
}

// Settings → Campus settings.
//   Who can manage campuses (Super Admin): two tabs, "Campuses" (the campus list: add / edit)
//   and "Campus settings" (with the campus filter). The tab is in the URL (?tab=campuses).
//   Everyone else (Campus Admin): just their campus's settings, as before. The settings form starts
//   afresh on each campus (key), so one campus's values are never saved on another.
export default function CampusSettingsPage() {
  const ability = useAbility(AbilityContext)
  const scope = useCampusScope()
  const [searchParams, setSearchParams] = useSearchParams()
  const canManageCampuses = ability.can('update', 'Campus')
  const body = scope.campusId
    ? <CampusSettingsBody key={scope.campusId} campusId={scope.campusId} campusFilter={<CampusFilter scope={scope} />} canStamp={canManageCampuses} canSigning={ability.can('update', 'CampusSettings')} />
    : <p className="py-10 text-center text-sm text-muted-foreground">Loading campuses…</p>

  if (!canManageCampuses) return body

  const tab = searchParams.get('tab') === 'campuses' ? 'campuses' : 'settings'
  const tabs = [
    { value: 'campuses', label: 'Campuses' },
    { value: 'settings', label: 'Campus settings' },
  ]

  return (
    <div className="space-y-6">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setSearchParams(t.value === 'campuses' ? { tab: 'campuses' } : {})}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm transition-colors',
              tab === t.value
                ? 'bg-background text-foreground font-medium shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'campuses' ? <CampusesPage /> : body}
    </div>
  )
}
