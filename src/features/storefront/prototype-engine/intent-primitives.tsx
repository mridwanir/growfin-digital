'use client'

// PROTOTYPE: Throwaway intent primitives for /prototype/storefront-engine

import type { ReactNode } from 'react'
import type { SelectionTrayItem, SerializedProduct, TransactionIntent } from './types'

import { Dialog } from '@base-ui/react/dialog'
import { cn } from 'cn'
import { MinusIcon, PlusIcon, ShoppingBag, XIcon } from 'lucide-react'
import Image from 'next/image'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { z } from 'zod'

import { formatIdr } from './mock-data'

// ---------------------------------------------------------------------------
// Transaction intent adapters
// ---------------------------------------------------------------------------

const WA_PHONE_REGEX = /^628\d{7,12}$/

export interface IntentAdapter {
  key: TransactionIntent
  label: string
  actionLabel: string
  trayNoun: string
  trayNounPlural: string
  checkoutLabel: string
  intakeSchema: z.ZodType
  formatWhatsAppSummary: (
    items: SelectionTrayItem[],
    total: number,
    intake: Record<string, unknown>,
  ) => string
}

const directOrderIntake = z.object({
  customerName: z.string().trim().min(1, 'Name is required'),
  fulfillmentMode: z.enum(['DELIVERY', 'PICKUP', 'DINE_IN']),
  address: z.string().trim().optional(),
  notes: z.string().trim().optional(),
})

const appointmentBookingIntake = z.object({
  customerName: z.string().trim().min(1, 'Name is required'),
  phone: z.string().trim().min(1, 'Phone number is required'),
  date: z.string().trim().min(1, 'Date is required'),
  time: z.string().trim().min(1, 'Preferred time is required'),
  notes: z.string().trim().optional(),
})

const inquiryQuoteIntake = z.object({
  customerName: z.string().trim().min(1, 'Name is required'),
  email: z.string().email().optional(),
  message: z.string().trim().min(1, 'Message is required'),
})

const reservationIntake = z.object({
  customerName: z.string().trim().min(1, 'Name is required'),
  partySize: z.coerce.number().int().min(1, 'At least 1 guest'),
  date: z.string().trim().min(1, 'Date is required'),
  time: z.string().trim().min(1, 'Time is required'),
  notes: z.string().trim().optional(),
})

function formatSummaryLines(
  items: SelectionTrayItem[],
  total: number,
): string {
  const lines: string[] = ['*Order Summary*', '']
  for (const item of items) {
    lines.push(`${item.quantity}x ${item.name} - ${formatIdr(item.subtotal)}`)
    if (item.selectedVariants) {
      const variantParts = Object.entries(item.selectedVariants)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ')
      if (variantParts) lines.push(`  _${variantParts}_`)
    }
    if (item.notes) lines.push(`  Note: ${item.notes}`)
  }
  lines.push('')
  lines.push(`*Total: ${formatIdr(total)}*`)
  return lines.join('\n')
}

