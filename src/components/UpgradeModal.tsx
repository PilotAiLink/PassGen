import { useEffect, useState } from 'react'
import { ConfigStore } from '../services/configStore'
import { applyRemoteLicense, redeemPolarLicense } from '../services/license'
import { Capacitor } from '@capacitor/core'
import { purchasePackage, getSubscriptionOfferings, checkPremiumStatus } from '../services/revenuecat'
import './UpgradeModal.css'
import { useI18n } from '../services/i18n'
import { openCustomerPortal, openUpgradeCheckout, UPGRADE_PRICE_LABEL } from '../services/upgrade'
import Icon from './Icon'

interface UpgradeModalProps {
  open: boolean
  onClose: () => void
}

export default function UpgradeModal({ open, onClose }: UpgradeModalProps) {
  const store = new ConfigStore()
  const { t } = useI18n()
  const [installId, setInstallId] = useState<string>('')
  const [offerings, setOfferings] = useState<any>(null)
  const isNative = Capacitor.isNativePlatform()

  useEffect(() => {
    if (open) {
      setInstallId(store.getInstallId())
      if (isNative) {
        getSubscriptionOfferings().then((offs) => {
          if (offs) setOfferings(offs)
        })
      }
    }
  }, [open, isNative])

  const [licenseKey, setLicenseKey] = useState('')
  const [redeeming, setRedeeming] = useState(false)

  const redeemLicenseKey = async () => {
    if (!licenseKey) { alert(t('Enter license key')); return }
    try {
      setRedeeming(true)
      // Keys bought through Polar are checked with Polar directly.
      const outcome = await redeemPolarLicense(licenseKey)
      if (outcome === 'activated') {
        onClose()
        alert(t('Premium activated. Enjoy!'))
        return
      }
      if (outcome === 'activation_limit') {
        alert(t('This license key is already active on the maximum number of devices.'))
        return
      }
      // Not a Polar key: fall back to keys issued before the move to Polar.
      const api = (window as any).nativeBridgeAPI
      let legacy: any = null
      try {
        legacy = api?.licenseRedeem ? await api.licenseRedeem({ licenseKey, deviceId: installId }) : null
      } catch {
        legacy = null
      }
      if (legacy?.isPremium) {
        applyRemoteLicense(legacy)
        onClose()
        alert(t('Premium activated. Enjoy!'))
      } else {
        alert(t('License key not found. Check the key and try again.'))
      }
    } catch (e: any) {
      alert(t('License redeem failed: {{message}}', { message: e.message }))
    } finally {
      setRedeeming(false)
    }
  }

  const openPage = async (open: () => Promise<void>) => {
    try {
      await open()
    } catch (error: any) {
      alert(t('Failed to open payment page: {{message}}', { message: error?.message || 'Unknown error' }))
    }
  }

  if (!open) return null

  if (store.isPremium()) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal upgrade-modal" onClick={(e) => e.stopPropagation()}>
          <div className="upgrade-hero success">
            <div className="eyebrow">{t('Premium active')}</div>
            <h2><Icon name="crown" size={22} /> {t('You are already a Premium user!')}</h2>
            <p>{t('Enjoy unlimited passwords and cloud sync.')}</p>
            <button className="btn-primary" onClick={onClose}>{t('Close')}</button>
          </div>
        </div>
      </div>
    )
  }

  if (isNative) {
    const handlePurchase = async (pkg: any) => {
      try {
        setRedeeming(true)
        await purchasePackage(pkg)
        const status = await checkPremiumStatus()
        if (status !== 'free') {
          store.setPremium(true)
          alert(t('Purchase successful! Premium unlocked.'))
          onClose()
        }
      } catch (err: any) {
        if (err.code !== 1) alert(t('Purchase failed: {{msg}}', { msg: err.message }))
      } finally {
        setRedeeming(false)
      }
    }

    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal upgrade-modal" onClick={(e) => e.stopPropagation()}>
          <div className="upgrade-hero">
            <div className="eyebrow">{t('PassGen Premium')}</div>
            <h2>{t('Unlock Premium Features')}</h2>
            <p className="modal-sub">{t('Unlimited passwords, cloud backup, and advanced security.')}</p>
          </div>

          <div className="activation-card" style={{ marginTop: '20px' }}>
            {!offerings && <p style={{ textAlign: 'center' }}>{t('Loading plans...')}</p>}
            {offerings && offerings.availablePackages.map((pkg: any) => (
              <div key={pkg.identifier} className="method-option" onClick={() => handlePurchase(pkg)} style={{ marginBottom: '10px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{pkg.product.title}</div>
                  <div style={{ fontSize: '0.9rem', opacity: 0.8 }}>{pkg.product.description}</div>
                </div>
                <div style={{ fontWeight: 'bold', fontSize: '1.2rem' }}>
                  {pkg.product.priceString}
                </div>
              </div>
            ))}
          </div>

          <div className="actions" style={{ marginTop: '20px' }}>
            <button className="btn-secondary ghost" onClick={onClose}>{t('Cancel')}</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal premium-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="premium-close" onClick={onClose} aria-label={t('Close')}>×</button>
        <h2>{t('PassGen Premium')}</h2>
        <p className="premium-price"><strong>{UPGRADE_PRICE_LABEL}</strong> {t('one-time payment')}</p>
        <ul className="premium-benefits">
          <li>{t('Unlimited passwords')}</li>
          <li>{t('Cloud sync: Google Drive, OneDrive, S3 and Supabase')}</li>
          <li>{t('Vault backup and restore')}</li>
          <li>{t('Unlimited developer tools')}</li>
        </ul>
        <button type="button" className="premium-buy" onClick={() => openPage(openUpgradeCheckout)}>
          {t('Buy Premium – {{price}}', { price: UPGRADE_PRICE_LABEL })}
        </button>

        <form
          className="premium-key"
          onSubmit={(e) => {
            e.preventDefault()
            redeemLicenseKey()
          }}
        >
          <label htmlFor="premium-license-key">{t('Already paid? Paste your license key')}</label>
          <div className="premium-key-row">
            <input
              id="premium-license-key"
              type="text"
              placeholder={t('License Key')}
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              className="ltr-input"
              autoComplete="off"
            />
            <button type="submit" disabled={redeeming || !licenseKey.trim()}>
              {redeeming ? t('Redeeming...') : t('Activate')}
            </button>
          </div>
          <button type="button" className="premium-link" onClick={() => openPage(openCustomerPortal)}>
            {t('Where is my key?')}
          </button>
        </form>
      </div>
    </div>
  )
}
