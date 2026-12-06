'use client'

import type { ReactNode } from 'react'

import type {
  AnnouncementBarContent,
  CatalogGridContent,
  FeaturedCategoriesContent,
  GalleryBlockContent,
  GalleryBlockImage,
  HeaderNavContent,
  HeaderNavLink,
  HeroBlockContent,
  OperatingHoursBlockContent,
  ReviewsBlockContent,
  SerializedTestimonial,
  StorefrontBlockType,
  StorefrontFooterContent,
  StoryContent,
  WhatsAppButtonContent,
} from '@/features/storefront'
import type { Weekday } from '@/lib/config/operating-hours'

import { cn } from 'cn'
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'
import { getThemeManifest, ROAST_CRAFT_MANIFEST } from '@/features/storefront'
import { isWeekday, WEEKDAY_KEYS } from '@/lib/config/operating-hours'

import { useEditorActions, useEditorStore, useSelectedBlock } from './context'

type SectionTitleKey =
  | 'sections.announcement_bar'
  | 'sections.catalog_grid'
  | 'sections.featured_categories'
  | 'sections.gallery'
  | 'sections.header_nav'
  | 'sections.hero'
  | 'sections.operating_hours'
  | 'sections.reviews'
  | 'sections.storefront_footer'
  | 'sections.story'
  | 'sections.whatsapp_button'

const SECTION_TITLE_KEYS: Record<StorefrontBlockType, SectionTitleKey> = {
  announcement_bar: 'sections.announcement_bar',
  catalog_grid: 'sections.catalog_grid',
  featured_categories: 'sections.featured_categories',
  gallery: 'sections.gallery',
  header_nav: 'sections.header_nav',
  hero: 'sections.hero',
  operating_hours: 'sections.operating_hours',
  reviews: 'sections.reviews',
  storefront_footer: 'sections.storefront_footer',
  story: 'sections.story',
  whatsapp_button: 'sections.whatsapp_button',
}

const ALL_CATEGORIES_VALUE = '__all__'

interface CanonicalDailySchedule {
  close: string
  day: Weekday
  isClosed: boolean
  open: string
}

function readBlockRecord(content: unknown): Record<string, unknown> {
  return typeof content === 'object' && content !== null && !Array.isArray(content)
    ? (content as Record<string, unknown>)
    : {}
}

function readString(raw: Record<string, unknown>, key: string): string {
  const value = raw[key]
  return typeof value === 'string' ? value : ''
}

function readOptionalBoolean(raw: Record<string, unknown>, key: string): boolean | undefined {
  const value = raw[key]
  return typeof value === 'boolean' ? value : undefined
}

function readOptionalNumber(raw: Record<string, unknown>, key: string): number | undefined {
  const value = raw[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function readStringArray(raw: Record<string, unknown>, key: string): string[] {
  const value = raw[key]
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function readSocialLinks(raw: unknown): {
  facebook: string
  instagram: string
  tiktok: string
  whatsapp: string
} {
  const record = readBlockRecord(raw)
  return {
    facebook: readString(record, 'facebook'),
    instagram: readString(record, 'instagram'),
    tiktok: readString(record, 'tiktok'),
    whatsapp: readString(record, 'whatsapp'),
  }
}

function normalizeHexForColorInput(value: string | undefined, fallback: string): string {
  if (!value) return fallback
  const trimmed = value.trim()
  return /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : fallback
}

const galleryImageListCache = new WeakMap<object, GalleryBlockImage[]>()
const inspectorSubListItemKeys = new WeakMap<object, string>()

function hasOwnRecordProperty<K extends string>(
  value: object,
  key: K,
): value is Record<K, unknown> {
  return key in value
}

function isHeaderNavLink(value: unknown): value is HeaderNavLink {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    hasOwnRecordProperty(value, 'href') &&
    typeof value.href === 'string' &&
    hasOwnRecordProperty(value, 'label') &&
    typeof value.label === 'string'
  )
}

function isGalleryBlockImage(value: unknown): value is GalleryBlockImage {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    hasOwnRecordProperty(value, 'imageUrl') &&
    typeof value.imageUrl === 'string' &&
    (!hasOwnRecordProperty(value, 'caption') ||
      value.caption === undefined ||
      typeof value.caption === 'string')
  )
}

function isSerializedTestimonial(value: unknown): value is SerializedTestimonial {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    hasOwnRecordProperty(value, 'authorName') &&
    typeof value.authorName === 'string' &&
    hasOwnRecordProperty(value, 'quote') &&
    typeof value.quote === 'string' &&
    (!hasOwnRecordProperty(value, 'roleOrSource') ||
      value.roleOrSource === undefined ||
      typeof value.roleOrSource === 'string')
  )
}

function getInspectorSubListItemKey(item: object): string {
  const existing = inspectorSubListItemKeys.get(item)
  if (existing) {
    return existing
  }
  const created = crypto.randomUUID()
  inspectorSubListItemKeys.set(item, created)
  return created
}

function transferInspectorSubListItemKey(prevItem: object, nextItem: object): string {
  const key = getInspectorSubListItemKey(prevItem)
  inspectorSubListItemKeys.set(nextItem, key)
  return key
}