export const TRANSACTION_INTENT_ADAPTERS: Record<TransactionIntent, IntentAdapter> = {
  direct_order: {
    key: 'direct_order',
    label: 'Direct Order',
    actionLabel: 'Add to order',
    trayNoun: 'item',
    trayNounPlural: 'items',
    checkoutLabel: 'Complete order via WhatsApp',
    intakeSchema: directOrderIntake,
    formatWhatsAppSummary: (items, total, intake) => {
      const lines = formatSummaryLines(items, total)
      const mode = (intake.fulfillmentMode as string) || 'PICKUP'
      const name = (intake.customerName as string) || ''
      const addr = (intake.address as string) || ''
      const notes = (intake.notes as string) || ''
      const parts = [lines, '', `Name: ${name}`, `Fulfillment: ${mode}`]
      if (addr) parts.push(`Address: ${addr}`)
      if (notes) parts.push(`Notes: ${notes}`)
      return parts.join('\n')
    },
  },
  appointment_booking: {
    key: 'appointment_booking',
    label: 'Appointment Booking',
    actionLabel: 'Book appointment',
    trayNoun: 'service',
    trayNounPlural: 'services',
    checkoutLabel: 'Book via WhatsApp',
    intakeSchema: appointmentBookingIntake,
    formatWhatsAppSummary: (items, total, intake) => {
      const lines = formatSummaryLines(items, total)
      const name = (intake.customerName as string) || ''
      const phone = (intake.phone as string) || ''
      const date = (intake.date as string) || ''
      const time = (intake.time as string) || ''
      return [lines, '', `Name: ${name}`, `Phone: ${phone}`, `Date: ${date}`, `Time: ${time}`].join('\n')
    },
  },
  inquiry_quote: {
    key: 'inquiry_quote',
    label: 'Quote & Inquiry',
    actionLabel: 'Request quote',
    trayNoun: 'item',
    trayNounPlural: 'items',
    checkoutLabel: 'Send inquiry via WhatsApp',
    intakeSchema: inquiryQuoteIntake,
    formatWhatsAppSummary: (items, total, intake) => {
      const lines = formatSummaryLines(items, total)
      const name = (intake.customerName as string) || ''
      const msg = (intake.message as string) || ''
      return [lines, '', `Name: ${name}`, `Message: ${msg}`].join('\n')
    },
  },
  reservation: {
    key: 'reservation',
    label: 'Reservation',
    actionLabel: 'Reserve',
    trayNoun: 'selection',
    trayNounPlural: 'selections',
    checkoutLabel: 'Reserve via WhatsApp',
    intakeSchema: reservationIntake,
    formatWhatsAppSummary: (items, total, intake) => {
      const lines = formatSummaryLines(items, total)
      const name = (intake.customerName as string) || ''
      const party = intake.partySize || ''
      const date = (intake.date as string) || ''
      const time = (intake.time as string) || ''
      return [lines, '', `Name: ${name}`, `Party: ${party}`, `Date: ${date}`, `Time: ${time}`].join('\n')
    },
  },
}

// ---------------------------------------------------------------------------
// Catalog filter primitives
// ---------------------------------------------------------------------------

interface CatalogFilterContextValue {
  activeCategoryId: string | null
  setActiveCategoryId: (id: string | null) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  filterProducts: (products: SerializedProduct[], scopeCategoryId?: string) => SerializedProduct[]
}

const CatalogFilterContext = createContext<CatalogFilterContextValue | null>(null)

export function CatalogFilterProvider({ children }: { children: ReactNode }) {
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const filterProducts = useCallback(
    (products: SerializedProduct[], scopeCategoryId?: string) => {
      let filtered = products

      const categoryFilter = scopeCategoryId ?? activeCategoryId
      if (categoryFilter) {
        filtered = filtered.filter(p => p.categoryId === categoryFilter)
      }

      const normalizedQuery = searchQuery.trim().toLowerCase()
      if (normalizedQuery) {
        filtered = filtered.filter(
          p =>
            p.name.toLowerCase().includes(normalizedQuery) ||
            p.description.toLowerCase().includes(normalizedQuery),
        )
      }

      return filtered
    },
    [activeCategoryId, searchQuery],
  )

  const value = useMemo<CatalogFilterContextValue>(
    () => ({
      activeCategoryId,
      setActiveCategoryId,
      searchQuery,
      setSearchQuery,
      filterProducts,
    }),
    [activeCategoryId, searchQuery, filterProducts],
  )

  return <CatalogFilterContext value={value}>{children}</CatalogFilterContext>
}

export function useCatalogFilter(): CatalogFilterContextValue {
  const ctx = useContext(CatalogFilterContext)
  if (!ctx) {
    throw new Error('useCatalogFilter must be used inside CatalogFilterProvider')
  }
  return ctx
}

// ---------------------------------------------------------------------------
// Intent state context
// ---------------------------------------------------------------------------

interface IntentContextValue {
  intent: TransactionIntent
  adapter: IntentAdapter
  items: SelectionTrayItem[]
  count: number
  total: number
  lastOrderSummary: string | null
  setLastOrderSummary: (summary: string | null) => void
  isSheetOpen: boolean
  openSheet: () => void
  closeSheet: () => void
  clearItems: () => void
  whatsappValid: boolean
  waNumber: string
  addItem: (item: SelectionTrayItem) => void
  removeItem: (itemId: string) => void
  updateItemQuantity: (itemId: string, quantity: number) => void
  setCustomizingProduct: (product: SerializedProduct | null) => void
  customizingProduct: SerializedProduct | null
}

const IntentContext = createContext<IntentContextValue | null>(null)

// ---------------------------------------------------------------------------
// StorefrontIntent compound component
// ---------------------------------------------------------------------------

