import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, FileCheck2, ReceiptText, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { BrandMark } from '../components/Layout'

export function AuthPage() {
  const [searchParams] = useSearchParams()
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login'
  const prefillEmail = searchParams.get('email') || ''

  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState(prefillEmail)
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (prefillEmail) setEmail(prefillEmail)
  }, [prefillEmail])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setSubmitting(true)

    try {
      if (mode === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (err) throw err
      } else {
        if (!fullName.trim()) {
          throw new Error('Please enter your full name.')
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.')
        }
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              company_name: companyName.trim(),
            },
          },
        })
        if (err) throw err
        if (!data.session) {
          setNotice(
            'Account created! Please check your email inbox to confirm your address before signing in.'
          )
          setMode('login')
          setPassword('')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <section className="auth-brand-panel" aria-label="Product overview">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <BrandMark />
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>Is Invoicing</span>
          </div>

          <h1 className="auth-hero-title">
            Clear quotations, crisp PDF invoices, and verified payment receipts.
          </h1>
          <p className="auth-hero-desc">
            A calm, practical workspace built for small teams and growing businesses. Issue quotes,
            convert to invoices in one click, record every payment receipt, and track revenue live.
          </p>

          <div className="auth-sample-sheet" aria-hidden="true">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: '#98B3AD', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Live Document Flow
                </div>
                <div className="mono" style={{ fontWeight: 600, marginTop: 2, color: '#FFFFFF' }}>
                  INV-2026-0042
                </div>
              </div>
              <span
                style={{
                  background: 'rgba(16,185,129,0.2)',
                  color: '#6EE7B7',
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 999,
                }}
              >
                PAID
              </span>
            </div>
            <div className="auth-sample-row">
              <span style={{ color: '#C2D4D0', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <FileCheck2 size={14} color="#34D399" /> Quotation converted
              </span>
              <span className="mono" style={{ color: '#E8EFED' }}>QT-2026-0018</span>
            </div>
            <div className="auth-sample-row">
              <span style={{ color: '#C2D4D0', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <ReceiptText size={14} color="#34D399" /> DuitNow receipt issued
              </span>
              <span className="mono" style={{ color: '#6EE7B7', fontWeight: 600 }}>RM 4,770.00</span>
            </div>
            <div className="auth-sample-row">
              <span style={{ color: '#C2D4D0', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={14} color="#34D399" /> Team roles &amp; RLS
              </span>
              <span style={{ color: '#98B3AD', fontSize: 12 }}>Admin • Staff • Viewer</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: '#98B3AD', display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 28 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} color="#34D399" /> Vector A4 PDF Export
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} color="#34D399" /> MYR / SST Ready
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} color="#34D399" /> Secured by Supabase
          </span>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-card">
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.025em', color: 'var(--ink)' }}>
            {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
          </div>
          <p style={{ color: 'var(--ink-muted)', fontSize: 13.5, marginTop: 4 }}>
            {mode === 'login'
              ? 'Sign in to manage quotations, invoices, and receipts.'
              : 'Register to launch your own invoicing workspace or accept a team invite.'}
          </p>

          <div className="auth-switch" role="tablist">
            <button
              type="button"
              id="tab-login"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login')
                setError(null)
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              id="tab-register"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register')
                setError(null)
              }}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && <div className="alert-box alert-error">{error}</div>}
            {notice && <div className="alert-box alert-success">{notice}</div>}

            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="auth-full-name">Full Name *</label>
                  <input
                    id="auth-full-name"
                    className="input"
                    placeholder="e.g. Ridzwan Ramlee"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="auth-company">Business / Company Name</label>
                  <input
                    id="auth-company"
                    className="input"
                    placeholder="e.g. Is Studio Sdn Bhd"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                  <span className="form-hint">
                    Leave blank if you were invited to join an existing team.
                  </span>
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email Address *</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                className="input"
                placeholder="you@company.my"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password *</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="input"
                placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 6 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
            </div>

            <button
              type="submit"
              id="btn-auth-submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ marginTop: 6, padding: '11px 16px' }}
            >
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </span>
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}
