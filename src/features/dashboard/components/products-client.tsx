'use client'

import type { ProductStatus } from '@/db/schema/catalog'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit2,
  Filter,
  Image as ImageIcon,
  Loader2,
  Package,
  Plus,
  PlusCircle,
  Save,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useState, useTransition } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/field'
import { Input, InputGroup, InputPrefix } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  createProductAction,
  createProductCategoryAction,
  deleteProductAction,
  deleteProductCategoryAction,
  updateProductAction,
  updateProductCategoryAction,
} from '@/features/catalog/actions'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { MediaUploader } from './media-uploader'

interface CategoryItem {
  id: string
  name: string
  slug: string
  sortOrder: number
}

interface VariantOptionItem {
  clientKey?: string
  id?: string
  label: string
  priceModifier: number
  sortOrder?: number
}

interface ProductVariantItem {
  clientKey?: string
  id?: string
  name: string
  options: VariantOptionItem[]
  required?: boolean
}

interface ProductItem {
  basePrice: number
  categoryId: string | null
  description: string | null
  duration?: number | null
  id: string
  imageGallery?: string[] | null
  imageStorageKey?: string | null
  imageUrl?: string | null
  status: ProductStatus
  name: string
  originalPrice?: number | null
  sortOrder: number
  stock: number | null
  variants: ProductVariantItem[]
}

export interface ProductsQuotaLabels {
  categoriesBadge: string
  categoryLimitReached: string
  productLimitReached: string
  productsBadge: string
  upgradeLink: string
}

export interface ProductsClientProps {
  initialCategories: CategoryItem[]
  initialProducts: ProductItem[]
  locale?: AppLocale
  maxCategories?: number
  maxProducts?: number
  quotaLabels?: ProductsQuotaLabels
  tenantId: string
  tenantSlug?: string
}

function getFieldErrorProps(errors: string[] | undefined, errorId: string) {
  const hasError = Boolean(errors?.length)
  return {
    'aria-describedby': hasError ? errorId : undefined,
    'aria-invalid': hasError,
  }
}

function resolveQuotaBadge(
  count: number,
  cap: number | undefined,
  template: string | undefined,
  fallbackTemplate: string,
): string | null {
  if (cap === undefined) return null
  const raw = template ?? fallbackTemplate
  return raw.replace('{count}', String(count)).replace('{cap}', String(cap))
}

function resolveCatalogQuota(
  categoryCount: number,
  productCount: number,
  maxCategories: number | undefined,
  maxProducts: number | undefined,
  quotaLabels: ProductsQuotaLabels | undefined,
  tDashboard: LocaleTranslator<'dashboard'>,
) {
  return {
    isAtCategoryCap: maxCategories !== undefined && categoryCount >= maxCategories,
    isAtProductCap: maxProducts !== undefined && productCount >= maxProducts,
    upgradeLinkText: quotaLabels?.upgradeLink ?? tDashboard('products.quota.upgradeLink'),
    categoriesBadgeText: resolveQuotaBadge(
      categoryCount,
      maxCategories,
      quotaLabels?.categoriesBadge,
      tDashboard('products.quota.categoriesBadge', {
        cap: String(maxCategories ?? 0),
        count: String(categoryCount),
      }),
    ),
    categoryLimitReachedText:
      quotaLabels?.categoryLimitReached ?? tDashboard('products.quota.categoryLimitReached'),
    productLimitReachedText:
      quotaLabels?.productLimitReached ?? tDashboard('products.quota.productLimitReached'),
    productsBadgeText: resolveQuotaBadge(
      productCount,
      maxProducts,
      quotaLabels?.productsBadge,
      tDashboard('products.quota.productsBadge', {
        cap: String(maxProducts ?? 0),
        count: String(productCount),
      }),
    ),
  }
}

function QuotaBadge({ atCap, text }: { atCap: boolean; text: string | null }) {
  if (!text) return null
  return (
    <Badge className="tabular-nums" tone={atCap ? 'warning' : 'neutral'}>
      {text}
    </Badge>
  )
}

function QuotaLimitNotice({
  atCap,
  message,
  upgradeLabel,
}: {
  atCap: boolean
  message: string
  upgradeLabel: string
}) {
  if (!atCap) return null
  return (
    <p className="text-warning-text flex flex-wrap items-center gap-1.5 text-xs font-medium">
      <span>{message}</span>
      <Link
        className="text-accent-text hover:text-accent-text-active underline"
        href="/dashboard/settings?tab=billing"
      >
        {upgradeLabel}
      </Link>
    </p>
  )
}