function Root({
  tenant,
  intent,
  whatsappEnabled = true,
  children,
}: {
  tenant: { waNumber?: string | null; phone?: string | null; name: string }
  intent: TransactionIntent
  whatsappEnabled?: boolean
  children: ReactNode
}) {
  const [items, setItems] = useState<SelectionTrayItem[]>([])
  const [isSheetOpen, setSheetOpen] = useState(false)
  const [lastOrderSummary, setLastOrderSummary] = useState<string | null>(null)
  const [customizingProduct, setCustomizingProduct] = useState<SerializedProduct | null>(null)

  const prevIntentRef = useRef(intent)
  useEffect(() => {
    if (prevIntentRef.current !== intent) {
      prevIntentRef.current = intent
      setItems([])
      setLastOrderSummary(null)
    }
  }, [intent])

  const adapter = TRANSACTION_INTENT_ADAPTERS[intent]

  const rawWa = tenant.waNumber || tenant.phone || ''
  const waNumber = useMemo(() => {
    const digits = rawWa.replace(/\D/g, '')
    if (!digits) return ''
    if (digits.startsWith('620')) return `62${digits.slice(3)}`
    if (digits.startsWith('0')) return `62${digits.slice(1)}`
    if (digits.startsWith('8')) return `62${digits}`
    return digits
  }, [rawWa])

  const whatsappValid = whatsappEnabled && WA_PHONE_REGEX.test(waNumber)

  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  const total = items.reduce((sum, item) => sum + item.subtotal, 0)

  const addItem = useCallback((item: SelectionTrayItem) => {
    setItems(prev => {
      const existing = prev.find(i => i.id === item.id)
      if (existing) {
        return prev.map(i =>
          i.id === item.id
            ? {
              ...i,
              quantity: i.quantity + item.quantity,
              subtotal: (i.quantity + item.quantity) * i.unitPrice,
            }
            : i,
        )
      }
      return [...prev, item]
    })
  }, [])

  const removeItem = useCallback((itemId: string) => {
    setItems(prev => prev.filter(i => i.id !== itemId))
  }, [])

  const updateItemQuantity = useCallback((itemId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems(prev => prev.filter(i => i.id !== itemId))
      return
    }
    setItems(prev =>
      prev.map(i =>
        i.id === itemId
          ? { ...i, quantity, subtotal: quantity * i.unitPrice }
          : i,
      ),
    )
  }, [])

  const clearItems = useCallback(() => {
    setItems([])
    setLastOrderSummary(null)
  }, [])

  const openSheet = useCallback(() => setSheetOpen(true), [])
  const closeSheet = useCallback(() => {
    setSheetOpen(false)
    setCustomizingProduct(null)
  }, [])

  const value = useMemo<IntentContextValue>(
    () => ({
      intent,
      adapter,
      items,
      count,
      total,
      lastOrderSummary,
      setLastOrderSummary,
      isSheetOpen,
      openSheet,
      closeSheet,
      clearItems,
      whatsappValid,
      waNumber,
      addItem,
      removeItem,
      updateItemQuantity,
      customizingProduct,
      setCustomizingProduct,
    }),
    [
      intent,
      adapter,
      items,
      count,
      total,
      lastOrderSummary,
      isSheetOpen,
      openSheet,
      closeSheet,
      clearItems,
      whatsappValid,
      waNumber,
      addItem,
      removeItem,
      updateItemQuantity,
      customizingProduct,
    ],
  )

  return <IntentContext value={value}>{children}</IntentContext>
}

function useIntentState() {
  const ctx = useContext(IntentContext)
  if (!ctx) {
    throw new Error('StorefrontIntent.useIntentState must be used inside StorefrontIntent.Root')
  }
  return ctx
}

// ---------------------------------------------------------------------------
// ActionTrigger: add-to-tray / quick-action button for a product card
// ---------------------------------------------------------------------------

