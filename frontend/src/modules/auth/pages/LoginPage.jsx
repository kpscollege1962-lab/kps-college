import { useState } from 'react'
import { useNavigate, useLocation, useOutletContext } from 'react-router'
import { Moon, ShieldCheck, Sun, Sunrise } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import LoginForm from '../components/LoginForm'

// "Good morning · Sunday, 6 December" under the title
const greeting = () => {
  const now = new Date()
  const h = now.getHours()
  const day = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  if (h < 12) return { icon: Sunrise, text: 'Good morning', day }
  if (h < 17) return { icon: Sun, text: 'Good afternoon', day }
  return { icon: Moon, text: 'Good evening', day }
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/portal'
  const { schoolName, shortName } = useOutletContext() ?? {}

  const { login } = useAuth()
  const [greet] = useState(greeting)
  const GreetIcon = greet.icon

  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)
  const [errors, setErrors] = useState({})

  const handleLogin = async (data) => {
    setLoading(true)
    setErrorMessage(null)
    setErrors({})

    try {
      await login(data)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      // err is the rejectWithValue payload: { success, message, data }
      setErrorMessage(err.message || 'Something went wrong')
      if (err.data?.errors) setErrors(err.data.errors)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-[420px]">
      <div className="relative overflow-hidden rounded-3xl border border-white/70 bg-white/85 shadow-[0_2px_4px_rgba(15,23,42,.04),0_24px_48px_-12px_rgba(28,31,82,.28)] backdrop-blur-xl dark:border-border dark:bg-card/90">
        {/* KPS colour strip */}
        <div className="h-1.5 bg-gradient-to-r from-[#24275f] via-[#3b3f98] to-[#0ea5e9]" />
        <div className="px-7 pb-7 pt-6 sm:px-9 sm:pb-8">
          <div className="flex flex-col items-center text-center">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md ring-1 ring-[#3b3f98]/15">
              <img src="/kps-logo.png" alt="" className="size-full object-contain" />
            </span>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b3f98] dark:text-sky-300 lg:hidden">{schoolName}</p>
            <h1 className="mt-2 text-[1.75rem] font-bold tracking-tight text-[#1c1f52] dark:text-foreground">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-muted-foreground">Sign in to the {shortName ?? 'KPS'} school portal</p>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#3b3f98]/[0.07] px-3 py-1 text-xs text-[#3b3f98] ring-1 ring-[#3b3f98]/10 dark:bg-white/5 dark:text-sky-200">
              <GreetIcon className="size-3.5" /> <span className="font-semibold">{greet.text}</span> · {greet.day}
            </p>
          </div>

          <div className="my-6 h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent dark:via-border" />

          <LoginForm
            loading={loading}
            errors={errors}
            errorMessage={errorMessage}
            onSubmit={handleLogin}
          />
        </div>
      </div>

      <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-muted-foreground">
        <ShieldCheck className="size-3.5 text-emerald-600" /> Secure sign-in · your details stay private
      </p>
    </div>
  )
}