function normalizeGalleryImages(raw: unknown): GalleryBlockImage[] {
  if (!Array.isArray(raw)) return []
  const cached = galleryImageListCache.get(raw)
  if (cached) return cached

  const result: GalleryBlockImage[] = []
  let needsCache = false
  for (const item of raw) {
    if (isGalleryBlockImage(item)) {
      result.push(item)
    } else if (typeof item === 'string') {
      needsCache = true
      result.push({ caption: '', imageUrl: item })
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      needsCache = true
      const record = readBlockRecord(item)
      result.push({
        caption: readString(record, 'caption'),
        imageUrl: readString(record, 'imageUrl'),
      })
    }
  }
  if (needsCache) {
    galleryImageListCache.set(raw, result)
  }
  return result
}

function normalizeNavLinks(raw: unknown): HeaderNavLink[] {
  if (!Array.isArray(raw)) return []
  return raw.map(item => {
    if (isHeaderNavLink(item)) {
      return item
    }
    const record = readBlockRecord(item)
    return {
      href: readString(record, 'href'),
      label: readString(record, 'label'),
    }
  })
}

function normalizeTestimonials(raw: unknown): SerializedTestimonial[] {
  if (!Array.isArray(raw)) return []
  return raw.map(item => {
    if (isSerializedTestimonial(item)) {
      return item
    }
    const record = readBlockRecord(item)
    return {
      authorName: readString(record, 'authorName'),
      quote: readString(record, 'quote'),
      roleOrSource: readString(record, 'roleOrSource'),
    }
  })
}

function normalizeSchedules(raw: unknown): CanonicalDailySchedule[] {
  if (!Array.isArray(raw)) return []
  return raw.map(item => {
    const record = readBlockRecord(item)
    const rawDay = readString(record, 'day')
    const normalizedDay = isWeekday(rawDay) ? rawDay : 'monday'
    const isClosed = Boolean(record.isClosed)
    const open = readString(record, 'open') || '08:00'
    const close = readString(record, 'close') || '21:00'
    return {
      close,
      day: normalizedDay,
      isClosed,
      open,
    }
  })
}

interface KeyedInspectorSubListProps<T> {
  addButtonLabel: string
  blockId: string
  fieldKey: string
  items: T[]
  listLabel: string
  onAnnounce: (message: string) => void
  onCreateItem: () => T
  onUpdateItems: (nextItems: T[], options?: { coalesceKey?: string }) => void
  renderItemFields: (options: {
    index: number
    item: T
    itemKey: string
    updateField: (nextItem: T, propName: string) => void
  }) => ReactNode
}

function KeyedInspectorSubList<T extends object>({
  addButtonLabel,
  blockId,
  fieldKey,
  items,
  listLabel,
  onAnnounce,
  onCreateItem,
  onUpdateItems,
  renderItemFields,
}: KeyedInspectorSubListProps<T>) {
  const t = useTranslations('editor')
  const moveButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const pendingFocusRef = useRef<{ key: string; direction: 'down' | 'up' } | null>(null)

  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null
    moveButtonRefs.current.get(`${pending.key}:${pending.direction}`)?.focus()
  }, [items])

  const handleAdd = () => {
    const nextItem = onCreateItem()
    getInspectorSubListItemKey(nextItem)
    onUpdateItems([...items, nextItem])
  }

  const handleRemove = (index: number) => {
    onUpdateItems(items.filter((_, idx) => idx !== index))
  }

  const handleMove = (index: number, direction: 'down' | 'up', itemKey: string) => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= items.length) {
      return
    }
    const nextItems = [...items]
    const [movedItem] = nextItems.splice(index, 1)
    if (!movedItem) {
      return
    }
    nextItems.splice(targetIndex, 0, movedItem)

    if (targetIndex === 0) {
      pendingFocusRef.current = { key: itemKey, direction: 'down' }
    } else if (targetIndex === nextItems.length - 1) {
      pendingFocusRef.current = { key: itemKey, direction: 'up' }
    }

    onUpdateItems(nextItems)
    onAnnounce(
      t('inspector.moveItemStatus', {
        from: String(index + 1),
        list: listLabel,
        to: String(targetIndex + 1),
        total: String(nextItems.length),
      }),
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-primary text-xs font-medium">{listLabel}</span>
        <Button
          className="h-7 gap-1 px-2 text-xs"
          size="sm"
          type="button"
          variant="outline"
          onClick={handleAdd}
        >
          <Plus aria-hidden="true" className="size-3" />
          <span>{addButtonLabel}</span>
        </Button>
      </div>
      {items.map((item, index) => {
        const itemKey = getInspectorSubListItemKey(item)
        const isFirst = index === 0
        const isLast = index === items.length - 1
        return (
          <div
            key={itemKey}
            className="border-subtle bg-sunken flex flex-col gap-2 rounded-md border p-2"
          >
            <div className="flex items-center justify-end gap-3">
              <Button
                ref={el => {
                  const refKey = `${itemKey}:up`
                  if (el) {
                    moveButtonRefs.current.set(refKey, el)
                  } else {
                    moveButtonRefs.current.delete(refKey)
                  }
                }}
                aria-label={t('inspector.moveItemUp', { index: String(index + 1) })}
                className="text-secondary hover:text-primary"
                disabled={isFirst}
                size="icon-sm"
                type="button"
                variant="ghost"
                onClick={() => handleMove(index, 'up', itemKey)}
              >
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button
                ref={el => {
                  const refKey = `${itemKey}:down`
                  if (el) {
                    moveButtonRefs.current.set(refKey, el)
                  } else {
                    moveButtonRefs.current.delete(refKey)
                  }
                }}
                aria-label={t('inspector.moveItemDown', { index: String(index + 1) })}
                className="text-secondary hover:text-primary"
                disabled={isLast}
                size="icon-sm"
                type="button"
                variant="ghost"
                onClick={() => handleMove(index, 'down', itemKey)}
              >
                <ArrowDown aria-hidden="true" />
              </Button>
              <Button
                aria-label={`${t('inspector.removeItem')} ${index + 1}`}
                className="text-secondary hover:text-primary"
                size="icon-sm"
                type="button"
                variant="ghost"
                onClick={() => handleRemove(index)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
            {renderItemFields({
              index,
              item,
              itemKey,
              updateField: (nextItem, propName) => {
                const stableKey = transferInspectorSubListItemKey(item, nextItem)
                const next = [...items]
                next[index] = nextItem
                onUpdateItems(next, {
                  coalesceKey: `block:${blockId}:${fieldKey}:${stableKey}:${propName}`,
                })
              },
            })}
          </div>
        )
      })}
    </div>
  )
}