function ActionTrigger({
  product,
  className,
  customizeClassName,
}: {
  product: SerializedProduct
  className?: string
  customizeClassName?: string
}) {
  const { adapter, addItem, setCustomizingProduct } = useIntentState()

  const hasCustomization = (product.variants && product.variants.length > 0) || (product.addons && product.addons.length > 0)

  const handleQuickAdd = () => {
    const lineId = `line_${product.id}_default`
    addItem({
      id: lineId,
      productId: product.id,
      name: product.name,
      imageUrl: product.imageUrl,
      basePrice: product.basePrice,
      unitPrice: product.basePrice,
      quantity: 1,
      subtotal: product.basePrice,
    })
  }

  if (hasCustomization) {
    return (
      <div className="flex w-full items-center gap-2">
        <button
          type="button"
          onClick={handleQuickAdd}
          className={cn(
            'flex-1 rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-zinc-800',
            className,
            'w-auto',
          )}
        >
          {adapter.actionLabel}
        </button>
        <button
          type="button"
          onClick={() => setCustomizingProduct(product)}
          className={cn(
            'rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium transition hover:bg-zinc-50',
            customizeClassName,
          )}
        >
          Customize
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={handleQuickAdd}
      className={cn(
        'w-full rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-zinc-800',
        className,
      )}
    >
      {adapter.actionLabel}
    </button>
  )
}

// ---------------------------------------------------------------------------
// TrayTrigger: floating or inline tray count button
// ---------------------------------------------------------------------------

function TrayTrigger({
  className,
  badgeClassName,
  showTotal = false,
}: {
  className?: string
  badgeClassName?: string
  showTotal?: boolean
}) {
  const { count, total, adapter, openSheet } = useIntentState()
  return (
    <button
      type="button"
      data-slot="intent-tray-trigger"
      onClick={openSheet}
      className={cn(
        'relative inline-flex items-center gap-2 rounded-full bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:bg-zinc-800',
        className,
      )}
    >
      <ShoppingBag className="size-4" />
      <span>
        {count} {count === 1 ? adapter.trayNoun : adapter.trayNounPlural}
      </span>
      {showTotal && <span className="text-zinc-300">{formatIdr(total)}</span>}
      <span
        className={cn(
          'absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white',
          badgeClassName,
        )}
      >
        {count}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// FloatingSafetyTrigger: fixed bottom tray bar with safe space above nav
// ---------------------------------------------------------------------------

function FloatingSafetyTrigger({ hasHeaderNav }: { hasHeaderNav: boolean }) {
  const { count, total, adapter, openSheet } = useIntentState()

  if (hasHeaderNav || count === 0) return null

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur-sm',
        hasHeaderNav && 'bottom-0',
      )}
    >
      <button
        type="button"
        onClick={openSheet}
        className="flex w-full items-center justify-between rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white shadow transition active:scale-[0.98]"
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="size-4" />
          {count} {count === 1 ? adapter.trayNoun : adapter.trayNounPlural}
        </span>
        <span>{formatIdr(total)}</span>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sheet: customization dialog + checkout sheet
// ---------------------------------------------------------------------------

function IntentSheet() {
  const {
    items,
    count,
    total,
    adapter,
    isSheetOpen,
    closeSheet,
    whatsappValid,
    waNumber,
    lastOrderSummary,
    setLastOrderSummary,
    removeItem,
    updateItemQuantity,
    customizingProduct,
    setCustomizingProduct,
    addItem,
  } = useIntentState()

  const [customerName, setCustomerName] = useState('')
  const [fulfillmentMode, setFulfillmentMode] = useState<'PICKUP' | 'DELIVERY' | 'DINE_IN'>('PICKUP')
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [partySize, setPartySize] = useState('2')
  const [message, setMessage] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const buildCurrentIntake = (): Record<string, unknown> => {
    switch (adapter.key) {
      case 'direct_order':
        return { customerName, fulfillmentMode, address: fulfillmentMode === 'DELIVERY' ? address : undefined, notes }
      case 'appointment_booking':
        return { customerName, phone, date, time, notes }
      case 'inquiry_quote':
        return { customerName, email: email || undefined, message }
      case 'reservation':
        return { customerName, partySize: Number(partySize || 1), date, time, notes }
    }
  }

  const handleCheckoutWhatsApp = () => {
    const intake = buildCurrentIntake()
    const parsed = adapter.intakeSchema.safeParse(intake)
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please fill in the required fields')
      return
    }
    setFormError(null)
    const summary = adapter.formatWhatsAppSummary(items, total, parsed.data as Record<string, unknown>)
    setLastOrderSummary(summary)
    if (!whatsappValid) return
    const encoded = encodeURIComponent(summary)
    window.open(`https://wa.me/${waNumber}?text=${encoded}`, '_blank')
  }

  // Customization sub-dialog state
  const [custVariants, setCustVariants] = useState<Record<string, string>>({})
  const [custQuantity, setCustQuantity] = useState(1)
  const [custNotes, setCustNotes] = useState('')

  useEffect(() => {
    if (customizingProduct) {
      const defaults: Record<string, string> = {}
      for (const vg of customizingProduct.variants ?? []) {
        if (vg.options.length > 0) {
          defaults[vg.name] = vg.options[0].label
        }
      }
      setCustVariants(defaults)
      setCustQuantity(1)
      setCustNotes('')
    }
  }, [customizingProduct])

  const custUnitPrice = useMemo(() => {
    if (!customizingProduct) return 0
    let price = customizingProduct.basePrice
    for (const vg of customizingProduct.variants ?? []) {
      const selectedLabel = custVariants[vg.name]
      const opt = vg.options.find(o => o.label === selectedLabel)
      if (opt) price += opt.priceModifier
    }
    return price
  }, [customizingProduct, custVariants])

  const handleCustomizationSubmit = () => {
    if (!customizingProduct) return
    const lineId = `line_${customizingProduct.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
    addItem({
      id: lineId,
      productId: customizingProduct.id,
      name: customizingProduct.name,
      imageUrl: customizingProduct.imageUrl,
      basePrice: customizingProduct.basePrice,
      unitPrice: custUnitPrice,
      quantity: custQuantity,
      subtotal: custUnitPrice * custQuantity,
      selectedVariants: { ...custVariants },
      notes: custNotes || undefined,
    })
    setCustomizingProduct(null)
  }

  return (
    <>
      {/* Customization modal */}
      <Dialog.Root
        open={customizingProduct !== null}
        onOpenChange={(open) => {
          if (!open) setCustomizingProduct(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 rounded-xl bg-white p-5 shadow-2xl data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="flex items-start justify-between">
              <Dialog.Title className="text-base font-semibold text-zinc-900">
                {customizingProduct?.name}
              </Dialog.Title>
              <Dialog.Close className="rounded p-1 text-zinc-400 hover:text-zinc-600">
                <XIcon className="size-4" />
              </Dialog.Close>
            </div>

            {customizingProduct?.imageUrl && (
              <div className="relative mt-3 h-40 w-full overflow-hidden rounded-lg bg-zinc-100">
                <Image
                  src={customizingProduct.imageUrl}
                  alt={customizingProduct.name}
                  fill
                  className="object-cover"
                />
              </div>
            )}

            <div className="mt-4 space-y-4">
              {(customizingProduct?.variants ?? []).map(vg => (
                <div key={vg.id}>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    {vg.name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {vg.options.map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setCustVariants(prev => ({ ...prev, [vg.name]: opt.label }))
                        }
                        className={cn(
                          'rounded-lg border px-3 py-1.5 text-sm transition',
                          custVariants[vg.name] === opt.label
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400',
                        )}
                      >
                        {opt.label}
                        {opt.priceModifier > 0 && (
                          <span className="ml-1 text-xs text-zinc-400">
                            +{formatIdr(opt.priceModifier)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Quantity
                </p>
                <div className="inline-flex items-center gap-3 rounded-lg border border-zinc-200 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setCustQuantity(q => Math.max(1, q - 1))}
                    className="rounded p-1 hover:bg-zinc-100"
                  >
                    <MinusIcon className="size-3.5" />
                  </button>
                  <span className="min-w-[1.25rem] text-center text-sm font-medium">
                    {custQuantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustQuantity(q => q + 1)}
                    className="rounded p-1 hover:bg-zinc-100"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Notes (optional)
                </p>
                <textarea
                  value={custNotes}
                  onChange={e => setCustNotes(e.target.value)}
                  placeholder="Roast preferences, gift message, etc."
                  rows={2}
                  className="w-full resize-none rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900">
                {formatIdr(custUnitPrice * custQuantity)}
              </span>
              <button
                type="button"
                onClick={handleCustomizationSubmit}
                className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
              >
                {adapter.actionLabel}
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Checkout sheet */}
      <Dialog.Root open={isSheetOpen} onOpenChange={(open) => { if (!open) closeSheet() }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl data-ending-style:translate-x-4 data-ending-style:opacity-0 data-starting-style:translate-x-4 data-starting-style:opacity-0">
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <Dialog.Title className="text-base font-semibold text-zinc-900">
                {adapter.label}
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600">
                <XIcon className="size-5" />
              </Dialog.Close>
            </div>

            <div className="flex-1 overflow-y-auto">
              {items.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center text-center text-sm text-zinc-400">
                  <ShoppingBag className="mb-2 size-8 text-zinc-300" />
                  <p>No {adapter.trayNounPlural} yet.</p>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-100 px-5">
                  {items.map(item => (
                    <li key={item.id} className="flex gap-3 py-3">
                      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                        <Image
                          src={item.imageUrl}
                          alt={item.name}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-900 truncate">{item.name}</p>
                        {item.selectedVariants && (
                          <p className="text-xs text-zinc-500 truncate">
                            {Object.entries(item.selectedVariants)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 text-sm font-medium text-zinc-700">
                          {formatIdr(item.subtotal)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="rounded p-0.5 text-zinc-300 hover:text-red-500"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-1 py-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.id, item.quantity - 1)
                            }
                            className="rounded p-0.5 hover:bg-zinc-100"
                          >
                            <MinusIcon className="size-3" />
                          </button>
                          <span className="min-w-[1rem] text-center text-xs font-medium">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.id, item.quantity + 1)
                            }
                            className="rounded p-0.5 hover:bg-zinc-100"
                          >
                            <PlusIcon className="size-3" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {count > 0 && (
              <div className="space-y-3 border-t border-zinc-100 px-5 py-4">
                <div>
                  <label htmlFor="checkout-name" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Your name
                  </label>
                  <input
                    id="checkout-name"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                  />
                </div>

                {adapter.key === 'direct_order' && (
                  <>
                    <div>
                      <label htmlFor="checkout-mode" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Fulfillment mode
                      </label>
                      <select
                        id="checkout-mode"
                        value={fulfillmentMode}
                        onChange={e => setFulfillmentMode(e.target.value as 'PICKUP' | 'DELIVERY' | 'DINE_IN')}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      >
                        <option value="PICKUP">Pickup</option>
                        <option value="DELIVERY">Delivery</option>
                        <option value="DINE_IN">Dine-in</option>
                      </select>
                    </div>
                    {fulfillmentMode === 'DELIVERY' && (
                      <div>
                        <label htmlFor="checkout-address" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                          Delivery address
                        </label>
                        <input
                          id="checkout-address"
                          value={address}
                          onChange={e => setAddress(e.target.value)}
                          placeholder="Street, number, and notes"
                          className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </>
                )}

                {adapter.key === 'appointment_booking' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <label htmlFor="checkout-phone" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Phone number
                      </label>
                      <input
                        id="checkout-phone"
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        placeholder="+62 812..."
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-date" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Date
                      </label>
                      <input
                        id="checkout-date"
                        type="date"
                        value={date}
                        onChange={e => setDate(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-time" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Preferred time
                      </label>
                      <input
                        id="checkout-time"
                        type="time"
                        value={time}
                        onChange={e => setTime(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {adapter.key === 'inquiry_quote' && (
                  <>
                    <div>
                      <label htmlFor="checkout-email" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Email (optional)
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-message" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Project or order notes
                      </label>
                      <textarea
                        id="checkout-message"
                        rows={2}
                        value={message}
                        onChange={e => setMessage(e.target.value)}
                        placeholder="Quantity, event date, or custom scope"
                        className="w-full resize-none rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {adapter.key === 'reservation' && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="checkout-party" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Guests
                      </label>
                      <input
                        id="checkout-party"
                        type="number"
                        min={1}
                        value={partySize}
                        onChange={e => setPartySize(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-res-date" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Date
                      </label>
                      <input
                        id="checkout-res-date"
                        type="date"
                        value={date}
                        onChange={e => setDate(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-res-time" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Time
                      </label>
                      <input
                        id="checkout-res-time"
                        type="time"
                        value={time}
                        onChange={e => setTime(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {formError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-zinc-600">Total</span>
                  <span className="text-base font-bold text-zinc-900">{formatIdr(total)}</span>
                </div>

                {whatsappValid ? (
                  <button
                    type="button"
                    onClick={handleCheckoutWhatsApp}
                    className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-green-700"
                  >
                    {adapter.checkoutLabel}
                  </button>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    WhatsApp ordering is disabled because this storefront has no valid Indonesian mobile number (for example a landline or missing number).
                  </div>
                )}

                {lastOrderSummary && (
                  <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-2.5 text-[11px] text-zinc-600">
                    {lastOrderSummary}
                  </pre>
                )}
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

export const StorefrontIntent = {
  Root,
  ActionTrigger,
  TrayTrigger,
  FloatingSafetyTrigger,
  Sheet: IntentSheet,
  useIntentState,
}
