import { useState, useEffect } from 'react'
import { PasswordEntry } from '../services/encryption'
import { StorageManager } from '../services/storageManager'
import type { ProviderId } from '../services/storageTypes'
import './PasswordVault.css'
import { copyText } from '../services/clipboard'
import { applyRemoteLicense, getEntryLimit, getPremiumTier, isProviderAllowed } from '../services/license'
import { checkPasswordCompromised } from '../services/pwnedChecker'
import { parseImportCSV } from '../services/csvImport'
import { initializeAuth, signOut, getCurrentSession } from '../services/auth'
import { supabase } from '../services/supabase'
import AuthModal from './AuthModal'
import { useI18n } from '../services/i18n'
import Icon from './Icon'

interface PasswordVaultProps {
  storageManager: StorageManager
  onGenerateNew: () => void
  /** Returns a new password made with the generator's current options. */
  createPassword: () => string
}

function PasswordVault({ storageManager, onGenerateNew, createPassword }: PasswordVaultProps) {
  const { t, language } = useI18n()
  const [entries, setEntries] = useState<PasswordEntry[]>([])
  const [showAddForm, setShowAddForm] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editingEntry, setEditingEntry] = useState<PasswordEntry | null>(null)
  const [newEntry, setNewEntry] = useState({
    name: '',
    username: '',
    password: '',
    url: '',
    notes: '',
  })
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [sessionToken, setSessionToken] = useState<string>('')
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(new Set())
  const [copyMessage, setCopyMessage] = useState('')
  const [copyMessageType, setCopyMessageType] = useState<'ok' | 'error' | ''>('')
  const [providerLabel, setProviderLabel] = useState(storageManager.getCurrentProvider())
  const [premiumTier, setPremiumTier] = useState(getPremiumTier())
  const [showCloudImport, setShowCloudImport] = useState(false)
  const [cloudImportProvider, setCloudImportProvider] = useState<ProviderId>('google-drive')
  const [cloudImportBusy, setCloudImportBusy] = useState(false)
  const [cloudImportError, setCloudImportError] = useState<string | null>(null)
  const [auditRunning, setAuditRunning] = useState(false)
  const [compromisedEntries, setCompromisedEntries] = useState<Record<string, number>>({})

  // Auth State
  const [session, setSession] = useState<any>(null)
  const [desktopAccount, setDesktopAccount] = useState<any>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)

  // Cloud recovery state
  const [isKeyMismatch, setIsKeyMismatch] = useState(false)
  const [recoveryPassword, setRecoveryPassword] = useState('')

  const [cloudVersions, setCloudVersions] = useState<any[]>([])
  const [isSearchingCloud, setIsSearchingCloud] = useState(false)
  const [selectedVersionId, setSelectedVersionId] = useState<string>('')
  const [cloudConfigStatus, setCloudConfigStatus] = useState({
    googleDrive: { connected: false, email: '' },
    oneDrive: { connected: false, email: '' },
    s3Compatible: false,
    supabase: false
  })

  useEffect(() => {
    initializeAuth()
    getCurrentSession().then(s => setSession(s))
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => authListener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const api = (window as any).nativeBridgeAPI
    if (!api?.authGetSession) return
    let cancelled = false

    const refreshDesktopAccount = async () => {
      try {
        const saved = await api.authGetSession()
        if (!cancelled && saved) {
          setDesktopAccount(saved)
        }

        if (api.licenseGetMe) {
          const me = await api.licenseGetMe()
          if (!cancelled) {
            const account = { ...(saved || {}), ...me }
            setDesktopAccount(account)
            applyRemoteLicense(me)
            setPremiumTier(getPremiumTier())
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.warn('Desktop account sync failed:', (error as Error).message)
        }
      }
    }

    refreshDesktopAccount()
    const unsubscribe = api.onAuthUpdated?.(() => {
      refreshDesktopAccount()
    })

    return () => {
      cancelled = true
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [])

  useEffect(() => {
    loadEntries()
      ; (async () => {
        try {
          const label = await storageManager.refreshProviderStatus()
          setProviderLabel(label)
        } catch { }
      })()
      // Expose helpers for main process bridge
      ; (window as any).__passgen_listEntries = async () => {
        try { return await storageManager.getAllPasswordEntries() } catch { return [] }
      }
      ; (window as any).__passgen_getEntryById = async (id: string) => {
        try {
          const all = await storageManager.getAllPasswordEntries()
          const e = all.find(x => x.id === id)
          if (!e) return null
          return { username: e.username, password: e.password }
        } catch { return null }
      }
      // Fetch session token for extension pairing
      ; (async () => {
        try {
          const token = await (window as any).nativeBridgeAPI?.getSessionToken?.()
          if (typeof token === 'string') setSessionToken(token)
        } catch { }
      })()
    // Close dropdown when clicking outside
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown-menu').forEach(menu => {
          (menu as HTMLElement).style.display = 'none'
        })
      }
    }
    document.addEventListener('click', handleClickOutside)

    // Listen for vault import/export events from menu
    const handleVaultExport = () => handleExport()
    const handleVaultImport = () => handleImport()
    window.addEventListener('vault-export', handleVaultExport as EventListener)
    window.addEventListener('vault-import', handleVaultImport as EventListener)

    return () => {
      document.removeEventListener('click', handleClickOutside)
      window.removeEventListener('vault-export', handleVaultExport as EventListener)
      window.removeEventListener('vault-import', handleVaultImport as EventListener)
    }
  }, [])

  useEffect(() => {
    const handlePremiumChange = () => setPremiumTier(getPremiumTier())
    window.addEventListener('premium-changed', handlePremiumChange)
    return () => window.removeEventListener('premium-changed', handlePremiumChange)
  }, [])

  useEffect(() => {
    if (!showCloudImport) return
    const api = (window as any).nativeBridgeAPI
    if (!api?.storageProviderStatus) return

    setCloudImportError(null)
      ; (async () => {
        try {
          const status = await api.storageProviderStatus()
          const googleConnected = !!status?.googleDrive?.connected
          const googleEmail = status?.googleDrive?.email || ''
          const s3Configured = !!status?.s3Compatible?.configured
          const supabaseConfigured = !!status?.supabase?.configured
          const oneDriveConnected = !!status?.oneDrive?.connected
          const oneDriveEmail = status?.oneDrive?.email || ''
          setCloudConfigStatus({
            googleDrive: { connected: googleConnected, email: googleEmail },
            oneDrive: { connected: oneDriveConnected, email: oneDriveEmail },
            s3Compatible: s3Configured,
            supabase: supabaseConfigured
          })

          const active = status?.activeProviderId as ProviderId | undefined
          if (active && active !== 'local' && active !== 'dropbox') {
            setCloudImportProvider(active)
            loadCloudVersions(active)
            return
          }

          const preferred: ProviderId | null =
            (googleConnected ? 'google-drive' : null) ||
            (oneDriveConnected ? 'onedrive' : null) ||
            (s3Configured ? 's3-compatible' : null) ||
            (supabaseConfigured ? 'supabase' : null) ||
            null
          if (preferred) {
            setCloudImportProvider(preferred)
            loadCloudVersions(preferred)
          }
        } catch (error) {
          console.warn('Failed to load provider status', error)
          setCloudImportError(t('Connection failed: {{message}}', { message: (error as Error).message }))
        }
      })()
  }, [showCloudImport, t])

  const loadCloudVersions = async (providerId: ProviderId) => {
    const api = (window as any).nativeBridgeAPI
    if (!api?.vaultListCloudVersions) return
    try {
      setIsSearchingCloud(true)
      setCloudVersions([])
      console.log('[UI] Requesting cloud versions for provider:', providerId)
      const versions = await api.vaultListCloudVersions(providerId)
      console.log('[UI] Received cloud versions:', versions)
      setCloudVersions(versions || [])
      if (versions?.length > 0) {
        setSelectedVersionId(versions[0].id)
      } else {
        setSelectedVersionId('')
      }
    } catch (err) {
      console.warn('Failed to list cloud versions:', err)
    } finally {
      setIsSearchingCloud(false)
    }
  }

  const handleProviderChange = (providerId: ProviderId) => {
    setCloudImportProvider(providerId)
    setCloudImportError(null)
    loadCloudVersions(providerId)
  }

  const loadEntries = async () => {
    try {
      setLoading(true)
      const loadedEntries = await storageManager.getAllPasswordEntries()
      setEntries(loadedEntries)
      const label = await storageManager.refreshProviderStatus()
      setProviderLabel(label)
    } catch (error) {
      console.error('Failed to load entries:', error)
      alert(t('Failed to load passwords: {{message}}', { message: (error as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!copyMessage) return
    const timer = setTimeout(() => {
      setCopyMessage('')
      setCopyMessageType('')
    }, 1800)
    return () => clearTimeout(timer)
  }, [copyMessage])

  const repairVault = async () => {
    if (!confirm(t('Repair will remove unreadable items and migrate any plaintext records to encrypted form. Continue?'))) return
    try {
      setLoading(true)
      const summary = await storageManager.repairVault()
      await loadEntries()
      alert(t('Repair complete.\nTotal: {{total}}\nKept: {{kept}}\nMigrated: {{migrated}}\nRemoved: {{removed}}', {
        total: summary.total,
        kept: summary.kept,
        migrated: summary.migrated,
        removed: summary.removed
      }))
    } catch (e) {
      console.error('Repair failed:', e)
      alert(t('Repair failed: {{message}}', { message: (e as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  const handleExport = async () => {
    if (premiumTier === 'free') {
      alert(t('Export Vault Backup is a Premium feature. Upgrade to Premium to backup your vault.'))
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }
    try {
      setLoading(true)
      const data = await storageManager.exportVault()
      const api = (window as any).nativeBridgeAPI
      if (api && api.saveVaultFile) {
        const result = await api.saveVaultFile(data)
        if (result.success) {
          alert(t('Vault backup exported successfully!'))
        } else {
          alert(t('Export canceled or failed: {{message}}', { message: result.error || '' }))
        }
      } else {
        // Fallback for web: download as file
        const blob = new Blob([data], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `passgen-vault-${Date.now()}.json`
        a.click()
        URL.revokeObjectURL(url)
        alert(t('Vault backup downloaded!'))
      }
    } catch (e) {
      alert(t('Export failed: {{message}}', { message: (e as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  const handleImport = async () => {
    if (premiumTier === 'free') {
      alert(t('Import Vault Backup is a Premium feature. Upgrade to Premium to restore backups.'))
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }
    if (!confirm(t('Importing will replace your current vault. Make sure you have a backup! Continue?'))) return
    try {
      setLoading(true)
      const api = (window as any).nativeBridgeAPI
      let data: string
      if (api && api.openVaultFile) {
        const result = await api.openVaultFile()
        if (!result.success) {
          alert(t('Import canceled or failed: {{message}}', { message: result.error || '' }))
          return
        }
        data = result.data
      } else {
        // Fallback for web: file input
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.json'
        input.onchange = async (e: any) => {
          const file = e.target?.files?.[0]
          if (!file) return
          const text = await file.text()
          try {
            await storageManager.importVault(text)
            await loadEntries()
            alert(t('Vault imported successfully!'))
          } catch (err) {
            alert(t('Import failed: {{message}}', { message: (err as Error).message }))
          } finally {
            setLoading(false)
          }
        }
        input.click()
        return
      }
      await storageManager.importVault(data)
      await loadEntries()
      alert(t('Vault imported successfully!'))
    } catch (e) {
      alert(t('Import failed: {{message}}', { message: (e as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  const handleImportCSV = () => {
    const limit = getEntryLimit(premiumTier)
    const available = limit === null ? Infinity : Math.max(0, limit - entries.length)
    if (available <= 0) {
      alert(t('You have reached the free tier limit of 4 passwords. Please upgrade to Premium to import more.'))
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }

    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.csv'
    input.onchange = async (e: any) => {
      const file = e.target?.files?.[0]
      if (!file) return
      try {
        setLoading(true)
        const text = await file.text()
        const parsedEntries = parseImportCSV(text)
        if (parsedEntries.length === 0) {
          alert(t('No valid passwords found in CSV.'))
          return
        }

        const toImport = parsedEntries.slice(0, available)
        let count = 0
        for (const entry of toImport) {
          await storageManager.savePasswordEntry(entry)
          count++
        }

        await loadEntries()
        alert(t('Successfully imported {{count}} passwords from CSV.', { count }))
        if (parsedEntries.length > available) {
          alert(t('Only {{count}} passwords were imported due to free tier limits.', { count: available }))
          window.dispatchEvent(new Event('open-upgrade'))
        }
      } catch (err) {
        alert(t('Import CSV failed: {{message}}', { message: (err as Error).message }))
      } finally {
        setLoading(false)
      }
    }
    input.click()
  }

  const getUpgradeMessage = (providerId: ProviderId) => {
    if (providerId === 'google-drive') return t('Upgrade to Premium to enable Google Drive.')
    if (providerId === 'onedrive') return t('Upgrade to Premium to enable OneDrive.')
    if (providerId === 's3-compatible') return t('Upgrade to Premium to enable S3-compatible storage.')
    if (providerId === 'supabase') return t('Upgrade to Premium to enable Supabase Storage.')
    return t('Upgrade to access this provider.')
  }

  const openCloudImport = () => {
    setShowCloudImport(true)
    setIsKeyMismatch(false)
    setRecoveryPassword('')
  }

  const handleCloudImport = async () => {
    if (premiumTier === 'free') {
      alert(t('Import Vault Backup is a Premium feature. Upgrade to Premium to restore backups.'))
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }

    if (!isProviderAllowed(cloudImportProvider, premiumTier)) {
      setCloudImportError(getUpgradeMessage(cloudImportProvider))
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }

    const configuredMap: Record<ProviderId, boolean> = {
      local: false,
      'google-drive': cloudConfigStatus.googleDrive.connected,
      onedrive: cloudConfigStatus.oneDrive.connected,
      's3-compatible': cloudConfigStatus.s3Compatible,
      supabase: cloudConfigStatus.supabase,
      dropbox: false,
    }

    if (!configuredMap[cloudImportProvider]) {
      setCloudImportError(t('Not configured'))
      return
    }

    if (!confirm(t('Importing will replace your current vault. Make sure you have a backup! Continue?'))) return

    const api = (window as any).nativeBridgeAPI
    if (!api?.vaultImportFromCloud) {
      setCloudImportError(t('Vault backend is not available'))
      return
    }

    try {
      setCloudImportBusy(true)
      setCloudImportError(null)

      const pwd = isKeyMismatch ? recoveryPassword : undefined
      await api.vaultImportFromCloud(cloudImportProvider, selectedVersionId, pwd)

      await loadEntries()
      setShowCloudImport(false)
      alert(t('Cloud import complete.'))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message.includes('VAULT_KEY_MISMATCH')) {
        setIsKeyMismatch(true)
        setCloudImportError(t('This backup uses a different encryption key. Please enter the master password for this backup below.'))
        setCloudImportBusy(false)
        return
      }
      setCloudImportError(t('Cloud import failed: {{message}}', { message }))
    } finally {
      setCloudImportBusy(false)
    }
  }

  const escapeCSVValue = (value: unknown) => {
    const text = String(value ?? '')
    return `"${text.replace(/"/g, '""')}"`
  }

  const exportToCSV = () => {
    if (entries.length === 0) {
      alert(t('No passwords to export'))
      return
    }
    const csvHeader = 'Name,Username,Password,URL,Notes,Created At,Updated At\n'
    const csvRows = entries.map(entry =>
      [
        entry.name,
        entry.username,
        entry.password,
        entry.url,
        entry.notes,
        entry.createdAt,
        entry.updatedAt
      ].map(escapeCSVValue).join(',')
    ).join('\n')
    const csvContent = csvHeader + csvRows
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', 'passwords.csv')
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleSaveEntry = async () => {
    if (!newEntry.name || !newEntry.password) {
      alert(t('Name and password are required'))
      return
    }

    const limit = getEntryLimit(premiumTier)
    if (!isEditing && limit !== null && entries.length >= limit) {
      window.dispatchEvent(new Event('open-upgrade'))
      return
    }

    try {
      setLoading(true)
      if (isEditing && editingEntry) {
        // Update existing entry
        const updatedEntry: PasswordEntry = {
          ...editingEntry,
          name: newEntry.name,
          password: newEntry.password,
          username: newEntry.username,
          url: newEntry.url,
          notes: newEntry.notes,
          updatedAt: new Date().toISOString(),
        }

        await storageManager.updatePasswordEntry(updatedEntry)
        alert(t('Password updated successfully!'))
      } else {
        // Save new entry
        const entry: PasswordEntry = {
          id: Date.now().toString(),
          name: newEntry.name,
          password: newEntry.password,
          username: newEntry.username,
          url: newEntry.url,
          notes: newEntry.notes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }

        await storageManager.savePasswordEntry(entry)
        alert(t('Password saved successfully!'))
      }

      // Reset form and reload entries
      setNewEntry({ name: '', username: '', password: '', url: '', notes: '' })
      setShowAddForm(false)
      setIsEditing(false)
      setEditingEntry(null)
      await loadEntries()
    } catch (error) {
      console.error('Failed to save entry:', error)
      alert(t('Failed to save password: {{message}}', { message: (error as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  const handleAuditPasswords = async () => {
    setAuditRunning(true)
    try {
      const results: Record<string, number> = {}
      for (const entry of entries) {
        const count = await checkPasswordCompromised(entry.password)
        if (count > 0) {
          results[entry.id] = count
        }
      }
      setCompromisedEntries(results)
      if (Object.keys(results).length === 0) {
        alert(t('Great news! None of your passwords were found in known data breaches.'))
      } else {
        alert(t('Audit complete. We found {{count}} compromised passwords. Please update them immediately.', { count: Object.keys(results).length }))
      }
    } catch (err) {
      console.error(err)
      alert(t('Audit failed: {{message}}', { message: (err as Error).message }))
    } finally {
      setAuditRunning(false)
    }
  }

  const copyToClipboard = async (text: string) => {
    try {
      const ok = await copyText(text)
      setCopyMessage(ok ? t('Copied to clipboard') : t('Failed to copy'))
      setCopyMessageType(ok ? 'ok' : 'error')
    } catch (err) {
      console.error('Copy failed:', err)
      setCopyMessage(t('Failed to copy'))
      setCopyMessageType('error')
    }
  }

  const handleEditEntry = (entry: PasswordEntry) => {
    setIsEditing(true)
    setEditingEntry(entry)
    setNewEntry({
      name: entry.name,
      username: entry.username || '',
      password: entry.password,
      url: entry.url || '',
      notes: entry.notes || '',
    })
    setShowAddForm(true)
  }

  const handleSignIn = () => setShowAuthModal(true)

  const handleDesktopSignOut = async () => {
    const api = (window as any).nativeBridgeAPI
    if (!api?.authLogout) return

    try {
      setAuthBusy(true)
      await api.authLogout()
      setDesktopAccount(null)
      applyRemoteLicense(null)
      setPremiumTier(getPremiumTier())
    } catch (error) {
      alert(t('Connection failed: {{message}}', { message: (error as Error).message }))
    } finally {
      setAuthBusy(false)
    }
  }

  const handleDeleteEntry = async (entry: PasswordEntry) => {
    if (!confirm(t('Delete "{{name}}" from your vault? This cannot be undone.', { name: entry.name }))) return

    try {
      setLoading(true)
      await storageManager.deletePasswordEntry(entry.id)
      setExpandedEntries(prev => {
        const next = new Set(prev)
        next.delete(entry.id)
        return next
      })
      setCompromisedEntries(prev => {
        const next = { ...prev }
        delete next[entry.id]
        return next
      })
      if (editingEntry?.id === entry.id) {
        setIsEditing(false)
        setEditingEntry(null)
        setNewEntry({ name: '', username: '', password: '', url: '', notes: '' })
        setShowAddForm(false)
      }
      await loadEntries()
      alert(t('Password deleted successfully.'))
    } catch (error) {
      console.error('Failed to delete entry:', error)
      alert(t('Failed to delete password: {{message}}', { message: (error as Error).message }))
    } finally {
      setLoading(false)
    }
  }

  const filteredEntries = entries.filter(entry =>
    entry.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    entry.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    entry.url?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const toggleEntry = (entryId: string) => {
    setExpandedEntries(prev => {
      const newSet = new Set(prev)
      if (newSet.has(entryId)) {
        newSet.delete(entryId)
      } else {
        newSet.add(entryId)
      }
      return newSet
    })
  }

  const shouldShowAuthAction = premiumTier === 'free'


  return (
    <div className="password-vault">
      <div className="vault-header">
        <div className="header-left">
          <h2>{t('Password Vault')} {premiumTier !== 'free' && <span className="premium-badge">{t('Premium')}</span>}</h2>
        </div>
        <div className="vault-actions">
          {shouldShowAuthAction && session ? (
            <button onClick={() => signOut()} className="btn-secondary ghost" title={session.user.email}>
              {t('Sign Out')}
            </button>
          ) : shouldShowAuthAction && desktopAccount?.email ? (
            <button onClick={handleDesktopSignOut} className="btn-secondary ghost" title={desktopAccount.email} disabled={authBusy}>
              {t('Sign Out')}
            </button>
          ) : shouldShowAuthAction && !(window as any).nativeBridgeAPI?.authLogin ? (
            <button onClick={handleSignIn} className="btn-secondary" disabled={authBusy}>
              {authBusy ? t('Connecting...') : t('Sign In')}
            </button>
          ) : null}
          <button onClick={onGenerateNew} className="btn-primary">
            {t('Generate')}
          </button>
          <button onClick={() => {
            setShowAddForm(!showAddForm)
            if (showAddForm) {
              // Canceling
              setIsEditing(false)
              setEditingEntry(null)
              setNewEntry({ name: '', username: '', password: '', url: '', notes: '' })
            }
          }} className={showAddForm ? "btn-secondary" : "btn-primary"}>
            {showAddForm ? t('Cancel') : t('Add New')}
          </button>
          <div className="dropdown">
            <button className="btn-secondary dropdown-toggle" onClick={(e) => {
              const menu = e.currentTarget.nextElementSibling as HTMLElement
              menu.style.display = menu.style.display === 'block' ? 'none' : 'block'
            }}>
              {t('Actions')}
            </button>
            <div className="dropdown-menu">
              <button onClick={loadEntries} disabled={loading}>{t('Refresh')}</button>
              {((import.meta as any)?.env?.DEV as boolean) === true && (
                <button onClick={repairVault} disabled={loading}>{t('Repair Vault')}</button>
              )}
              <button onClick={handleAuditPasswords} disabled={loading || auditRunning}>
                {auditRunning ? t('Auditing...') : t('Audit Passwords')}
              </button>
              <button onClick={() => window.dispatchEvent(new Event('open-upgrade'))}>{t('Premium Access')}</button>
              <button onClick={() => window.dispatchEvent(new Event('open-storage-setup'))}>{t('Change Storage')}</button>
              <button onClick={handleImportCSV} disabled={loading}>{t('Import from CSV (iCloud / Chrome)')}</button>
              {premiumTier !== 'free' && (
                <>
                  <button onClick={handleExport} disabled={loading}>{t('Export Vault Backup')}</button>
                  <button onClick={handleImport} disabled={loading}>{t('Import Vault Backup')}</button>
                  <button onClick={openCloudImport} disabled={loading}>{t('Import from Cloud')}</button>
                  <button onClick={exportToCSV}>{t('Export to CSV')}</button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="search-bar">
        <input
          type="text"
          placeholder={t('Search passwords...')}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
      </div>

      {copyMessage && (
        <div className={`copy-toast ${copyMessageType === 'ok' ? 'copy-toast--ok' : 'copy-toast--error'}`}>
          {copyMessage}
        </div>
      )}

      {showAddForm && (
        <div className="add-form">
          <h3>{isEditing ? t('Edit Password') : t('Add New Password')}</h3>
          <div className="form-grid">
            <div className="form-group">
              <label>{t('Name *')}</label>
              <input
                type="text"
                value={newEntry.name}
                onChange={(e) => setNewEntry({ ...newEntry, name: e.target.value })}
                placeholder={t('e.g., Gmail, Facebook')}
              />
            </div>
            <div className="form-group">
              <label>{t('Username/Email')}</label>
              <input
                type="text"
                value={newEntry.username}
                onChange={(e) => setNewEntry({ ...newEntry, username: e.target.value })}
                placeholder="user@example.com"
                className="ltr-input"
              />
            </div>
            <div className="form-group">
              <label>{t('Password *')}</label>
              <div className="password-input-group">
                <input
                  type="text"
                  value={newEntry.password}
                  onChange={(e) => setNewEntry({ ...newEntry, password: e.target.value })}
                  placeholder={t('Enter or generate password')}
                  className="ltr-input"
                />
                <button
                  type="button"
                  onClick={() => setNewEntry((entry) => ({ ...entry, password: createPassword() }))}
                  className="generate-inline-btn"
                >
                  {t('Generate')}
                </button>
              </div>
            </div>
            <div className="form-group">
              <label>{t('URL')}</label>
              <input
                type="text"
                value={newEntry.url}
                onChange={(e) => setNewEntry({ ...newEntry, url: e.target.value })}
                placeholder="https://example.com"
                className="ltr-input"
              />
            </div>
            <div className="form-group full-width">
              <label>{t('Notes')}</label>
              <textarea
                value={newEntry.notes}
                onChange={(e) => setNewEntry({ ...newEntry, notes: e.target.value })}
                placeholder={t('Additional notes...')}
                rows={2}
              />
            </div>
          </div>
          <button onClick={handleSaveEntry} className="save-btn" disabled={loading}>
            {loading ? t('Saving...') : (isEditing ? t('Update Password') : t('Save Password'))}
          </button>
        </div>
      )}

      <div className="entries-list">
        {loading && <div className="loading">{t('Loading...')}</div>}

        {!loading && filteredEntries.length === 0 && (
          <div className="empty-state">
            <p>{t('No passwords stored yet.')}</p>
            <p>{t('Click "Add Password" to get started!')}</p>
          </div>
        )}

        {!loading && filteredEntries.map(entry => {
          const isExpanded = expandedEntries.has(entry.id)
          return (
            <div key={entry.id} className={`password-entry ${isExpanded ? 'expanded' : 'collapsed'}`}>
              <div className="entry-header" onClick={() => toggleEntry(entry.id)}>
                <button className="btn-expand" title={isExpanded ? t('Collapse') : t('Expand')}>
                  <Icon name="chevron" size={16} style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
                </button>
                <div className="entry-title">
                  <h3>
                    {entry.name}
                    {compromisedEntries[entry.id] && (
                      <span className="compromise-warning" title={t('Found in {{count}} known data breaches! Update immediately.', { count: compromisedEntries[entry.id] })}>
                        <Icon name="warning" size={14} />
                      </span>
                    )}
                  </h3>
                  {entry.url && (
                    <a href={entry.url} target="_blank" rel="noopener noreferrer" className="entry-url ltr-input" title={entry.url} onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        try {
                          return new URL(entry.url!).hostname.replace('www.', '')
                        } catch {
                          return entry.url
                        }
                      })()}
                    </a>
                  )}
                </div>
                <button onClick={(e) => { e.stopPropagation(); handleEditEntry(entry); }} className="btn-icon" title={t('Edit')}>
                  <Icon name="edit" size={16} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); handleDeleteEntry(entry); }} className="btn-icon btn-icon-danger" title={t('Delete')} disabled={loading}>
                  <Icon name="trash" size={16} />
                </button>
              </div>

              {isExpanded && <div className="entry-fields">
                {entry.username && (
                  <div className="field-row">
                    <div className="field-content">
                      <span className="field-label">{t('Username')}</span>
                      <span className="field-text ltr-input">{entry.username}</span>
                    </div>
                    <button onClick={() => copyToClipboard(entry.username!)} className="btn-copy" title={t('Copy username')}>
                      <Icon name="copy" size={14} />
                    </button>
                  </div>
                )}

                <div className="field-row">
                  <div className="field-content">
                    <span className="field-label">{t('Password')}</span>
                    <span className="field-text password-hidden">••••••••</span>
                  </div>
                  <button onClick={() => copyToClipboard(entry.password)} className="btn-copy" title={t('Copy password')}>
                    <Icon name="copy" size={14} />
                  </button>
                </div>

                {entry.notes && (
                  <div className="field-row notes-row">
                    <div className="field-content">
                      <span className="field-label">{t('Notes')}</span>
                      <span className="field-text notes-text">{entry.notes}</span>
                    </div>
                  </div>
                )}
              </div>}

              {isExpanded && <div className="entry-footer">
                <span className="entry-date">{t('Added {{date}}', { date: new Date(entry.createdAt).toLocaleDateString(language) })}</span>
              </div>}
            </div>
          )
        }
        )}
      </div>

      <div className="vault-footer">
        <div className="footer-row">
          <span className="footer-label">{t('Storage Provider')}</span>
          <span className="footer-value">{providerLabel}</span>
        </div>
        {sessionToken && (
          <div className="footer-row session-token-row">
            <span className="footer-label">{t('Extension Token')}</span>
            <div className="token-container">
              <input type="text" readOnly value={sessionToken} className="token-input ltr-input" />
              <button className="btn-copy-small" onClick={async () => { const ok = await copyText(sessionToken); if (!ok) alert(t('Failed to copy token')); }} title={t('Copy session token')}>
                <Icon name="copy" size={12} />
              </button>
            </div>
          </div>
        )}
        <div className="footer-encryption">
          <Icon name="lock" size={12} style={{ marginInlineEnd: '6px' }} />
          {t('All passwords are encrypted with your master password')}
        </div>
      </div>

      {showCloudImport && (
        <div className="modal-backdrop">
          <div className="modal cloud-import-modal">
            <h2>{t('Import from Cloud')}</h2>
            <p className="modal-sub">{t('Select a provider to restore your encrypted vault.')}</p>
            <div className="cloud-import-options">
              <label className={`cloud-import-option ${cloudImportProvider === 'google-drive' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="cloud-import-provider"
                  checked={cloudImportProvider === 'google-drive'}
                  onChange={() => handleProviderChange('google-drive')}
                />
                <img src="/google-drive.png" alt="Google Drive" />
                <div className="cloud-import-meta">
                  <span className="cloud-import-name">Google Drive</span>
                  <span className="cloud-import-status">
                    {cloudConfigStatus.googleDrive.connected
                      ? (cloudConfigStatus.googleDrive.email || t('Connected'))
                      : t('Not configured')}
                  </span>
                </div>
              </label>
              <label className={`cloud-import-option ${cloudImportProvider === 's3-compatible' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="cloud-import-provider"
                  checked={cloudImportProvider === 's3-compatible'}
                  onChange={() => handleProviderChange('s3-compatible')}
                />
                <img src="/aws-s3.svg" alt="S3-Compatible" />
                <div className="cloud-import-meta">
                  <span className="cloud-import-name">S3-Compatible</span>
                  <span className="cloud-import-status">
                    {cloudConfigStatus.s3Compatible ? t('Connected') : t('Not configured')}
                  </span>
                </div>
              </label>
              <label className={`cloud-import-option ${cloudImportProvider === 'supabase' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="cloud-import-provider"
                  checked={cloudImportProvider === 'supabase'}
                  onChange={() => handleProviderChange('supabase')}
                />
                <img src="/supabase.svg" alt="Supabase" />
                <div className="cloud-import-meta">
                  <span className="cloud-import-name">Supabase</span>
                  <span className="cloud-import-status">
                    {cloudConfigStatus.supabase ? t('Connected') : t('Not configured')}
                  </span>
                </div>
              </label>
              <label className={`cloud-import-option ${cloudImportProvider === 'onedrive' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="cloud-import-provider"
                  checked={cloudImportProvider === 'onedrive'}
                  onChange={() => handleProviderChange('onedrive')}
                />
                <img src="/onedrive.svg" alt="OneDrive" />
                <div className="cloud-import-meta">
                  <span className="cloud-import-name">{t('OneDrive (BYO Azure)')}</span>
                  <span className="cloud-import-status">
                    {cloudConfigStatus.oneDrive.connected
                      ? (cloudConfigStatus.oneDrive.email || t('Connected'))
                      : t('Not configured')}
                  </span>
                </div>
              </label>
            </div>

            <div className="cloud-version-selector">
              {isSearchingCloud ? (
                <div className="version-status searching">{t('Scanning for backups...')}</div>
              ) : cloudVersions.length > 0 ? (
                <>
                  <label className="version-label">{t('Available Backups')}</label>
                  <select
                    className="version-select"
                    value={selectedVersionId}
                    onChange={(e) => setSelectedVersionId(e.target.value)}
                  >
                    {cloudVersions.map(v => (
                      <option key={v.id} value={v.id}>
                        {new Date(v.createdAt).toLocaleString(language)} {v.name ? `(${v.name})` : ''}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <div className="version-status none">{t('No backups found for this account.')}</div>
              )}
            </div>

            {isKeyMismatch && (
              <div className="recovery-password-section">
                <label className="version-label" style={{ color: '#ef4444' }}>{t('Backup Master Password')}</label>
                <input
                  type="password"
                  className="master-password-input"
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder={t('Enter password for this backup')}
                  autoFocus
                />
              </div>
            )}

            {cloudImportError && <div className="cloud-import-error">{cloudImportError}</div>}
            <div className="cloud-import-actions">
              <button className="btn-secondary" onClick={() => setShowCloudImport(false)} disabled={cloudImportBusy}>
                {t('Cancel')}
              </button>
              <button
                className="btn-primary"
                onClick={handleCloudImport}
                disabled={cloudImportBusy || isSearchingCloud || cloudVersions.length === 0}
              >
                {cloudImportBusy ? t('Importing...') : (isKeyMismatch ? t('Unlock & Restore') : t('Restore Selected'))}
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={(user) => {
          setSession({ user })
          alert(t('Signed in as {{email}}', { email: user.email }))
        }}
      />
    </div>
  )
}

export default PasswordVault