export interface StorefrontEditorInspectorProps {
  className?: string
}

export function StorefrontEditorInspector({ className }: StorefrontEditorInspectorProps) {
  const selectedBlock = useSelectedBlock()
  const { categories, tenant, theme } = useEditorStore(
    useShallow(state => ({
      categories: state.categories,
      tenant: state.tenant,
      theme: state.theme,
    })),
  )
  const { updateBlockContent, updateTheme } = useEditorActions()

  const t = useTranslations('editor')
  const [statusMessage, setStatusMessage] = useState('')
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const canCustomizeCtaLabels = entitlements.capabilities.customCtaLabels
  const manifest = getThemeManifest(theme.layoutId)
  const defaultAccent = manifest.defaultTokens.accent || ROAST_CRAFT_MANIFEST.defaultTokens.accent
  const currentAccent = theme.themeColor ?? defaultAccent
  const colorPickerValue = normalizeHexForColorInput(currentAccent, defaultAccent)

  const renderCtaUpgradeHint = (hintId: string) =>
    !canCustomizeCtaLabels ? (
      <p className="text-secondary text-xs" id={hintId}>
        {t('inspector.customCtaLabelPrefix')}{' '}
        <Link
          className="text-accent-text font-medium underline underline-offset-2"
          href={buildDashboardSettingsHref('billing')}
        >
          {t('inspector.customCtaUpgradeHint')}
        </Link>
      </p>
    ) : null

  const renderThemeAccentPanel = () => (
    <div className="border-separator border-b px-4 py-3" data-slot="inspector-theme-accent">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-primary text-xs font-semibold tracking-wide uppercase">
          {t('theme.label')}
        </span>
        <Button
          aria-label={t('theme.resetAccentAria')}
          className="h-7 gap-1 px-2 text-xs"
          data-testid="reset-accent-button"
          size="sm"
          type="button"
          variant="outline"
          onClick={() => updateTheme({ themeColor: defaultAccent })}
        >
          <RotateCcw aria-hidden="true" className="size-3" />
          <span>{t('theme.resetAccent')}</span>
        </Button>
      </div>
      <Field>
        <FieldLabel htmlFor="theme-accent-hex">{t('theme.accentColor')}</FieldLabel>
        <div className="flex items-center gap-2">
          <input
            aria-label={t('theme.accentPickerLabel')}
            className="border-control bg-card h-9 w-11 shrink-0 cursor-pointer rounded-md border p-1"
            data-testid="theme-accent-picker"
            type="color"
            value={colorPickerValue}
            onChange={e =>
              updateTheme(
                { themeColor: e.target.value.toUpperCase() },
                { coalesceKey: 'theme:themeColor' },
              )
            }
          />
          <Input
            aria-label={t('theme.accentHexLabel')}
            className="font-mono"
            data-testid="theme-accent-hex"
            id="theme-accent-hex"
            value={currentAccent}
            onChange={e =>
              updateTheme({ themeColor: e.target.value }, { coalesceKey: 'theme:themeColor' })
            }
          />
        </div>
      </Field>
    </div>
  )

  if (!selectedBlock) {
    return (
      <aside
        aria-label={t('inspector.title')}
        className={cn('border-separator bg-card flex w-80 shrink-0 flex-col border-l', className)}
        data-slot="storefront-editor-inspector"
      >
        {renderThemeAccentPanel()}
        <div className="p-4">
          <p className="text-secondary text-center text-sm">{t('inspector.empty')}</p>
        </div>
      </aside>
    )
  }

  const blockTitle = SECTION_TITLE_KEYS[selectedBlock.type]
    ? t(SECTION_TITLE_KEYS[selectedBlock.type])
    : t('inspector.title')

  const renderNavLinkListEditor = (
    blockId: string,
    links: HeaderNavLink[],
    fieldKey: 'navigation',
    idPrefix: string,
  ) => (
    <KeyedInspectorSubList<HeaderNavLink>
      key={`${blockId}:${idPrefix}:${fieldKey}`}
      addButtonLabel={t('inspector.addNavLink')}
      blockId={blockId}
      fieldKey={fieldKey}
      items={links}
      listLabel={t('inspector.navigationLinksLabel')}
      onAnnounce={setStatusMessage}
      onCreateItem={() => ({ href: '#catalog', label: '' })}
      onUpdateItems={(nextLinks, options) =>
        updateBlockContent<Record<string, unknown>>(blockId, { [fieldKey]: nextLinks }, options)
      }
      renderItemFields={({ index, item, updateField }) => (
        <>
          <Input
            aria-label={`${t('inspector.linkLabel')} ${index + 1}`}
            placeholder={t('inspector.linkLabel')}
            value={item.label}
            onChange={e => updateField({ ...item, label: e.target.value }, 'label')}
          />
          <Input
            aria-label={`${t('inspector.linkHref')} ${index + 1}`}
            placeholder={t('inspector.linkHref')}
            value={item.href}
            onChange={e => updateField({ ...item, href: e.target.value }, 'href')}
          />
        </>
      )}
    />
  )

  const renderBlockFields = () => {
    switch (selectedBlock.type) {
      case 'announcement_bar': {
        const content = readBlockRecord(selectedBlock.content)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="announcement-text">{t('inspector.announcementText')}</FieldLabel>
              <Input
                id="announcement-text"
                value={readString(content, 'text')}
                onChange={e =>
                  updateBlockContent<AnnouncementBarContent>(
                    selectedBlock.id,
                    { text: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:text` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="announcement-link-label">
                {t('inspector.announcementLinkLabel')}
              </FieldLabel>
              <Input
                disabled={!canCustomizeCtaLabels}
                id="announcement-link-label"
                value={readString(content, 'linkLabel')}
                onChange={e =>
                  updateBlockContent<AnnouncementBarContent>(
                    selectedBlock.id,
                    { linkLabel: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:linkLabel` },
                  )
                }
                aria-describedby={
                  !canCustomizeCtaLabels ? 'announcement-cta-upgrade-hint' : undefined
                }
              />
              {renderCtaUpgradeHint('announcement-cta-upgrade-hint')}
            </Field>
            <Field>
              <FieldLabel htmlFor="announcement-link-href">
                {t('inspector.announcementLinkHref')}
              </FieldLabel>
              <Input
                id="announcement-link-href"
                value={readString(content, 'linkHref')}
                onChange={e =>
                  updateBlockContent<AnnouncementBarContent>(
                    selectedBlock.id,
                    { linkHref: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:linkHref` },
                  )
                }
              />
            </Field>
          </>
        )
      }

      case 'header_nav': {
        const content = readBlockRecord(selectedBlock.content)
        const navLinks = normalizeNavLinks(content.navigation)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="header-logo-url">{t('inspector.logoUrl')}</FieldLabel>
              <Input
                id="header-logo-url"
                value={readString(content, 'logoUrl')}
                onChange={e =>
                  updateBlockContent<HeaderNavContent>(
                    selectedBlock.id,
                    { logoUrl: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:logoUrl` },
                  )
                }
              />
            </Field>
            <Field className="flex items-center justify-between" orientation="horizontal">
              <FieldLabel htmlFor="header-show-search">{t('inspector.showSearch')}</FieldLabel>
              <Switch
                checked={readOptionalBoolean(content, 'showSearch') !== false}
                id="header-show-search"
                size="sm"
                onCheckedChange={checked =>
                  updateBlockContent<HeaderNavContent>(selectedBlock.id, {
                    showSearch: checked,
                  })
                }
              />
            </Field>
            <Field className="flex items-center justify-between" orientation="horizontal">
              <FieldLabel htmlFor="header-show-tray">{t('inspector.showTray')}</FieldLabel>
              <Switch
                checked={readOptionalBoolean(content, 'showTray') !== false}
                id="header-show-tray"
                size="sm"
                onCheckedChange={checked =>
                  updateBlockContent<HeaderNavContent>(selectedBlock.id, {
                    showTray: checked,
                  })
                }
              />
            </Field>
            {renderNavLinkListEditor(selectedBlock.id, navLinks, 'navigation', 'header-nav')}
          </>
        )
      }

      case 'hero': {
        const content = readBlockRecord(selectedBlock.content)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="hero-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="hero-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-subtitle">{t('inspector.subtitleLabel')}</FieldLabel>
              <Input
                id="hero-subtitle"
                value={readString(content, 'subtitle')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { subtitle: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:subtitle` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-description">{t('inspector.descriptionLabel')}</FieldLabel>
              <Textarea
                id="hero-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-image-url">{t('inspector.heroImageUrl')}</FieldLabel>
              <Input
                id="hero-image-url"
                value={readString(content, 'heroImageUrl')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { heroImageUrl: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:heroImageUrl` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-primary-button">
                {t('inspector.primaryButtonLabel')}
              </FieldLabel>
              <Input
                aria-describedby={!canCustomizeCtaLabels ? 'hero-cta-upgrade-hint' : undefined}
                disabled={!canCustomizeCtaLabels}
                id="hero-primary-button"
                value={readString(content, 'primaryButtonText')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { primaryButtonText: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:primaryButtonText` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-secondary-button">
                {t('inspector.secondaryButtonLabel')}
              </FieldLabel>
              <Input
                aria-describedby={!canCustomizeCtaLabels ? 'hero-cta-upgrade-hint' : undefined}
                disabled={!canCustomizeCtaLabels}
                id="hero-secondary-button"
                value={readString(content, 'secondaryButtonText')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { secondaryButtonText: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:secondaryButtonText` },
                  )
                }
              />
              {renderCtaUpgradeHint('hero-cta-upgrade-hint')}
            </Field>
            <Field>
              <FieldLabel htmlFor="hero-catalog-anchor">
                {t('inspector.catalogAnchorId')}
              </FieldLabel>
              <Input
                id="hero-catalog-anchor"
                value={readString(content, 'catalogAnchorId')}
                onChange={e =>
                  updateBlockContent<HeroBlockContent>(
                    selectedBlock.id,
                    { catalogAnchorId: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:catalogAnchorId` },
                  )
                }
              />
            </Field>
            <Field className="flex items-center justify-between" orientation="horizontal">
              <FieldLabel htmlFor="hero-badge">{t('inspector.showOperationalBadge')}</FieldLabel>
              <Switch
                checked={readOptionalBoolean(content, 'showOperationalBadge') ?? true}
                id="hero-badge"
                size="sm"
                onCheckedChange={checked =>
                  updateBlockContent<HeroBlockContent>(selectedBlock.id, {
                    showOperationalBadge: checked,
                  })
                }
              />
            </Field>
          </>
        )
      }

      case 'featured_categories': {
        const content = readBlockRecord(selectedBlock.content)
        const selectedCategoryIds = readStringArray(content, 'categoryIds')

        return (
          <>
            <Field>
              <FieldLabel htmlFor="featured-cat-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="featured-cat-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<FeaturedCategoriesContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="featured-cat-description">
                {t('inspector.descriptionLabel')}
              </FieldLabel>
              <Textarea
                id="featured-cat-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<FeaturedCategoriesContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="featured-cat-max-items">
                {t('inspector.maxItemsLabel')}
              </FieldLabel>
              <Input
                id="featured-cat-max-items"
                min={1}
                type="number"
                value={readOptionalNumber(content, 'maxItems') ?? ''}
                onChange={e => {
                  const parsed = Number.parseInt(e.target.value, 10)
                  updateBlockContent<FeaturedCategoriesContent>(
                    selectedBlock.id,
                    { maxItems: Number.isFinite(parsed) && parsed > 0 ? parsed : undefined },
                    { coalesceKey: `block:${selectedBlock.id}:maxItems` },
                  )
                }}
              />
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-primary block text-xs font-medium">
                {t('inspector.categoryIdsLabel')}
              </span>
              {categories.length === 0 ? (
                <p className="text-secondary text-xs">{t('inspector.noCategoriesHint')}</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {categories.map(category => {
                    const isChecked = selectedCategoryIds.includes(category.id)
                    const checkboxId = `featured-cat-item-${category.id}`
                    return (
                      <label
                        key={category.id}
                        className="flex cursor-pointer items-center gap-2 text-xs"
                        htmlFor={checkboxId}
                      >
                        <Checkbox
                          checked={isChecked}
                          id={checkboxId}
                          onCheckedChange={checked => {
                            const nextIds = checked
                              ? [...selectedCategoryIds, category.id]
                              : selectedCategoryIds.filter(id => id !== category.id)
                            updateBlockContent<FeaturedCategoriesContent>(selectedBlock.id, {
                              categoryIds: nextIds,
                            })
                          }}
                        />
                        <span className="text-primary">{category.name}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )
      }

      case 'catalog_grid': {
        const content = readBlockRecord(selectedBlock.content)
        const categoryItems: Record<string, string> = {
          [ALL_CATEGORIES_VALUE]: t('inspector.allCategories'),
        }
        for (const category of categories) {
          categoryItems[category.id] = category.name
        }
        const selectedCategoryValue =
          readString(content, 'categoryId').trim() || ALL_CATEGORIES_VALUE
        const colsValue = String(readOptionalNumber(content, 'cols') ?? 3)
        const colsItems: Record<string, string> = {
          '1': '1',
          '2': '2',
          '3': '3',
          '4': '4',
        }

        return (
          <>
            <Field>
              <FieldLabel htmlFor="catalog-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="catalog-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<CatalogGridContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-description">
                {t('inspector.descriptionLabel')}
              </FieldLabel>
              <Textarea
                id="catalog-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<CatalogGridContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-category-scope">
                {t('inspector.categoryScopeLabel')}
              </FieldLabel>
              <Select
                items={categoryItems}
                value={selectedCategoryValue}
                onValueChange={value => {
                  updateBlockContent<CatalogGridContent>(selectedBlock.id, {
                    categoryId: !value || value === ALL_CATEGORIES_VALUE ? null : value,
                  })
                }}
              >
                <SelectTrigger className="w-full" id="catalog-category-scope" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CATEGORIES_VALUE}>
                    {t('inspector.allCategories')}
                  </SelectItem>
                  {categories.map(category => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-search">
                {t('inspector.searchPlaceholderLabel')}
              </FieldLabel>
              <Input
                id="catalog-search"
                value={readString(content, 'searchPlaceholder')}
                onChange={e =>
                  updateBlockContent<CatalogGridContent>(
                    selectedBlock.id,
                    { searchPlaceholder: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:searchPlaceholder` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-cols">{t('inspector.colsLabel')}</FieldLabel>
              <Select
                items={colsItems}
                value={colsValue}
                onValueChange={value => {
                  const num = Number(value)
                  if (num === 1 || num === 2 || num === 3 || num === 4) {
                    updateBlockContent<CatalogGridContent>(selectedBlock.id, { cols: num })
                  }
                }}
              >
                <SelectTrigger className="w-full" id="catalog-cols" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1</SelectItem>
                  <SelectItem value="2">2</SelectItem>
                  <SelectItem value="3">3</SelectItem>
                  <SelectItem value="4">4</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field className="flex items-center justify-between" orientation="horizontal">
              <FieldLabel htmlFor="catalog-show-search">{t('inspector.showSearch')}</FieldLabel>
              <Switch
                checked={readOptionalBoolean(content, 'showSearch') !== false}
                id="catalog-show-search"
                size="sm"
                onCheckedChange={checked =>
                  updateBlockContent<CatalogGridContent>(selectedBlock.id, {
                    showSearch: checked,
                  })
                }
              />
            </Field>
            <Field className="flex items-center justify-between" orientation="horizontal">
              <FieldLabel htmlFor="catalog-show-category-bar">
                {t('inspector.showCategoryBar')}
              </FieldLabel>
              <Switch
                checked={readOptionalBoolean(content, 'showCategoryBar') !== false}
                id="catalog-show-category-bar"
                size="sm"
                onCheckedChange={checked =>
                  updateBlockContent<CatalogGridContent>(selectedBlock.id, {
                    showCategoryBar: checked,
                  })
                }
              />
            </Field>
          </>
        )
      }

      case 'story': {
        const content = readBlockRecord(selectedBlock.content)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="story-eyebrow">{t('inspector.eyebrowLabel')}</FieldLabel>
              <Input
                id="story-eyebrow"
                value={readString(content, 'eyebrow')}
                onChange={e =>
                  updateBlockContent<StoryContent>(
                    selectedBlock.id,
                    { eyebrow: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:eyebrow` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="story-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="story-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<StoryContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="story-body">{t('inspector.storyBodyLabel')}</FieldLabel>
              <Textarea
                id="story-body"
                value={readString(content, 'body')}
                onChange={e =>
                  updateBlockContent<StoryContent>(
                    selectedBlock.id,
                    { body: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:body` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="story-cta-label">{t('inspector.storyCtaLabel')}</FieldLabel>
              <Input
                id="story-cta-label"
                value={readString(content, 'ctaLabel')}
                onChange={e =>
                  updateBlockContent<StoryContent>(
                    selectedBlock.id,
                    { ctaLabel: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:ctaLabel` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="story-cta-href">{t('inspector.storyCtaHrefLabel')}</FieldLabel>
              <Input
                id="story-cta-href"
                value={readString(content, 'ctaHref')}
                onChange={e =>
                  updateBlockContent<StoryContent>(
                    selectedBlock.id,
                    { ctaHref: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:ctaHref` },
                  )
                }
              />
            </Field>
          </>
        )
      }

      case 'gallery': {
        const content = readBlockRecord(selectedBlock.content)
        const images = normalizeGalleryImages(content.images)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="gallery-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="gallery-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<GalleryBlockContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="gallery-description">
                {t('inspector.descriptionLabel')}
              </FieldLabel>
              <Textarea
                id="gallery-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<GalleryBlockContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <KeyedInspectorSubList<GalleryBlockImage>
              key={`${selectedBlock.id}:gallery:images`}
              addButtonLabel={t('inspector.addGalleryImage')}
              blockId={selectedBlock.id}
              fieldKey="images"
              items={images}
              listLabel={t('inspector.galleryImagesLabel')}
              onAnnounce={setStatusMessage}
              onCreateItem={() => ({ caption: '', imageUrl: '' })}
              onUpdateItems={(nextImages, options) =>
                updateBlockContent<GalleryBlockContent>(
                  selectedBlock.id,
                  { images: nextImages },
                  options,
                )
              }
              renderItemFields={({ index, item, updateField }) => (
                <>
                  <Input
                    aria-label={`${t('inspector.imageUrl')} ${index + 1}`}
                    placeholder={t('inspector.imageUrl')}
                    value={item.imageUrl}
                    onChange={e => updateField({ ...item, imageUrl: e.target.value }, 'imageUrl')}
                  />
                  <Input
                    aria-label={`${t('inspector.caption')} ${index + 1}`}
                    placeholder={t('inspector.caption')}
                    value={item.caption ?? ''}
                    onChange={e => updateField({ ...item, caption: e.target.value }, 'caption')}
                  />
                </>
              )}
            />
          </>
        )
      }

      case 'operating_hours': {
        const content = readBlockRecord(selectedBlock.content)
        const schedules = normalizeSchedules(content.schedules)
        const weekdayItems: Record<Weekday, string> = {
          friday: t('inspector.weekdays.friday'),
          monday: t('inspector.weekdays.monday'),
          saturday: t('inspector.weekdays.saturday'),
          sunday: t('inspector.weekdays.sunday'),
          thursday: t('inspector.weekdays.thursday'),
          tuesday: t('inspector.weekdays.tuesday'),
          wednesday: t('inspector.weekdays.wednesday'),
        }
        return (
          <>
            <Field>
              <FieldLabel htmlFor="hours-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="hours-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<OperatingHoursBlockContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="hours-description">{t('inspector.descriptionLabel')}</FieldLabel>
              <Textarea
                id="hours-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<OperatingHoursBlockContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-primary text-xs font-medium">
                  {t('inspector.schedulesLabel')}
                </span>
                <Button
                  className="h-7 gap-1 px-2 text-xs"
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() =>
                    updateBlockContent<OperatingHoursBlockContent>(selectedBlock.id, {
                      schedules: [
                        ...schedules,
                        { close: '21:00', day: 'monday', isClosed: false, open: '08:00' },
                      ],
                    })
                  }
                >
                  <Plus aria-hidden="true" className="size-3" />
                  <span>{t('inspector.addSchedule')}</span>
                </Button>
              </div>
              {schedules.map((schedule, index) => (
                <div
                  // oxlint-disable-next-line react/no-array-index-key -- editable schedule rows lack stable IDs and must preserve input focus
                  key={`schedule-${index}`}
                  className="border-subtle bg-sunken flex flex-col gap-2 rounded-md border p-2"
                >
                  <div className="flex items-center gap-2">
                    <Select
                      items={weekdayItems}
                      value={schedule.day}
                      onValueChange={value => {
                        if (!isWeekday(value)) return
                        const next = [...schedules]
                        next[index] = { ...schedule, day: value }
                        updateBlockContent<OperatingHoursBlockContent>(selectedBlock.id, {
                          schedules: next,
                        })
                      }}
                    >
                      <SelectTrigger
                        aria-label={`${t('inspector.dayLabel')} ${index + 1}`}
                        className="w-full"
                        size="sm"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WEEKDAY_KEYS.map(dayKey => (
                          <SelectItem key={dayKey} value={dayKey}>
                            {weekdayItems[dayKey]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      aria-label={`${t('inspector.removeItem')} ${index + 1}`}
                      className="text-secondary hover:text-primary"
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        const next = schedules.filter((_, idx) => idx !== index)
                        updateBlockContent<OperatingHoursBlockContent>(selectedBlock.id, {
                          schedules: next,
                        })
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      aria-label={`${t('inspector.openTime')} ${index + 1}`}
                      disabled={schedule.isClosed}
                      placeholder="08:00"
                      value={schedule.open}
                      onChange={e => {
                        const next = [...schedules]
                        next[index] = { ...schedule, open: e.target.value }
                        updateBlockContent<OperatingHoursBlockContent>(
                          selectedBlock.id,
                          { schedules: next },
                          { coalesceKey: `block:${selectedBlock.id}:schedules:${index}:open` },
                        )
                      }}
                    />
                    <Input
                      aria-label={`${t('inspector.closeTime')} ${index + 1}`}
                      disabled={schedule.isClosed}
                      placeholder="21:00"
                      value={schedule.close}
                      onChange={e => {
                        const next = [...schedules]
                        next[index] = { ...schedule, close: e.target.value }
                        updateBlockContent<OperatingHoursBlockContent>(
                          selectedBlock.id,
                          { schedules: next },
                          { coalesceKey: `block:${selectedBlock.id}:schedules:${index}:close` },
                        )
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-secondary text-xs">{t('inspector.closedLabel')}</span>
                    <Switch
                      aria-label={`${t('inspector.closedLabel')} ${index + 1}`}
                      checked={schedule.isClosed}
                      size="sm"
                      onCheckedChange={checked => {
                        const next = [...schedules]
                        next[index] = { ...schedule, isClosed: checked }
                        updateBlockContent<OperatingHoursBlockContent>(selectedBlock.id, {
                          schedules: next,
                        })
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-secondary text-xs">
                {t('inspector.operatingHoursSettingsHint')}{' '}
                <Link
                  className="text-accent-text font-medium underline underline-offset-2"
                  href="/dashboard/settings"
                >
                  {t('inspector.operatingHoursSettingsLink')}
                </Link>
              </p>
            </div>
          </>
        )
      }

      case 'reviews': {
        const content = readBlockRecord(selectedBlock.content)
        const testimonials = normalizeTestimonials(content.testimonials)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="reviews-title">{t('inspector.titleLabel')}</FieldLabel>
              <Input
                id="reviews-title"
                value={readString(content, 'title')}
                onChange={e =>
                  updateBlockContent<ReviewsBlockContent>(
                    selectedBlock.id,
                    { title: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:title` },
                  )
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="reviews-description">
                {t('inspector.descriptionLabel')}
              </FieldLabel>
              <Textarea
                id="reviews-description"
                value={readString(content, 'description')}
                onChange={e =>
                  updateBlockContent<ReviewsBlockContent>(
                    selectedBlock.id,
                    { description: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:description` },
                  )
                }
              />
            </Field>
            <KeyedInspectorSubList<SerializedTestimonial>
              key={`${selectedBlock.id}:reviews:testimonials`}
              addButtonLabel={t('inspector.addTestimonial')}
              blockId={selectedBlock.id}
              fieldKey="testimonials"
              items={testimonials}
              listLabel={t('inspector.testimonialsLabel')}
              onAnnounce={setStatusMessage}
              onCreateItem={() => ({ authorName: '', quote: '', roleOrSource: '' })}
              onUpdateItems={(nextTestimonials, options) =>
                updateBlockContent<ReviewsBlockContent>(
                  selectedBlock.id,
                  { testimonials: nextTestimonials },
                  options,
                )
              }
              renderItemFields={({ index, item, updateField }) => (
                <>
                  <Input
                    aria-label={`${t('inspector.authorName')} ${index + 1}`}
                    placeholder={t('inspector.authorName')}
                    value={item.authorName}
                    onChange={e =>
                      updateField({ ...item, authorName: e.target.value }, 'authorName')
                    }
                  />
                  <Input
                    aria-label={`${t('inspector.roleOrSource')} ${index + 1}`}
                    placeholder={t('inspector.roleOrSource')}
                    value={item.roleOrSource ?? ''}
                    onChange={e =>
                      updateField({ ...item, roleOrSource: e.target.value }, 'roleOrSource')
                    }
                  />
                  <Textarea
                    aria-label={`${t('inspector.quote')} ${index + 1}`}
                    placeholder={t('inspector.quote')}
                    value={item.quote}
                    onChange={e => updateField({ ...item, quote: e.target.value }, 'quote')}
                  />
                </>
              )}
            />
            <Field>
              <FieldLabel htmlFor="reviews-gmaps">{t('inspector.googleMapsUrl')}</FieldLabel>
              <Input
                id="reviews-gmaps"
                value={readString(content, 'googleMapsUrl')}
                onChange={e =>
                  updateBlockContent<ReviewsBlockContent>(
                    selectedBlock.id,
                    { googleMapsUrl: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:googleMapsUrl` },
                  )
                }
              />
            </Field>
          </>
        )
      }

      case 'storefront_footer': {
        const content = readBlockRecord(selectedBlock.content)
        const socialLinks = readSocialLinks(content.socialLinks)
        const navLinks = normalizeNavLinks(content.navigation)

        const updateSocialLink = (
          key: 'facebook' | 'instagram' | 'tiktok' | 'whatsapp',
          value: string,
        ) => {
          updateBlockContent<StorefrontFooterContent>(
            selectedBlock.id,
            prev => ({
              ...prev,
              socialLinks: {
                ...(prev.socialLinks ?? {}),
                [key]: value,
              },
            }),
            { coalesceKey: `block:${selectedBlock.id}:socialLinks:${key}` },
          )
        }

        return (
          <>
            <Field>
              <FieldLabel htmlFor="footer-tagline">{t('inspector.taglineLabel')}</FieldLabel>
              <Input
                id="footer-tagline"
                value={readString(content, 'tagline')}
                onChange={e =>
                  updateBlockContent<StorefrontFooterContent>(
                    selectedBlock.id,
                    { tagline: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:tagline` },
                  )
                }
              />
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-primary block text-xs font-medium">
                {t('inspector.socialLinksLabel')}
              </span>
              <Field>
                <FieldLabel htmlFor="footer-social-instagram">
                  {t('inspector.instagramUrl')}
                </FieldLabel>
                <Input
                  id="footer-social-instagram"
                  value={socialLinks.instagram}
                  onChange={e => updateSocialLink('instagram', e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="footer-social-facebook">
                  {t('inspector.facebookUrl')}
                </FieldLabel>
                <Input
                  id="footer-social-facebook"
                  value={socialLinks.facebook}
                  onChange={e => updateSocialLink('facebook', e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="footer-social-tiktok">{t('inspector.tiktokUrl')}</FieldLabel>
                <Input
                  id="footer-social-tiktok"
                  value={socialLinks.tiktok}
                  onChange={e => updateSocialLink('tiktok', e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="footer-social-whatsapp">
                  {t('inspector.whatsappUrl')}
                </FieldLabel>
                <Input
                  id="footer-social-whatsapp"
                  value={socialLinks.whatsapp}
                  onChange={e => updateSocialLink('whatsapp', e.target.value)}
                />
              </Field>
            </div>
            {renderNavLinkListEditor(selectedBlock.id, navLinks, 'navigation', 'footer-nav')}
          </>
        )
      }

      case 'whatsapp_button': {
        const content = readBlockRecord(selectedBlock.content)
        return (
          <>
            <Field>
              <FieldLabel htmlFor="wa-button-label">
                {t('inspector.whatsappButtonLabel')}
              </FieldLabel>
              <Input
                aria-describedby={!canCustomizeCtaLabels ? 'wa-cta-upgrade-hint' : undefined}
                disabled={!canCustomizeCtaLabels}
                id="wa-button-label"
                value={readString(content, 'label')}
                onChange={e =>
                  updateBlockContent<WhatsAppButtonContent>(
                    selectedBlock.id,
                    { label: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:label` },
                  )
                }
              />
              {renderCtaUpgradeHint('wa-cta-upgrade-hint')}
            </Field>
            <Field>
              <FieldLabel htmlFor="wa-prefill-message">{t('inspector.prefillMessage')}</FieldLabel>
              <Textarea
                id="wa-prefill-message"
                value={readString(content, 'prefillMessage')}
                onChange={e =>
                  updateBlockContent<WhatsAppButtonContent>(
                    selectedBlock.id,
                    { prefillMessage: e.target.value },
                    { coalesceKey: `block:${selectedBlock.id}:prefillMessage` },
                  )
                }
              />
            </Field>
          </>
        )
      }
    }
  }

  return (
    <aside
      aria-label={t('inspector.title')}
      className={cn('border-separator bg-card flex w-80 shrink-0 flex-col border-l', className)}
      data-slot="storefront-editor-inspector"
    >
      {renderThemeAccentPanel()}

      <div className="border-separator border-b px-4 py-3">
        <h2 className="text-primary text-sm font-semibold">{blockTitle}</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <FieldGroup>{renderBlockFields()}</FieldGroup>
      </div>
      <p aria-live="polite" className="sr-only" role="status">
        {statusMessage}
      </p>
    </aside>
  )
}
