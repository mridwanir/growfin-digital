'use client'

import type { KeyboardEvent } from 'react'

import type { ViewportMode } from './context'

import { cn } from 'cn'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Loader2,
  Monitor,
  Palette,
  Redo2,
  Search,
  Smartphone,
  Undo2,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ACTIVE_THEMES, ROAST_CRAFT_MANIFEST, UPCOMING_THEMES } from '@/features/storefront'

import {
  useEditorActions,
  useEditorHistoryStatus,
  useEditorSaveStatus,
  useEditorStore,
  useEditorViewport,
} from './context'

export interface StorefrontEditorToolbarProps {
  className?: string
}

const VIEWPORT_MODES: ViewportMode[] = ['desktop', 'mobile']

export function StorefrontEditorToolbar({ className }: StorefrontEditorToolbarProps) {
  const { activeViewport, setActiveViewport } = useEditorViewport()
  const { canRedo, canUndo } = useEditorHistoryStatus()
  const {
    discardError,
    hasDraftChanges,
    isDiscarding,
    isPublishing,
    publishError,
    publishNotification,
    saveStatus,
  } = useEditorSaveStatus()
  const { layoutId, tenantName } = useEditorStore(
    useShallow(state => ({
      layoutId: state.theme.layoutId,
      tenantName: state.tenant.name,
    })),
  )
  const { discardDraft, publishDraft, redo, undo, updateTheme } = useEditorActions()

  const t = useTranslations('editor')
  const [themeDialogOpen, setThemeDialogOpen] = useState(false)
  const [themeSearch, setThemeSearch] = useState('')

  const activeTheme = useMemo(
    () => ACTIVE_THEMES.find(item => item.id === layoutId) ?? ROAST_CRAFT_MANIFEST,
    [layoutId],
  )
  const normalizedSearch = themeSearch.trim().toLowerCase()

  const filteredActiveThemes = useMemo(
    () =>
      ACTIVE_THEMES.filter(
        item =>
          normalizedSearch.length === 0 ||
          item.name.toLowerCase().includes(normalizedSearch) ||
          item.subtitle.toLowerCase().includes(normalizedSearch),
      ),
    [normalizedSearch],
  )

  const filteredUpcomingThemes = useMemo(
    () =>
      UPCOMING_THEMES.filter(
        item =>
          normalizedSearch.length === 0 ||
          item.name.toLowerCase().includes(normalizedSearch) ||
          item.subtitle.toLowerCase().includes(normalizedSearch),
      ),
    [normalizedSearch],
  )

  const viewportOptions: Array<{
    ariaLabel: string
    icon: typeof Monitor
    label: string
    mode: ViewportMode
  }> = [
    {
      ariaLabel: t('toolbar.viewport.desktopLabel'),
      icon: Monitor,
      label: t('toolbar.viewport.desktop'),
      mode: 'desktop',
    },
    {
      ariaLabel: t('toolbar.viewport.mobileLabel'),
      icon: Smartphone,
      label: t('toolbar.viewport.mobile'),
      mode: 'mobile',
    },
  ]

  const handleViewportKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = VIEWPORT_MODES.indexOf(activeViewport)
    let targetIndex = -1

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      targetIndex = (currentIndex + 1) % VIEWPORT_MODES.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      targetIndex = (currentIndex - 1 + VIEWPORT_MODES.length) % VIEWPORT_MODES.length
    }

    if (targetIndex >= 0) {
      const nextMode = VIEWPORT_MODES[targetIndex]
      if (nextMode) {
        setActiveViewport(nextMode)
        const buttons = event.currentTarget.querySelectorAll('button')
        buttons[targetIndex]?.focus()
      }
    }
  }

  const errorBanner = publishError ?? discardError

  return (
    <header
      aria-label={t('toolbar.ariaLabel')}
      data-slot="storefront-editor-toolbar"
      className={cn(
        'border-separator bg-card flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-2 lg:h-14 lg:flex-nowrap lg:py-0',
        className,
      )}
    >
      {/* Left slot: Exit link, tenant/page context, Draft status pill */}
      <div className="flex shrink-0 items-center gap-2.5">
        <Link
          className="text-secondary hover:text-primary hover:bg-sunken focus-visible:outline-focus inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/dashboard"
        >
          <ArrowLeft className="size-3.5" />
          <span>{t('toolbar.exit')}</span>
        </Link>

        <span aria-hidden="true" className="bg-separator h-4 w-px shrink-0" />

        <div className="flex items-center gap-1.5">
          <span className="text-primary max-w-48 truncate text-sm font-semibold">{tenantName}</span>
          <span
            className="bg-sunken text-secondary rounded px-1.5 py-0.5 font-mono text-xs"
            data-testid="toolbar-page-context"
          >
            {t('toolbar.pageContext')}
          </span>
        </div>

        {hasDraftChanges && (
          <Badge data-testid="draft-status-pill" size="sm" tone="warning">
            {t('toolbar.draft')}
          </Badge>
        )}
      </div>

      {/* Center slot: 2-option Desktop/Mobile ToggleGroup + Theme Switcher */}
      <div className="flex items-center gap-2">
        <ToggleGroup
          aria-label={t('toolbar.viewport.ariaLabel')}
          className="border-subtle bg-sunken rounded-lg border p-1"
          orientation="horizontal"
          size="sm"
          value={[activeViewport]}
          onKeyDown={handleViewportKeyDown}
          onValueChange={val => {
            const next = val[val.length - 1] as ViewportMode | undefined
            if (next) {
              setActiveViewport(next)
            }
          }}
        >
          {viewportOptions.map(({ ariaLabel, icon: Icon, label, mode }) => (
            <ToggleGroupItem
              key={mode}
              aria-label={ariaLabel}
              className="data-pressed:bg-card data-pressed:text-primary data-pressed:shadow-raised h-7 gap-1.5 px-2.5 text-xs font-medium"
              value={mode}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <Dialog
          open={themeDialogOpen}
          onOpenChange={open => {
            setThemeDialogOpen(open)
            if (!open) {
              setThemeSearch('')
            }
          }}
        >
          <DialogTrigger
            render={
              <Button className="h-8 gap-1.5 text-xs" size="sm" type="button" variant="outline">
                <Palette className="size-3.5" />
                <span>{t('toolbar.themeSwitcher.triggerLabel', { theme: activeTheme.name })}</span>
              </Button>
            }
          />
          <DialogContent
            className="max-w-2xl"
            closeLabel={t('toolbar.themeSwitcher.close')}
            data-testid="theme-switcher-dialog"
          >
            <DialogHeader>
              <DialogTitle>{t('toolbar.themeSwitcher.title')}</DialogTitle>
              <DialogDescription>{t('toolbar.themeSwitcher.description')}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="text-secondary pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  aria-label={t('toolbar.themeSwitcher.searchPlaceholder')}
                  className="pl-9"
                  placeholder={t('toolbar.themeSwitcher.searchPlaceholder')}
                  type="search"
                  value={themeSearch}
                  onChange={event => setThemeSearch(event.target.value)}
                />
              </div>

              {filteredActiveThemes.length === 0 && filteredUpcomingThemes.length === 0 ? (
                <p className="text-secondary py-6 text-center text-sm">
                  {t('toolbar.themeSwitcher.noResults')}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredActiveThemes.map(item => {
                    const isSelected = activeTheme.id === item.id
                    return (
                      <button
                        key={item.id}
                        aria-pressed={isSelected}
                        type="button"
                        onClick={() => {
                          updateTheme({ layoutId: item.id })
                          setThemeDialogOpen(false)
                        }}
                        className={cn(
                          'focus-visible:outline-focus flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                          isSelected
                            ? 'border-accent-border bg-accent-subtle'
                            : 'border-subtle bg-card hover:bg-sunken',
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="border-subtle mt-0.5 size-5 shrink-0 rounded-full border"
                            style={{ backgroundColor: item.defaultTokens.accent }}
                          />
                          <div className="min-w-0">
                            <div className="text-primary text-sm font-semibold">{item.name}</div>
                            <div className="text-secondary text-xs">{item.subtitle}</div>
                          </div>
                        </div>
                        <Badge size="sm" tone="accent">
                          {t('toolbar.themeSwitcher.activeBadge')}
                        </Badge>
                      </button>
                    )
                  })}

                  {filteredUpcomingThemes.map(upcoming => (
                    <button
                      key={upcoming.id}
                      disabled
                      className="border-subtle bg-sunken flex cursor-not-allowed items-start justify-between gap-3 rounded-lg border p-3 text-left opacity-65"
                      type="button"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="border-subtle mt-0.5 size-5 shrink-0 rounded-full border"
                          style={{ backgroundColor: upcoming.accentColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-primary text-sm font-medium">{upcoming.name}</div>
                          <div className="text-secondary text-xs">{upcoming.subtitle}</div>
                        </div>
                      </div>
                      <Badge size="sm" tone="neutral">
                        {t('toolbar.themeSwitcher.soonBadge')}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button size="sm" type="button" variant="outline" />}>
                {t('toolbar.themeSwitcher.close')}
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Right slot: Undo/Redo, autosave status, Discard changes, Publish */}
      <div className="flex items-center gap-2">
        {publishNotification && (
          <div
            aria-live="polite"
            className="bg-success-subtle text-success-text border-success-border motion-safe:animate-in motion-safe:fade-in shadow-raised flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium"
            data-slot="publish-toast"
            role="status"
          >
            <Check className="text-success-text size-3.5" />
            <span>{publishNotification}</span>
          </div>
        )}
        {errorBanner && (
          <div
            className="text-danger-text flex items-center gap-1.5 text-xs font-medium"
            role="alert"
          >
            <AlertCircle className="size-3.5" />
            <span>{errorBanner}</span>
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button
            aria-label={t('toolbar.undo')}
            className="text-secondary hover:text-primary"
            disabled={!canUndo || isDiscarding || isPublishing}
            size="icon-sm"
            title={t('toolbar.undo')}
            type="button"
            variant="ghost"
            onClick={undo}
          >
            <Undo2 />
          </Button>
          <Button
            aria-label={t('toolbar.redo')}
            className="text-secondary hover:text-primary"
            disabled={!canRedo || isDiscarding || isPublishing}
            size="icon-sm"
            title={t('toolbar.redo')}
            type="button"
            variant="ghost"
            onClick={redo}
          >
            <Redo2 />
          </Button>
        </div>

        {saveStatus === 'saving' && (
          <Badge
            className="gap-1 text-xs font-normal"
            data-testid="save-status-saving"
            tone="neutral"
          >
            <Loader2 className="size-3 animate-spin" />
            <span>{t('toolbar.saving')}</span>
          </Badge>
        )}
        {saveStatus === 'saved' && (
          <Badge
            className="gap-1 text-xs font-normal"
            data-testid="save-status-saved"
            tone="neutral"
          >
            <Check className="text-success-text size-3" />
            <span>{t('toolbar.saved')}</span>
          </Badge>
        )}
        {saveStatus === 'error' && (
          <Badge
            className="gap-1 text-xs font-normal"
            data-testid="save-status-error"
            tone="danger"
          >
            <AlertCircle className="size-3" />
            <span>{t('toolbar.saveError')}</span>
          </Badge>
        )}
        {saveStatus === 'idle' && (
          <Badge
            className="gap-1 text-xs font-normal"
            data-testid="save-status-idle"
            tone="neutral"
          >
            <span>{t('toolbar.saved')}</span>
          </Badge>
        )}

        <Button
          disabled={saveStatus === 'saving' || isPublishing || isDiscarding}
          size="sm"
          type="button"
          variant="outline"
          onClick={() =>
            void discardDraft({
              discardDraftFailed: t('errors.discardDraftFailed'),
            })
          }
        >
          {isDiscarding ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              <span>{t('toolbar.discarding')}</span>
            </>
          ) : (
            t('toolbar.discardChanges')
          )}
        </Button>

        <Button
          disabled={saveStatus === 'saving' || isPublishing || isDiscarding}
          size="sm"
          type="button"
          variant="default"
          onClick={() =>
            void publishDraft({
              publishDraftFailed: t('errors.publishDraftFailed'),
              publishSuccess: t('toolbar.publishSuccess'),
              saveBeforePublishFailed: t('errors.saveBeforePublishFailed'),
            })
          }
        >
          {isPublishing ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              <span>{t('toolbar.publishing')}</span>
            </>
          ) : (
            t('toolbar.publish')
          )}
        </Button>
      </div>
    </header>
  )
}
