import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Organization, Profile } from '../types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  organization: Organization | null
  loading: boolean
  canWrite: boolean
  isAdmin: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfileAndOrg = useCallback(async (userId: string) => {
    const { data: prof, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (profErr || !prof) {
      setProfile(null)
      setOrganization(null)
      return
    }
    setProfile(prof as Profile)

    const { data: org } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', prof.organization_id)
      .maybeSingle()

    setOrganization((org as Organization) ?? null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await loadProfileAndOrg(session.user.id)
    }
  }, [session?.user?.id, loadProfileAndOrg])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(async ({ data: { session: initial } }) => {
      if (!active) return
      setSession(initial)
      if (initial?.user?.id) {
        await loadProfileAndOrg(initial.user.id)
      }
      if (active) setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user?.id) {
        void loadProfileAndOrg(nextSession.user.id)
      } else {
        setProfile(null)
        setOrganization(null)
      }
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [loadProfileAndOrg])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setOrganization(null)
  }, [])

  const canWrite = Boolean(profile?.is_active && (profile.role === 'admin' || profile.role === 'staff'))
  const isAdmin = Boolean(profile?.is_active && profile.role === 'admin')

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        organization,
        loading,
        canWrite,
        isAdmin,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
