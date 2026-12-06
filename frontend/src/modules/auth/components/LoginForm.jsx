import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function LoginForm({ loading = false, errors = {}, errorMessage = null, onSubmit }) {
  const [form, setForm] = useState({ login: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)

  const { fieldErrors = {} } = errors

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit(form)
  }

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-5" noValidate>

      <div className="space-y-1.5">
        <label htmlFor="login-id" className="text-sm font-medium text-foreground">Login ID</label>
        <div className="relative">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="login-id"
            name="login"
            value={form.login}
            onChange={handleChange}
            autoComplete="username"
            autoFocus
            placeholder="Username, email, GR No or CNIC"
            className="h-11 bg-white pl-9 dark:bg-input/30"
            required
          />
        </div>
        {fieldErrors.login && (
          <p className="text-xs text-destructive">{fieldErrors.login}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="login-password" className="text-sm font-medium text-foreground">Password</label>
          <Link to="/auth/forgot-password" className="text-xs font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            value={form.password}
            onChange={handleChange}
            autoComplete="current-password"
            placeholder="Password or date of birth"
            className="h-11 bg-white pl-9 pr-10 dark:bg-input/30"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            tabIndex={-1}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {fieldErrors.password && (
          <p className="text-xs text-destructive">{fieldErrors.password}</p>
        )}
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3">
          <p className="text-sm text-destructive">{errorMessage}</p>
        </div>
      )}

      <Button type="submit" className="h-11 w-full bg-gradient-to-r from-[#24275f] via-[#3b3f98] to-[#3b3f98] text-base text-white shadow-lg shadow-indigo-900/20 hover:brightness-110" disabled={loading}>
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Sign in <ArrowRight /></>}
      </Button>
    </form>
  )
}
