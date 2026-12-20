import React, { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import './CustomTitleBar.css'
import { useI18n } from '../services/i18n'
import { useTheme } from '../services/theme'

interface CustomTitleBarProps {
  title?: string
}

export const CustomTitleBar: React.FC<CustomTitleBarProps> = ({ title = 'PassGen' }) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null)
  const { t } = useI18n()
  const [theme, setTheme] = useTheme()
  const themeLabel = theme === 'dark' ? t('Light mode') : t('Dark mode')

  const handleMinimize = () => {
    (window as any).nativeBridgeAPI?.minimize()
  }

  const handleMaximize = () => {
    (window as any).nativeBridgeAPI?.maximize()
  }

  const handleClose = () => {
    (window as any).nativeBridgeAPI?.close()
  }

  const toggleMenu = (menu: string) => {
    setActiveMenu(activeMenu === menu ? null : menu)
  }

  const closeMenus = () => {
    setActiveMenu(null)
  }

  const sendHelpAction = (channel: string) => {
    closeMenus()
      ; (window as any).nativeBridgeAPI?.emit?.(channel)
  }

  return (
    <div className="custom-title-bar">
      <div className="title-bar-left">
        <img src="icon.png" alt="" className="title-bar-logo" />
        <span className="title-bar-name">{title}</span>

        <div className="menu-bar">
          <div className="menu-item">
            <button
              className={`menu-button ${activeMenu === 'file' ? 'active' : ''}`}
              onClick={() => toggleMenu('file')}
            >
              {t('File')}
            </button>
            {activeMenu === 'file' && (
              <>
                <div className="menu-overlay" onClick={closeMenus}></div>
                <div className="menu-dropdown">
                  <button className="menu-dropdown-item" onClick={() => { closeMenus(); window.dispatchEvent(new CustomEvent('vault-import')); }}>
                    <span>{t('Open Vault Backup')}</span>
                    <span className="shortcut">Ctrl+O</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={() => { closeMenus(); window.dispatchEvent(new CustomEvent('vault-export')); }}>
                    <span>{t('Save Vault Backup')}</span>
                    <span className="shortcut">Ctrl+S</span>
                  </button>
                  <div className="menu-divider"></div>
                  <button className="menu-dropdown-item" onClick={() => { closeMenus(); window.dispatchEvent(new Event('open-settings')); }}>
                    <span>{t('Settings')}</span>
                    <span className="shortcut">Ctrl+,</span>
                  </button>
                  <div className="menu-divider"></div>
                  <button className="menu-dropdown-item" onClick={() => { closeMenus(); handleClose(); }}>
                    <span>{t('Exit')}</span>
                    <span className="shortcut">Alt+F4</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="menu-item">
            <button
              className={`menu-button ${activeMenu === 'view' ? 'active' : ''}`}
              onClick={() => toggleMenu('view')}
            >
              {t('View')}
            </button>
            {activeMenu === 'view' && (
              <>
                <div className="menu-overlay" onClick={closeMenus}></div>
                <div className="menu-dropdown">
                  <button className="menu-dropdown-item" onClick={closeMenus}>
                    <span>{t('Reload')}</span>
                    <span className="shortcut">Ctrl+R</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={closeMenus}>
                    <span>{t('Toggle DevTools')}</span>
                    <span className="shortcut">F12</span>
                  </button>
                  <div className="menu-divider"></div>
                  <button className="menu-dropdown-item" onClick={closeMenus}>
                    <span>{t('Actual Size')}</span>
                    <span className="shortcut">Ctrl+0</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={closeMenus}>
                    <span>{t('Zoom In')}</span>
                    <span className="shortcut">Ctrl++</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={closeMenus}>
                    <span>{t('Zoom Out')}</span>
                    <span className="shortcut">Ctrl+-</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="menu-item">
            <button
              className={`menu-button ${activeMenu === 'help' ? 'active' : ''}`}
              onClick={() => toggleMenu('help')}
            >
              {t('Help')}
            </button>
            {activeMenu === 'help' && (
              <>
                <div className="menu-overlay" onClick={closeMenus}></div>
                <div className="menu-dropdown">
                  <button className="menu-dropdown-item" onClick={() => sendHelpAction('help:documentation')}>
                    <span>{t('Documentation')}</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={() => sendHelpAction('help:shortcuts')}>
                    <span>{t('Keyboard Shortcuts')}</span>
                  </button>
                  <div className="menu-divider"></div>
                  <button className="menu-dropdown-item" onClick={() => sendHelpAction('help:check-updates')}>
                    <span>{t('Check for Updates')}</span>
                  </button>
                  <button className="menu-dropdown-item" onClick={() => sendHelpAction('help:releases')}>
                    <span>{t('GitHub Releases')}</span>
                  </button>
                  <div className="menu-divider"></div>
                  <button className="menu-dropdown-item" onClick={() => sendHelpAction('help:about')}>
                    <span>{t('About PassGen')}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {!Capacitor.isNativePlatform() && (
        <div className="title-bar-right">
          <button
            className="title-bar-button theme-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={themeLabel}
            aria-label={themeLabel}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {theme === 'dark' ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </>
              ) : (
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              )}
            </svg>
          </button>
          <button className="title-bar-button minimize-btn" onClick={handleMinimize} title={t('Minimize')}>
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path d="M0 6h12" stroke="currentColor" strokeWidth="1" />
            </svg>
          </button>
          <button className="title-bar-button maximize-btn" onClick={handleMaximize} title={t('Maximize')}>
            <svg width="12" height="12" viewBox="0 0 12 12">
              <rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1" />
            </svg>
          </button>
          <button className="title-bar-button close-btn" onClick={handleClose} title={t('Close')}>
            <svg width="12" height="12" viewBox="0 0 12 12">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
