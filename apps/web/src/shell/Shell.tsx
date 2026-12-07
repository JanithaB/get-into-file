import { tools, type ToolId } from '@easydoc/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { WebsiteSettings } from '../lib/settings'
import { AdRail, useAdSlots } from './ads'

const ready = new Set<ToolId>(['merge', 'organize', 'split', 'compress', 'delete', 'watermark', 'rotate', 'extract', 'page-numbers', 'pdf-to-images', 'image-to-pdf', 'resize-image', 'crop-image', 'compress-image'])

function ToolMenu({
  label,
  items,
  open,
  current,
  onToggle,
  onClose
}: {
  label: string
  items: readonly { id: ToolId; label: string }[]
  open: boolean
  current: boolean
  onToggle: () => void
  onClose: () => void
}) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) onClose()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  return (
    <div className="tool-menu" ref={menuRef}>
      <button
        type="button"
        className={`tool-menu-button${current ? ' active' : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={onToggle}
      >
        {label}
      </button>
      {open && (
        <div className="tool-menu-panel" role="menu">
          {items.map(tool => (
            <NavLink
              key={tool.id}
              role="menuitem"
              to={tool.id === 'merge' ? '/' : `/tools/${tool.id}`}
              end={tool.id === 'merge'}
              className={({ isActive }) => `tool-tab${isActive ? ' active' : ''}`}
              onClick={onClose}
            >
              {tool.label}
              {!ready.has(tool.id) && <span className="soon">Soon</span>}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme
  document.getElementById('theme-color-meta')?.setAttribute('content', theme === 'dark' ? '#181816' : '#EFECE6')
  try {
    localStorage.setItem('pdf-merge-theme', theme)
  } catch {
    /* storage can be unavailable */
  }
}

export function Shell({ settings, children }: { settings: WebsiteSettings; children: ReactNode }) {
  const slots = useAdSlots()
  const [theme, setTheme] = useState<'dark' | 'light'>(
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
  )
  const location = useLocation()
  const [openMenu, setOpenMenu] = useState<'pdf' | 'image' | null>(null)
  const desktopAds = slots.filter(slot => slot.id.startsWith('sidebar-'))
  const pdfTools = tools.filter(tool => tool.group === 'pdf')
  const imageTools = tools.filter(tool => tool.group === 'image')
  const currentId = location.pathname === '/' ? 'merge' : location.pathname.split('/').pop()

  return (
    <>
      <header className="site-header">
        <NavLink className="brand" to="/" aria-label={`${settings.siteName} home`}>
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">{settings.siteName}</span>
        </NavLink>
        <nav className="tool-nav" aria-label="Tools">
          <ToolMenu
            label="PDF tools"
            items={pdfTools}
            open={openMenu === 'pdf'}
            current={pdfTools.some(tool => tool.id === currentId)}
            onToggle={() => setOpenMenu(menu => menu === 'pdf' ? null : 'pdf')}
            onClose={() => setOpenMenu(null)}
          />
          <ToolMenu
            label="Image tools"
            items={imageTools}
            open={openMenu === 'image'}
            current={imageTools.some(tool => tool.id === currentId)}
            onToggle={() => setOpenMenu(menu => menu === 'image' ? null : 'image')}
            onClose={() => setOpenMenu(null)}
          />
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => {
              const next = theme === 'dark' ? 'light' : 'dark'
              applyTheme(next)
              setTheme(next)
            }}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <NavLink className="header-pill" to="/">Get started</NavLink>
        </div>
      </header>
      <div className={desktopAds.length ? 'page-layout with-ads' : 'page-layout'}>
        <main>
          {children}
          <AdRail slots={slots.filter(slot => slot.id === 'mobile-1')} />
          <footer className="site-footer">
            <span>{settings.siteName}. Simple document tools, built with privacy in mind.</span>
            <nav>
              <NavLink to="/about">About</NavLink>
              <NavLink to="/privacy">Privacy</NavLink>
              <NavLink to="/terms">Terms</NavLink>
              <NavLink to="/feedback">Feedback</NavLink>
            </nav>
          </footer>
        </main>
        <AdRail slots={desktopAds} />
      </div>
    </>
  )
}
