import { ConfigStore } from './configStore'
import type { ProviderId } from './storageTypes'

export type PremiumTier = 'free' | 'pro' | 'cloud' | 'byos'
export interface PlanCapabilities {
  canUseDevTools: boolean
  canInjectEnv: boolean
  canSeeHex: boolean
  dailyGenLimit: number | null
}

export function isPremiumEnabled(): boolean {
  const store = new ConfigStore()
  return store.isPremium()
}

export function getPremiumTier(): PremiumTier {
  const raw = (localStorage.getItem('passgen-premium-tier') || '').toLowerCase()
  // Single Premium plan: every paid tier (including legacy pro/cloud) gets full access.
  if (raw === 'pro' || raw === 'cloud' || raw === 'byos') {
    return 'byos'
  }

  const store = new ConfigStore()
  return store.isPremium() ? 'byos' : 'free'
}

export function isProviderAllowed(provider: ProviderId, tier: PremiumTier): boolean {
  if (provider === 'local') return true

  if (provider === 'google-drive' || provider === 'dropbox' || provider === 'onedrive') {
    return tier === 'cloud' || tier === 'byos'
  }

  if (provider === 's3-compatible' || provider === 'supabase') {
    return tier === 'byos'
  }

  return false
}

export function getEntryLimit(tier: PremiumTier): number | null {
  return tier === 'free' ? 4 : null
}

const POLAR_LICENSE_STORAGE_KEY = 'passgen-polar-license'

export interface StoredPolarLicense {
  key: string
  activationId: string | null
  expiresAt: string | null
}

export function getStoredPolarLicense(): StoredPolarLicense | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(POLAR_LICENSE_STORAGE_KEY) || 'null')
    return parsed?.key ? parsed : null
  } catch {
    return null
  }
}

export type PolarRedeemOutcome = 'activated' | 'not_found' | 'activation_limit'

/** Checks a license key with Polar and, when valid, unlocks Premium on this device. */
export async function redeemPolarLicense(key: string): Promise<PolarRedeemOutcome> {
  const api = (window as any)?.nativeBridgeAPI
  if (!api?.licensePolarRedeem) throw new Error('License check is not available')
  const result = await api.licensePolarRedeem({ key: key.trim(), deviceId: new ConfigStore().getInstallId() })
  if (!result?.ok) return result?.reason === 'activation_limit' ? 'activation_limit' : 'not_found'
  const stored: StoredPolarLicense = { key: key.trim(), activationId: result.activationId ?? null, expiresAt: result.expiresAt ?? null }
  localStorage.setItem(POLAR_LICENSE_STORAGE_KEY, JSON.stringify(stored))
  applyRemoteLicense({ isPremium: true, expiresAt: stored.expiresAt })
  return 'activated'
}

/**
 * Re-validates the stored Polar key (app start). A key Polar no longer accepts (refunded,
 * revoked, expired) is removed; a network failure leaves the current state untouched.
 */
export async function syncPolarLicense(): Promise<void> {
  const stored = getStoredPolarLicense()
  const api = (window as any)?.nativeBridgeAPI
  if (!stored || !api?.licensePolarValidate) return
  let result: any
  try {
    result = await api.licensePolarValidate({ key: stored.key, activationId: stored.activationId })
  } catch {
    return
  }
  if (result?.ok) {
    applyRemoteLicense({ isPremium: true, expiresAt: result.expiresAt ?? null })
  } else {
    localStorage.removeItem(POLAR_LICENSE_STORAGE_KEY)
    applyRemoteLicense(null)
  }
}

export function applyRemoteLicense(payload: { isPremium: boolean; plan?: string; expiresAt?: string | null } | null): void {
  const store = new ConfigStore()
  // A valid Polar key keeps Premium even when the account lookup says "free" or the user signs out.
  if (!payload?.isPremium && getStoredPolarLicense()) return
  if (payload?.isPremium) {
    const expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : undefined
    // Single Premium plan: any active license unlocks everything.
    // Set the tier first: setPremium() notifies listeners, which read the tier.
    localStorage.setItem('passgen-premium-tier', 'byos')
    store.setPremium(true, expiresAt)
  } else {
    localStorage.setItem('passgen-premium-tier', 'free')
    store.setPremium(false)
  }
  const api = (window as any)?.nativeBridgeAPI
  if (api?.emit) {
    api.emit('premium:changed')
  }
}

export function getPlanCapabilities(plan?: string | PremiumTier): PlanCapabilities {
  const normalized = String(plan || getPremiumTier()).toLowerCase()
  const tier: PremiumTier =
    normalized === 'pro' ? 'pro' :
    normalized === 'cloud' ? 'cloud' :
    normalized === 'byos' || normalized === 'power' ? 'byos' :
    'free'

  if (tier === 'free') {
    return {
      canUseDevTools: true,
      canInjectEnv: false,
      canSeeHex: false,
      dailyGenLimit: 3
    }
  }

  return {
    canUseDevTools: true,
    canInjectEnv: true,
    canSeeHex: true,
    dailyGenLimit: null
  }
}