function FeedbackAlert({
  errorTitle,
  feedback,
  successTitle,
}: {
  errorTitle: string
  feedback: { type: 'error' | 'success'; message: string } | null
  successTitle: string
}) {
  if (!feedback) return null
  const isSuccess = feedback.type === 'success'
  return (
    <Alert
      variant={isSuccess ? 'default' : 'destructive'}
      className={
        isSuccess ? 'border-success-border bg-success-subtle text-success-text' : undefined
      }
    >
      {isSuccess ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
      <AlertTitle className="font-semibold">{isSuccess ? successTitle : errorTitle}</AlertTitle>
      <AlertDescription>{feedback.message}</AlertDescription>
    </Alert>
  )
}

export function ProductsClient({
  initialCategories,
  initialProducts,
  locale,
  maxCategories,
  maxProducts,
  quotaLabels,
  tenantId: _tenantId,
  tenantSlug: _tenantSlug,
}: ProductsClientProps) {
  const activeLocale = resolveSupportedLocale(locale)
  const tDashboard = createLocaleTranslator(activeLocale, 'dashboard')
  const tCatalog = createLocaleTranslator(activeLocale, 'catalog')
  const tCommon = createLocaleTranslator(activeLocale, 'common')

  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories)
  const [products, setProducts] = useState<ProductItem[]>(initialProducts)
  const {
    categoriesBadgeText,
    categoryLimitReachedText,
    isAtCategoryCap,
    isAtProductCap,
    productLimitReachedText,
    productsBadgeText,
    upgradeLinkText,
  } = resolveCatalogQuota(
    categories.length,
    products.length,
    maxCategories,
    maxProducts,
    quotaLabels,
    tDashboard,
  )
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )
  const [categoryFieldErrors, setCategoryFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({})
  const [productFieldErrors, setProductFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({})
  // Category inline state
  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)
  const [isCategoryPending, startCategoryTransition] = useTransition()

  const handleStartEditCategory = (cat: CategoryItem) => {
    setEditingCategoryId(cat.id)
    setEditingCategoryName(cat.name)
  }

  const handleSaveEditCategory = (catId: string) => {
    if (!editingCategoryName.trim()) return

    setFeedback(null)
    setCategoryFieldErrors({})
    setActiveCategoryId(catId)
    startCategoryTransition(async () => {
      try {
        const res = await updateProductCategoryAction(catId, {
          name: editingCategoryName.trim(),
        })
        if (!res.success) {
          if (res.fieldErrors) {
            setCategoryFieldErrors(res.fieldErrors)
          }
          setFeedback({
            type: 'error',
            message: res.error || tDashboard('errors.updateCategoryFailed'),
          })
          return
        }

        setCategoryFieldErrors({})
        setCategories(prev => prev.map(c => (c.id === catId ? res.data : c)))
        setEditingCategoryId(null)
        setEditingCategoryName('')
        setFeedback({
          type: 'success',
          message: tDashboard('products.feedback.categoryUpdated', { name: res.data.name }),
        })
      } catch (err: unknown) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : tDashboard('errors.updateCategoryFailed'),
        })
      } finally {
        setActiveCategoryId(null)
      }
    })
  }

  // Search and Filter
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all')

  // Product Form Modal state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingProductId, setEditingProductId] = useState<string | null>(null)

  // Form Fields
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState<string>('')
  const [basePrice, setBasePrice] = useState<string>('')
  const [originalPrice, setOriginalPrice] = useState<string>('')
  const [stock, setStock] = useState<string>('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<ProductStatus>('active')
  const [imageUrl, setImageUrl] = useState('')
  const [imageStorageKey, setImageStorageKey] = useState('')
  const [formVariants, setFormVariants] = useState<ProductVariantItem[]>([])

  const [isProductPending, startProductTransition] = useTransition()
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)

  // --- Category Actions ---
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCategoryName.trim()) return

    setFeedback(null)
    setCategoryFieldErrors({})
    setActiveCategoryId(null)
    startCategoryTransition(async () => {
      try {
        const res = await createProductCategoryAction({
          name: newCategoryName.trim(),
          sortOrder: categories.length,
        })

        if (!res.success) {
          if (res.fieldErrors) {
            setCategoryFieldErrors(res.fieldErrors)
          }
          setFeedback({
            type: 'error',
            message: res.error || tDashboard('errors.createCategoryFailed'),
          })
          return
        }

        setCategoryFieldErrors({})
        setCategories(prev => [...prev, res.data])
        setNewCategoryName('')
        setFeedback({
          type: 'success',
          message: tDashboard('products.feedback.categoryCreated', { name: res.data.name }),
        })
      } catch (err: unknown) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : tDashboard('errors.createCategoryFailed'),
        })
      }
    })
  }

  const handleDeleteCategory = (catId: string, catName: string) => {
    setFeedback(null)
    setActiveCategoryId(catId)
    startCategoryTransition(async () => {
      try {
        const res = await deleteProductCategoryAction(catId)

        if (!res.success) {
          setFeedback({
            type: 'error',
            message: res.error || tDashboard('errors.deleteCategoryFailed'),
          })
          return
        }

        setCategories(prev => prev.filter(c => c.id !== catId))
        setProducts(prev =>
          prev.map(p => (p.categoryId === catId ? { ...p, categoryId: null } : p)),
        )
        setFeedback({
          type: 'success',
          message: tDashboard('products.feedback.categoryDeleted', { name: catName }),
        })
      } catch (err: unknown) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : tDashboard('errors.deleteCategoryFailed'),
        })
      } finally {
        setActiveCategoryId(null)
      }
    })
  }

  // --- Product Form Handlers ---
  const openNewProductForm = () => {
    setEditingProductId(null)
    setName('')
    setCategoryId('')
    setBasePrice('')
    setOriginalPrice('')
    setStock('')
    setDescription('')
    setStatus('active')
    setImageUrl('')
    setImageStorageKey('')
    setFormVariants([])
    setProductFieldErrors({})
    setIsFormOpen(true)
  }

  const openEditProductForm = (prod: ProductItem) => {
    setEditingProductId(prod.id)
    setName(prod.name)
    setCategoryId(prod.categoryId || '')
    setBasePrice(String(prod.basePrice))
    setOriginalPrice(prod.originalPrice ? String(prod.originalPrice) : '')
    setStock(prod.stock !== null && prod.stock !== undefined ? String(prod.stock) : '')
    setDescription(prod.description || '')
    setStatus(prod.status)
    setImageUrl(prod.imageUrl || '')
    setImageStorageKey(prod.imageStorageKey || '')
    setFormVariants(
      prod.variants.map((v, vIdx) => ({
        name: v.name,
        clientKey: v.id || `v-${vIdx}-${Date.now()}`,
        required: v.required ?? false,
        options: v.options.map((o, oIdx) => ({
          clientKey: o.id || `o-${oIdx}-${Date.now()}`,
          label: o.label,
          priceModifier: o.priceModifier,
          sortOrder: o.sortOrder ?? 0,
        })),
      })),
    )
    setProductFieldErrors({})
    setIsFormOpen(true)
  }

  const handleAddVariantGroup = () => {
    setFormVariants([
      ...formVariants,
      {
        name: '',
        clientKey: `v-${Date.now()}-${Math.random()}`,
        required: false,
        options: [
          {
            clientKey: `o-${Date.now()}-${Math.random()}`,
            label: '',
            priceModifier: 0,
            sortOrder: 0,
          },
        ],
      },
    ])
  }

  const handleRemoveVariantGroup = (index: number) => {
    setFormVariants(formVariants.filter((_, idx) => idx !== index))
  }

  const handleUpdateVariantName = (index: number, val: string) => {
    const updated = [...formVariants]
    updated[index].name = val
    setFormVariants(updated)
  }

  const handleUpdateVariantRequired = (index: number, val: boolean) => {
    const updated = [...formVariants]
    updated[index].required = val
    setFormVariants(updated)
  }

  const handleAddVariantOption = (variantIndex: number) => {
    const updated = [...formVariants]
    updated[variantIndex].options.push({
      clientKey: `o-${Date.now()}-${Math.random()}`,
      label: '',
      priceModifier: 0,
      sortOrder: updated[variantIndex].options.length,
    })
    setFormVariants(updated)
  }

  const handleRemoveVariantOption = (variantIndex: number, optionIndex: number) => {
    const updated = [...formVariants]
    updated[variantIndex].options = updated[variantIndex].options.filter(
      (_, idx) => idx !== optionIndex,
    )
    setFormVariants(updated)
  }

  const handleUpdateOptionLabel = (variantIndex: number, optionIndex: number, val: string) => {
    const updated = [...formVariants]
    updated[variantIndex].options[optionIndex].label = val
    setFormVariants(updated)
  }

  const handleUpdateOptionModifier = (variantIndex: number, optionIndex: number, val: string) => {
    const num = Number.parseInt(val, 10)
    const updated = [...formVariants]
    updated[variantIndex].options[optionIndex].priceModifier = Number.isNaN(num) ? 0 : num
    setFormVariants(updated)
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setFeedback({ type: 'error', message: tCatalog('validation.productNameRequired') })
      return
    }

    const parsedBase = Number.parseInt(basePrice, 10)
    if (Number.isNaN(parsedBase) || parsedBase < 0) {
      setFeedback({ type: 'error', message: tCatalog('validation.basePriceNonNegative') })
      return
    }
    const parsedOrig = originalPrice ? Number.parseInt(originalPrice, 10) : null
    const parsedStock = stock ? Number.parseInt(stock, 10) : null

    // Clean valid variants
    const cleanedVariants = formVariants
      .filter(v => v.name.trim().length > 0)
      .map(v => ({
        name: v.name.trim(),
        required: Boolean(v.required),
        options: v.options
          .filter(o => o.label.trim().length > 0)
          .map((o, idx) => ({
            label: o.label.trim(),
            priceModifier: o.priceModifier ?? 0,
            sortOrder: idx,
          })),
      }))
      .filter(v => v.options.length > 0)

    const payload = {
      name: name.trim(),
      basePrice: parsedBase,
      categoryId: categoryId || null,
      description: description.trim() || null,
      imageStorageKey: imageStorageKey.trim() || null,
      imageUrl: imageUrl.trim() || null,
      originalPrice: parsedOrig,
      status,
      stock: parsedStock,
      variants: cleanedVariants,
    }

    if (editingProductId) {
      setFeedback(null)
      setProductFieldErrors({})
      startProductTransition(async () => {
        try {
          const res = await updateProductAction(editingProductId, payload)
          if (!res.success) {
            if (res.fieldErrors) {
              setProductFieldErrors(res.fieldErrors)
            }
            setFeedback({
              type: 'error',
              message: res.error || tDashboard('errors.updateProductFailed'),
            })
            return
          }

          setProductFieldErrors({})

          setProducts(prev => prev.map(p => (p.id === res.data.id ? res.data : p)))
          setFeedback({
            type: 'success',
            message: tDashboard('products.feedback.productUpdated', { name: res.data.name }),
          })
          setIsFormOpen(false)
        } catch (err: unknown) {
          setFeedback({
            type: 'error',
            message: err instanceof Error ? err.message : tDashboard('errors.updateProductFailed'),
          })
        }
      })
      return
    }

    setFeedback(null)
    setProductFieldErrors({})
    startProductTransition(async () => {
      try {
        const res = await createProductAction(payload)
        if (!res.success) {
          if (res.fieldErrors) {
            setProductFieldErrors(res.fieldErrors)
          }
          setFeedback({
            type: 'error',
            message: res.error || tDashboard('errors.createProductFailed'),
          })
          return
        }

        setProductFieldErrors({})

        setProducts(prev => [res.data, ...prev])
        setFeedback({
          type: 'success',
          message: tDashboard('products.feedback.productCreated', { name: res.data.name }),
        })
        setIsFormOpen(false)
      } catch (err: unknown) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : tDashboard('errors.createProductFailed'),
        })
      }
    })
  }

  const handleDeleteProduct = (prodId: string, prodName: string) => {
    setFeedback(null)
    setDeletingProductId(prodId)
    startProductTransition(async () => {
      try {
        const res = await deleteProductAction(prodId)
        if (!res.success) {
          setFeedback({
            type: 'error',
            message: res.error || tDashboard('errors.deleteProductFailed'),
          })
          return
        }

        setProducts(prev => prev.filter(p => p.id !== prodId))
        setFeedback({
          type: 'success',
          message: tDashboard('products.feedback.productDeleted', { name: prodName }),
        })
      } catch (err: unknown) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : tDashboard('errors.deleteProductFailed'),
        })
      } finally {
        setDeletingProductId(null)
      }
    })
  }

  // Filtered Products
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesCategory =
      selectedCategoryFilter === 'all' || p.categoryId === selectedCategoryFilter
    return matchesSearch && matchesCategory
  })

  return (
    <div className="flex flex-col gap-8">
      {/* Global Feedback Alert */}
      <FeedbackAlert
        errorTitle={tCommon('status.error')}
        feedback={feedback}
        successTitle={tCommon('status.success')}
      />

      {/* Section 1: Categories Management */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="text-accent-text size-5" />
              <CardTitle>Kategori Produk</CardTitle>
            </div>
            <QuotaBadge atCap={isAtCategoryCap} text={categoriesBadgeText} />
          </div>
          <CardDescription>
            Kelompokkan menu atau produk toko Anda ke dalam kategori (misal: Makanan, Minuman,
            Pakaian, Aksesoris).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap gap-2" onSubmit={handleAddCategory}>
            <Input
              className="max-w-md"
              disabled={isAtCategoryCap || (isCategoryPending && !activeCategoryId)}
              placeholder="Nama Kategori Baru..."
              value={newCategoryName}
              onChange={e => setNewCategoryName(e.target.value)}
              {...getFieldErrorProps(categoryFieldErrors.name, 'new-category-name-error')}
            />
            <Button
              disabled={isAtCategoryCap || isCategoryPending || !newCategoryName.trim()}
              type="submit"
            >
              {isCategoryPending && !activeCategoryId ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Plus className="mr-2 size-4" />
              )}
              Tambah Kategori
            </Button>
          </form>
          <QuotaLimitNotice
            atCap={isAtCategoryCap}
            message={categoryLimitReachedText}
            upgradeLabel={upgradeLinkText}
          />
          <FieldError id="new-category-name-error">
            {categoryFieldErrors.name?.join(', ')}
          </FieldError>

          <div className="flex flex-wrap gap-2 pt-2">
            {categories.length === 0 ? (
              <span className="text-secondary text-sm italic">
                Belum ada kategori. Buat kategori pertama toko Anda di atas.
              </span>
            ) : (
              categories.map(cat => {
                if (editingCategoryId === cat.id) {
                  return (
                    <div
                      key={cat.id}
                      className="bg-card border-accent-solid shadow-raised flex items-center gap-1.5 rounded-lg border px-2 py-1 text-sm"
                    >
                      <Input
                        autoFocus
                        className="h-9 w-36 px-2.5"
                        disabled={isCategoryPending && activeCategoryId === cat.id}
                        value={editingCategoryName}
                        onChange={e => setEditingCategoryName(e.target.value)}
                      />
                      <button
                        className="text-accent-text hover:text-accent-text-active p-0.5 disabled:opacity-45"
                        disabled={isCategoryPending || !editingCategoryName.trim()}
                        title="Simpan Kategori"
                        type="button"
                        onClick={() => handleSaveEditCategory(cat.id)}
                      >
                        {isCategoryPending && activeCategoryId === cat.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                      </button>
                      <button
                        className="text-secondary hover:text-primary p-0.5 disabled:opacity-45"
                        disabled={isCategoryPending}
                        title="Batal"
                        type="button"
                        onClick={() => {
                          setEditingCategoryId(null)
                          setEditingCategoryName('')
                        }}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  )
                }

                return (
                  <div
                    key={cat.id}
                    className="bg-sunken border-subtle text-primary flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
                  >
                    <span className="font-medium">{cat.name}</span>
                    <button
                      className="text-secondary hover:text-primary transition-colors disabled:opacity-45"
                      disabled={isCategoryPending}
                      title="Edit Nama Kategori"
                      type="button"
                      onClick={() => handleStartEditCategory(cat)}
                    >
                      <Edit2 className="size-3" />
                    </button>
                    <button
                      className="text-secondary hover:text-danger-text transition-colors disabled:opacity-45"
                      disabled={isCategoryPending}
                      title="Hapus Kategori"
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id, cat.name)}
                    >
                      {isCategoryPending && activeCategoryId === cat.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <X className="size-3.5" />
                      )}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Products Catalog List */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-heading text-primary text-xl font-bold tracking-tight">
                Katalog Produk
              </h2>
              <QuotaBadge atCap={isAtProductCap} text={productsBadgeText} />
            </div>
            <p className="text-secondary text-sm">
              Kelola daftar produk, stok, harga, dan variasi pilihan untuk pembeli.
            </p>
            <QuotaLimitNotice
              atCap={isAtProductCap}
              message={productLimitReachedText}
              upgradeLabel={upgradeLinkText}
            />
          </div>

          <Button disabled={isAtProductCap} onClick={openNewProductForm}>
            <PlusCircle className="mr-2 size-4" />
            Tambah Produk Baru
          </Button>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="text-secondary absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Cari nama produk..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 sm:w-64">
            <Filter className="text-secondary size-4" />
            <select
              className="border-control bg-card text-primary hover:border-control-hover focus-visible:outline-focus h-11 w-full rounded-md border px-3.5 py-2 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              value={selectedCategoryFilter}
              onChange={e => setSelectedCategoryFilter(e.target.value)}
            >
              <option value="all">Semua Kategori ({products.length})</option>
              {categories.map(cat => {
                const count = products.filter(p => p.categoryId === cat.id).length
                return (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({count})
                  </option>
                )
              })}
            </select>
          </div>
        </div>

        {/* Products Grid */}
        {filteredProducts.length === 0 ? (
          <Card className="flex flex-col items-center justify-center p-12 text-center">
            <Package className="text-secondary size-12 stroke-1" />
            <h3 className="font-heading text-primary mt-4 text-base font-semibold">
              Tidak Ada Produk
            </h3>
            <p className="text-secondary mt-1 max-w-sm text-sm">
              {searchQuery || selectedCategoryFilter !== 'all'
                ? 'Tidak ada produk yang cocok dengan pencarian atau filter kategori Anda.'
                : 'Belum ada produk yang ditambahkan ke toko ini.'}
            </p>
            {!searchQuery && selectedCategoryFilter === 'all' && (
              <Button className="mt-6" disabled={isAtProductCap} onClick={openNewProductForm}>
                <PlusCircle className="mr-2 size-4" />
                Tambah Produk Pertama
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map(prod => {
              const categoryObj = categories.find(c => c.id === prod.categoryId)
              return (
                <Card key={prod.id} className="flex flex-col justify-between overflow-hidden">
                  <div>
                    {prod.imageUrl ? (
                      <div className="bg-sunken relative h-44 w-full">
                        <Image
                          fill
                          alt={prod.name}
                          className="outline-image-outline object-cover outline-1 -outline-offset-1"
                          src={prod.imageUrl}
                        />
                      </div>
                    ) : (
                      <div className="bg-sunken text-secondary flex h-32 w-full items-center justify-center">
                        <ImageIcon className="size-8 stroke-1" />
                      </div>
                    )}

                    <div className="flex flex-col gap-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        {categoryObj ? (
                          <Badge size="sm" tone="accent">
                            {categoryObj.name}
                          </Badge>
                        ) : (
                          <span className="text-secondary text-xs">Tanpa Kategori</span>
                        )}

                        <Badge size="sm" tone={prod.status === 'active' ? 'success' : 'neutral'}>
                          {prod.status === 'active'
                            ? 'Aktif'
                            : prod.status === 'draft'
                              ? 'Draf'
                              : 'Diarsipkan'}
                        </Badge>
                      </div>

                      <h4 className="font-heading text-primary line-clamp-1 text-base leading-snug font-semibold">
                        {prod.name}
                      </h4>

                      {prod.description && (
                        <p className="text-secondary line-clamp-2 text-xs">{prod.description}</p>
                      )}

                      <div className="flex items-baseline gap-2 pt-1">
                        <span className="text-accent-text text-base font-bold tabular-nums">
                          Rp {prod.basePrice.toLocaleString('id-ID')}
                        </span>
                        {prod.originalPrice && prod.originalPrice > prod.basePrice && (
                          <span className="text-secondary text-xs tabular-nums line-through">
                            Rp {prod.originalPrice.toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>

                      {/* Variants pill summary */}
                      {prod.variants.length > 0 && (
                        <div className="flex flex-col gap-1 pt-1 text-xs">
                          <span className="text-secondary text-[11px] font-medium">
                            Varian ({prod.variants.length}):
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {prod.variants.map((v, i) => (
                              <span
                                key={`${prod.id}-var-${v.name}-${v.id || i}`}
                                className="bg-sunken text-secondary rounded px-1.5 py-0.5 text-[10px]"
                              >
                                {v.name} ({v.options.length} pilihan)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-sunken border-separator flex items-center justify-between border-t p-3">
                    <span className="text-secondary text-xs tabular-nums">
                      {prod.stock !== null ? `Stok: ${prod.stock}` : 'Stok tak terbatas'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        title="Edit Produk"
                        variant="ghost"
                        onClick={() => openEditProductForm(prod)}
                      >
                        <Edit2 className="size-3.5" />
                        Edit
                      </Button>
                      <Button
                        className="text-danger-text hover:bg-danger-subtle"
                        disabled={isProductPending}
                        size="sm"
                        title="Hapus Produk"
                        variant="ghost"
                        onClick={() => handleDeleteProduct(prod.id, prod.name)}
                      >
                        {isProductPending && deletingProductId === prod.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Section 3: Add / Edit Product Modal Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-2xl" closeLabel="Tutup dialog produk">
          <DialogHeader>
            <DialogTitle>{editingProductId ? 'Edit Produk' : 'Tambah Produk Baru'}</DialogTitle>
            <DialogDescription>
              Targeted updates disimpan secara aman ke database Postgres tanpa menimpa data toko
              lain.
            </DialogDescription>
          </DialogHeader>

          <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSaveProduct}>
            <DialogBody className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="prodName">Nama Produk *</Label>
                <Input
                  required
                  id="prodName"
                  placeholder="Misal: Kemeja Linen Casual / Kopi Susu Aren"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  {...getFieldErrorProps(productFieldErrors.name, 'prodName-error')}
                />
                <FieldError id="prodName-error">{productFieldErrors.name?.join(', ')}</FieldError>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="prodCategory">Kategori</Label>
                  <select
                    className="border-control bg-card text-primary hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid h-11 w-full rounded-md border px-3.5 py-2 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    id="prodCategory"
                    value={categoryId}
                    onChange={e => setCategoryId(e.target.value)}
                    {...getFieldErrorProps(productFieldErrors.categoryId, 'prodCategory-error')}
                  >
                    <option value="">-- Pilih Kategori --</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <FieldError id="prodCategory-error">
                    {productFieldErrors.categoryId?.join(', ')}
                  </FieldError>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="prodStock">Stok Barang (Opsional)</Label>
                  <Input
                    id="prodStock"
                    min="0"
                    placeholder="Kosongkan jika selalu tersedia"
                    type="number"
                    value={stock}
                    onChange={e => setStock(e.target.value)}
                    {...getFieldErrorProps(productFieldErrors.stock, 'prodStock-error')}
                  />
                  <FieldError id="prodStock-error">
                    {productFieldErrors.stock?.join(', ')}
                  </FieldError>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="basePrice">Harga Dasar (IDR) *</Label>
                  <InputGroup>
                    <InputPrefix>Rp</InputPrefix>
                    <Input
                      required
                      id="basePrice"
                      min="0"
                      placeholder="Contoh: 75000"
                      type="number"
                      value={basePrice}
                      onChange={e => setBasePrice(e.target.value)}
                      {...getFieldErrorProps(productFieldErrors.basePrice, 'basePrice-error')}
                    />
                  </InputGroup>
                  <FieldError id="basePrice-error">
                    {productFieldErrors.basePrice?.join(', ')}
                  </FieldError>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="originalPrice">Harga Coret / Asli (IDR)</Label>
                  <InputGroup>
                    <InputPrefix>Rp</InputPrefix>
                    <Input
                      id="originalPrice"
                      min="0"
                      placeholder="Contoh: 95000"
                      type="number"
                      value={originalPrice}
                      onChange={e => setOriginalPrice(e.target.value)}
                      {...getFieldErrorProps(
                        productFieldErrors.originalPrice,
                        'originalPrice-error',
                      )}
                    />
                  </InputGroup>
                  <FieldError id="originalPrice-error">
                    {productFieldErrors.originalPrice?.join(', ')}
                  </FieldError>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="prodDesc">Deskripsi Produk</Label>
                <Textarea
                  id="prodDesc"
                  placeholder="Deskripsikan keunggulan, bahan, atau porsi produk Anda..."
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  {...getFieldErrorProps(productFieldErrors.description, 'prodDesc-error')}
                />
                <FieldError id="prodDesc-error">
                  {productFieldErrors.description?.join(', ')}
                </FieldError>
              </div>

              <div className="flex items-center gap-2">
                <input
                  checked={status === 'active'}
                  className="border-control accent-accent-solid focus-visible:outline-focus size-4 rounded focus-visible:outline-2 focus-visible:outline-offset-2"
                  id="productStatusToggle"
                  type="checkbox"
                  onChange={e => setStatus(e.target.checked ? 'active' : 'draft')}
                />
                <Label className="cursor-pointer text-sm font-medium" htmlFor="productStatusToggle">
                  Produk Aktif (Tampilkan di Etalase Storefront)
                </Label>
              </div>

              {/* Media Uploader */}
              <div className="bg-sunken border-subtle flex flex-col gap-2 rounded-lg border p-4">
                <Label className="text-sm font-semibold">Foto Produk</Label>
                <MediaUploader
                  currentImageUrl={imageUrl}
                  folder="products"
                  label="Upload Foto Produk (Neon S3)"
                  onUploadSuccess={(url, key) => {
                    setImageUrl(url)
                    setImageStorageKey(key)
                  }}
                />
                {imageUrl && (
                  <div className="text-secondary mt-2 flex items-center justify-between text-xs">
                    <span className="max-w-sm truncate">{imageUrl}</span>
                    <button
                      className="text-danger-text ml-2 hover:underline"
                      type="button"
                      onClick={() => {
                        setImageUrl('')
                        setImageStorageKey('')
                      }}
                    >
                      Hapus Foto
                    </button>
                  </div>
                )}
              </div>

              {/* ========================================================= */}
              {/* VARIANT BUILDER INTERFACE                                  */}
              {/* ========================================================= */}
              <div className="border-accent-border bg-accent-subtle flex flex-col gap-4 rounded-xl border p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-heading text-primary text-sm font-semibold">
                      Variant Builder (Pilihan Varian)
                    </h4>
                    <p className="text-secondary text-xs">
                      Tambahkan variasi seperti Ukuran, Rasa, atau Warna dengan modifier harga (+ /
                      -).
                    </p>
                  </div>

                  <Button size="sm" type="button" variant="outline" onClick={handleAddVariantGroup}>
                    <Plus className="mr-1.5 size-3.5" />
                    Tambah Varian
                  </Button>
                </div>

                {formVariants.length === 0 ? (
                  <div className="text-secondary border-subtle bg-card rounded-lg border border-dashed p-4 text-center text-xs">
                    Belum ada kelompok varian untuk produk ini. Klik &quot;Tambah Varian&quot; jika
                    produk memiliki ukuran atau opsi.
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {formVariants.map((variant, vIdx) => (
                      <div
                        key={variant.clientKey || `var-${vIdx}`}
                        className="bg-card border-subtle shadow-raised flex flex-col gap-3 rounded-lg border p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-1 flex-col gap-1">
                            <Label className="text-xs font-semibold">
                              Nama Varian (misal: Ukuran / Warna)
                            </Label>
                            <Input
                              placeholder="Contoh: Ukuran, Warna, Es Batu"
                              value={variant.name}
                              onChange={e => handleUpdateVariantName(vIdx, e.target.value)}
                            />
                          </div>

                          <button
                            aria-label="Hapus Kelompok Varian"
                            className="text-danger-text hover:text-danger-solid-hover self-end pb-2"
                            title="Hapus Kelompok Varian"
                            type="button"
                            onClick={() => handleRemoveVariantGroup(vIdx)}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            checked={variant.required}
                            className="border-control accent-accent-solid focus-visible:outline-focus size-4 rounded focus-visible:outline-2 focus-visible:outline-offset-2"
                            id={`req-${vIdx}`}
                            type="checkbox"
                            onChange={e => handleUpdateVariantRequired(vIdx, e.target.checked)}
                          />
                          <Label className="cursor-pointer text-xs" htmlFor={`req-${vIdx}`}>
                            Wajib Dipilih oleh Pembeli
                          </Label>
                        </div>

                        {/* Options list inside variant */}
                        <div className="border-separator flex flex-col gap-2 border-t pt-2">
                          <div className="text-secondary flex items-center justify-between text-xs">
                            <span>Opsi Pilihan Varian</span>
                            <span>Modifier Harga (IDR)</span>
                          </div>

                          {variant.options.map((opt, oIdx) => (
                            <div
                              key={opt.clientKey || `opt-${oIdx}`}
                              className="flex items-center gap-2"
                            >
                              <Input
                                className="flex-1"
                                placeholder="Misal: Regular / XL"
                                value={opt.label}
                                onChange={e => handleUpdateOptionLabel(vIdx, oIdx, e.target.value)}
                              />

                              <InputGroup className="w-40">
                                <InputPrefix>Rp</InputPrefix>
                                <Input
                                  placeholder="0"
                                  type="number"
                                  value={opt.priceModifier}
                                  onChange={e =>
                                    handleUpdateOptionModifier(vIdx, oIdx, e.target.value)
                                  }
                                />
                              </InputGroup>

                              <button
                                aria-label="Hapus Opsi"
                                className="text-secondary hover:text-danger-text p-1"
                                type="button"
                                onClick={() => handleRemoveVariantOption(vIdx, oIdx)}
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          ))}

                          <Button
                            className="text-accent-text mt-1 self-start"
                            size="sm"
                            type="button"
                            variant="ghost"
                            onClick={() => handleAddVariantOption(vIdx)}
                          >
                            <Plus className="mr-1 size-3" />
                            Tambah Opsi Pilihan
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                disabled={isProductPending}
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
              >
                Batal
              </Button>
              <Button disabled={isProductPending} type="submit">
                {isProductPending ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 size-4" />
                    {editingProductId ? 'Simpan Perubahan' : 'Buat Produk'}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
