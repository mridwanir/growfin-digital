import type { CartLineItem } from '../cart/domain'
import type { FulfillmentData, FulfillmentInput, WhatsAppOrderMessages } from './whatsapp'

import { describe, expect, it } from 'vitest'

import {
  buildOrderSummary,
  buildOrderSummaryWithLabels,
  createFulfillmentErrorMap,
  FulfillmentSchema,
  INDONESIAN_MOBILE_REGEX,
  isIndonesianMobileNumber,
  normalizeWaNumber,
  parseFulfillment,
  parseTransactionIntake,
  resolveTenantWhatsAppNumber,
  stripIndonesianPhonePrefix,
} from './whatsapp'

describe('WhatsApp Domain Engine', () => {
  describe('normalizeWaNumber', () => {
    it('normalizes standard local Indonesian number with leading 08', () => {
      expect(normalizeWaNumber('081234567890')).toBe('6281234567890')
    })

    it('normalizes Indonesian number with international code +62', () => {
      expect(normalizeWaNumber('+6281234567890')).toBe('6281234567890')
    })

    it('leaves already normalized 628... number unchanged', () => {
      expect(normalizeWaNumber('6281234567890')).toBe('6281234567890')
    })

    it('strips dashes, spaces, and punctuation from local number', () => {
      expect(normalizeWaNumber('0857-1234-5678')).toBe('6285712345678')
      expect(normalizeWaNumber('+62 812-3456-7890')).toBe('6281234567890')
      expect(normalizeWaNumber('(0812) 3456 7890')).toBe('6281234567890')
    })

    it('normalizes edge case of redundant 0 after country code (+62 08...)', () => {
      expect(normalizeWaNumber('+62 0812-3456-7890')).toBe('6281234567890')
      expect(normalizeWaNumber('62081234567890')).toBe('6281234567890')
    })

    it('normalizes number starting with 8 without leading zero', () => {
      expect(normalizeWaNumber('81234567890')).toBe('6281234567890')
    })

    it('returns empty string for invalid, empty, or nil inputs', () => {
      expect(normalizeWaNumber('')).toBe('')
      expect(normalizeWaNumber('   ')).toBe('')
      expect(normalizeWaNumber(null)).toBe('')
      expect(normalizeWaNumber(undefined)).toBe('')
      expect(normalizeWaNumber('invalid-phone')).toBe('')
    })
  })

  describe('isIndonesianMobileNumber', () => {
    it('exposes the ^628\\d{7,12}$ mobile pattern', () => {
      expect(INDONESIAN_MOBILE_REGEX.source).toBe('^628\\d{7,12}$')
    })

    it('accepts valid Indonesian mobile numbers across supported formats', () => {
      expect(isIndonesianMobileNumber('081234567890')).toBe(true)
      expect(isIndonesianMobileNumber('+6281234567890')).toBe(true)
      expect(isIndonesianMobileNumber('6281234567890')).toBe(true)
      expect(isIndonesianMobileNumber('81234567890')).toBe(true)
      expect(isIndonesianMobileNumber('+62 0812-3456-7890')).toBe(true)
      expect(isIndonesianMobileNumber('(0812) 3456 7890')).toBe(true)
    })

    it('enforces 10 to 15 normalized digits starting with 628', () => {
      expect(isIndonesianMobileNumber('081234567')).toBe(true)
      expect(isIndonesianMobileNumber('6281234567')).toBe(true)
      expect(isIndonesianMobileNumber('08123456789012')).toBe(true)
      expect(isIndonesianMobileNumber('628123456789012')).toBe(true)

      expect(isIndonesianMobileNumber('0812345')).toBe(false)
      expect(isIndonesianMobileNumber('08123456')).toBe(false)
      expect(isIndonesianMobileNumber('628123456')).toBe(false)
      expect(isIndonesianMobileNumber('081234567890123')).toBe(false)
      expect(isIndonesianMobileNumber('6281234567890123')).toBe(false)
    })

    it('rejects Indonesian landline numbers and non-mobile prefixes', () => {
      expect(isIndonesianMobileNumber('0215551234')).toBe(false)
      expect(isIndonesianMobileNumber('(022) 420-1234')).toBe(false)
      expect(isIndonesianMobileNumber('62215551234')).toBe(false)
      expect(isIndonesianMobileNumber('+62 21 555 1234')).toBe(false)
      expect(isIndonesianMobileNumber('0315551234')).toBe(false)
    })

    it('rejects empty, nil, or non-numeric inputs', () => {
      expect(isIndonesianMobileNumber('')).toBe(false)
      expect(isIndonesianMobileNumber('   ')).toBe(false)
      expect(isIndonesianMobileNumber(null)).toBe(false)
      expect(isIndonesianMobileNumber(undefined)).toBe(false)
      expect(isIndonesianMobileNumber('invalid-phone')).toBe(false)
    })
  })

  describe('stripIndonesianPhonePrefix', () => {
    it('strips 0, 62, +62, and +62 0 prefixes and non-digit characters', () => {
      expect(stripIndonesianPhonePrefix('081234567890')).toBe('81234567890')
      expect(stripIndonesianPhonePrefix('+6281234567890')).toBe('81234567890')
      expect(stripIndonesianPhonePrefix('6281234567890')).toBe('81234567890')
      expect(stripIndonesianPhonePrefix('+62 0812-3456-7890')).toBe('81234567890')
      expect(stripIndonesianPhonePrefix('81234567890')).toBe('81234567890')
    })

    it('returns empty string for empty, nil, or non-numeric inputs', () => {
      expect(stripIndonesianPhonePrefix('')).toBe('')
      expect(stripIndonesianPhonePrefix(null)).toBe('')
      expect(stripIndonesianPhonePrefix(undefined)).toBe('')
      expect(stripIndonesianPhonePrefix('abc')).toBe('')
    })
  })

  describe('fulfillmentSchema', () => {
    describe('dINE_IN mode', () => {
      it('validates valid DINE_IN input', () => {
        const result = FulfillmentSchema.safeParse({
          customerName: 'Budi Santoso',
          mode: 'DINE_IN',
          tableNumber: '12A',
        })
        expect(result.success).toBe(true)
        if (!result.success || result.data.mode !== 'DINE_IN') {
          throw new Error('Expected DINE_IN success')
        }
        expect(result.data.tableNumber).toBe('12A')
        expect(result.data.customerName).toBe('Budi Santoso')
      })

      it('rejects empty or whitespace-only tableNumber', () => {
        const result = parseFulfillment({
          customerName: 'Budi Santoso',
          mode: 'DINE_IN',
          tableNumber: '   ',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Nomor meja wajib diisi')
      })

      it('rejects missing or empty customerName', () => {
        const result = parseFulfillment({
          customerName: '',
          mode: 'DINE_IN',
          tableNumber: '12',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Nama pemesan wajib diisi')
      })
    })

    describe('tAKEAWAY mode', () => {
      it('validates valid TAKEAWAY input', () => {
        const result = FulfillmentSchema.safeParse({
          customerName: 'Siti Rahma',
          mode: 'TAKEAWAY',
        })
        expect(result.success).toBe(true)
        if (!result.success) {
          throw new Error('Expected success')
        }
        expect(result.data.mode).toBe('TAKEAWAY')
        expect(result.data.customerName).toBe('Siti Rahma')
      })

      it('validates TAKEAWAY input with optional pickupPreferences', () => {
        const result = FulfillmentSchema.safeParse({
          customerName: 'Siti Rahma',
          mode: 'TAKEAWAY',
          pickupPreferences: 'Siap jam 13:00 WIB',
        })
        expect(result.success).toBe(true)
        if (!result.success) {
          throw new Error('Expected success')
        }
        expect(result.data.mode).toBe('TAKEAWAY')
        const data = result.data as Extract<FulfillmentInput, { mode: 'TAKEAWAY' }>
        expect(data.pickupPreferences).toBe('Siap jam 13:00 WIB')
      })

      it('rejects missing or whitespace customerName', () => {
        const result = parseFulfillment({
          customerName: '   ',
          mode: 'TAKEAWAY',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Nama pemesan wajib diisi')
      })
    })

    describe('pICKUP mode', () => {
      it('validates valid PICKUP input', () => {
        const result = FulfillmentSchema.safeParse({
          customerName: 'Ahmad Faiz',
          mode: 'PICKUP',
        })
        expect(result.success).toBe(true)
        if (!result.success) {
          throw new Error('Expected success')
        }
        expect(result.data.mode).toBe('PICKUP')
        expect(result.data.customerName).toBe('Ahmad Faiz')
      })

      it('validates PICKUP input with optional pickupPreferences', () => {
        const result = FulfillmentSchema.safeParse({
          customerName: 'Ahmad Faiz',
          mode: 'PICKUP',
          pickupPreferences: 'Ambil di kasir lantai 2',
        })
        expect(result.success).toBe(true)
        if (!result.success) {
          throw new Error('Expected success')
        }
        expect(result.data.mode).toBe('PICKUP')
        const data = result.data as Extract<FulfillmentInput, { mode: 'PICKUP' }>
        expect(data.pickupPreferences).toBe('Ambil di kasir lantai 2')
      })

      it('rejects missing customerName', () => {
        const result = parseFulfillment({
          customerName: '',
          mode: 'PICKUP',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Nama pemesan wajib diisi')
      })
    })

    describe('dELIVERY mode', () => {
      it('validates valid DELIVERY input with address >= 5 characters', () => {
        const result = FulfillmentSchema.safeParse({
          address: 'Jl. Riau No. 45, Bandung',
          customerName: 'Dewi Lestari',
          mode: 'DELIVERY',
        })
        expect(result.success).toBe(true)
        if (!result.success || result.data.mode !== 'DELIVERY') {
          throw new Error('Expected DELIVERY success')
        }
        expect(result.data.address).toBe('Jl. Riau No. 45, Bandung')
        expect(result.data.customerName).toBe('Dewi Lestari')
      })

      it('rejects address shorter than 5 characters', () => {
        const result = parseFulfillment({
          address: 'Jl.',
          customerName: 'Dewi Lestari',
          mode: 'DELIVERY',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Alamat pengiriman lengkap wajib diisi')
      })

      it('rejects missing customerName in DELIVERY mode', () => {
        const result = parseFulfillment({
          address: 'Jl. Dipati Ukur No. 10',
          customerName: '  ',
          mode: 'DELIVERY',
        })
        expect(result.success).toBe(false)
        if (result.success) {
          throw new Error('Expected failure')
        }
        const messages = result.error.issues.map(i => i.message)
        expect(messages).toContain('Nama pemesan wajib diisi')
      })
    })

    it('rejects DELIVERY with completely missing address', () => {
      const result = FulfillmentSchema.safeParse({
        customerName: 'Dewi Lestari',
        mode: 'DELIVERY',
      })
      expect(result.success).toBe(false)
    })

    it('rejects unrecognized fulfillment mode', () => {
      const result = FulfillmentSchema.safeParse({
        customerName: 'Test Customer',
        mode: 'DRIVE_THRU',
      })
      expect(result.success).toBe(false)
    })

    it('resolves English validation messages via createFulfillmentErrorMap and parseFulfillment', () => {
      const dineInResult = FulfillmentSchema.safeParse(
        {
          customerName: '   ',
          mode: 'DINE_IN',
          tableNumber: ' ',
        },
        { error: createFulfillmentErrorMap('en') },
      )
      expect(dineInResult.success).toBe(false)
      if (dineInResult.success) {
        throw new Error('Expected failure')
      }
      const dineInMessages = dineInResult.error.issues.map(i => i.message)
      expect(dineInMessages).toContain('Customer name is required')
      expect(dineInMessages).toContain('Table number is required')

      const deliveryResult = parseFulfillment(
        {
          address: 'Jl.',
          customerName: 'Dewi',
          mode: 'DELIVERY',
        },
        'en',
      )
      expect(deliveryResult.success).toBe(false)
      if (deliveryResult.success) {
        throw new Error('Expected failure')
      }
      expect(deliveryResult.error.issues.map(i => i.message)).toContain(
        'Complete delivery address is required',
      )
    })
  })

  describe('buildOrderSummary', () => {
    const mockTenant = {
      name: 'Kopi Artisan Nusantara',
      phone: '081234567890',
      waNumber: '6281234567890',
    }

    const mockCartItems: CartLineItem[] = [
      {
        id: 'hash-1',
        name: 'Kopi Susu Aren',
        basePrice: 20000,
        notes: 'Jangan terlalu manis',
        productId: 'prod-1',
        quantity: 2,
        selectedAddons: ['Extra Shot', 'Oat Milk'],
        subtotal: 54000,
        selectedVariants: {
          Suhu: 'Less Ice',
          Ukuran: 'Large',
        },
      },
      {
        id: 'hash-2',
        name: 'Croissant Butter',
        basePrice: 18000,
        productId: 'prod-2',
        quantity: 1,
        selectedAddons: [],
        selectedVariants: {},
        subtotal: 18000,
      },
    ]

    it('compiles order summary message and wa.me URL for DINE_IN fulfillment', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Budi Hartono',
        mode: 'DINE_IN',
        tableNumber: 'Meja 05',
      }

      const { message, waUrl } = buildOrderSummary({
        cartItems: mockCartItems,
        fulfillment,
        tenant: mockTenant,
      })

      // Verification of greeting
      expect(message).toContain('Halo Kopi Artisan Nusantara, saya ingin memesan:')

      // Verification of items, quantity, variants, addons, notes, and subtotal
      expect(message).toContain('1. *Kopi Susu Aren* (x2)')
      expect(message).toContain('Ukuran: Large')
      expect(message).toContain('Suhu: Less Ice')
      expect(message).toContain('Extra Shot, Oat Milk')
      expect(message).toContain('Jangan terlalu manis')
      expect(message).toContain('Rp 54.000')

      expect(message).toContain('2. *Croissant Butter* (x1)')
      expect(message).toContain('Rp 18.000')

      // Verification of total (54000 + 18000 = 72000)
      expect(message).toContain('Total: Rp 72.000')

      // Verification of fulfillment details
      expect(message).toContain('Nama: Budi Hartono')
      expect(message).toContain('Meja 05')

      // Verification of wa.me URL
      expect(waUrl.startsWith('https://wa.me/6281234567890?text=')).toBe(true)
      const decodedParam = decodeURIComponent(
        waUrl.replace('https://wa.me/6281234567890?text=', ''),
      )
      expect(decodedParam).toBe(message)
    })

    it('compiles order summary for TAKEAWAY fulfillment', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Siti Aminah',
        mode: 'TAKEAWAY',
      }

      const { message, waUrl } = buildOrderSummary({
        cartItems: [mockCartItems[0]],
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Nama: Siti Aminah')
      expect(message).toMatch(/Takeaway|Bungkus/i)
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('includes pickup preferences in TAKEAWAY order summary when present', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Siti Aminah',
        mode: 'TAKEAWAY',
        pickupPreferences: 'Bungkus terpisah ya',
      }

      const { message } = buildOrderSummary({
        cartItems: [mockCartItems[0]],
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Preferensi: Bungkus terpisah ya')
    })

    it('includes pickup preferences in PICKUP order summary when present', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Ferry Salim',
        mode: 'PICKUP',
        pickupPreferences: 'Ambil sore jam 17:00',
      }

      const { message } = buildOrderSummary({
        cartItems: [mockCartItems[0]],
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Preferensi: Ambil sore jam 17:00')
    })

    it('compiles order summary for PICKUP fulfillment', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Ferry Salim',
        mode: 'PICKUP',
      }

      const { message, waUrl } = buildOrderSummary({
        cartItems: [mockCartItems[0]],
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Nama: Ferry Salim')
      expect(message).toMatch(/Pickup|Ambil/i)
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('compiles order summary for DELIVERY fulfillment with delivery address', () => {
      const fulfillment: FulfillmentInput = {
        address: 'Jl. Surya Sumantri No. 88, Sukajadi',
        customerName: 'Rina Nose',
        mode: 'DELIVERY',
      }

      const { message, waUrl } = buildOrderSummary({
        cartItems: mockCartItems,
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Nama: Rina Nose')
      expect(message).toContain('Jl. Surya Sumantri No. 88, Sukajadi')
      expect(message).toMatch(/Delivery|Kirim/i)
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('falls back to tenant.phone if tenant.waNumber is undefined', () => {
      const fulfillment: FulfillmentData = {
        customerName: 'Anton',
        mode: 'TAKEAWAY',
      }

      const { waUrl } = buildOrderSummary({
        cartItems: [],
        fulfillment,
        tenant: {
          name: 'Warung Bu Joko',
          phone: '0856-7890-1234',
        },
      })

      expect(waUrl.startsWith('https://wa.me/6285678901234?text=')).toBe(true)
    })

    it('handles empty cart gracefully with 0 total', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Test Empty',
        mode: 'TAKEAWAY',
      }

      const { message, waUrl } = buildOrderSummary({
        cartItems: [],
        fulfillment,
        tenant: mockTenant,
      })

      expect(message).toContain('Total: Rp 0')
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('handles tenant with neither waNumber nor phone gracefully', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'No Contact',
        mode: 'TAKEAWAY',
      }

      const { waUrl } = buildOrderSummary({
        cartItems: [],
        fulfillment,
        tenant: {
          name: 'Toko Offline',
        },
      })

      expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true)
    })

    it('omits notes line when customer notes are whitespace-only', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Dewi',
        mode: 'TAKEAWAY',
      }

      const { message } = buildOrderSummary({
        fulfillment,
        tenant: mockTenant,
        cartItems: [
          {
            id: 'h1',
            name: 'Kopi',
            notes: '    ',
            productId: 'p1',
            quantity: 1,
            subtotal: 15000,
          },
        ],
      })

      expect(message).not.toContain('Catatan:')
    })

    it('handles cart item with missing or non-number subtotal', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Dewi',
        mode: 'TAKEAWAY',
      }

      const { message } = buildOrderSummary({
        fulfillment,
        tenant: mockTenant,
        cartItems: [
          {
            id: 'h1',
            name: 'Kopi',
            productId: 'p1',
            quantity: 1,
            subtotal: undefined as unknown as number,
          },
        ],
      })

      expect(message).toContain('Total: Rp 0')
    })

    it('supports positional call buildOrderSummary(cartItems, fulfillment, tenant)', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Budi Hartono',
        mode: 'TAKEAWAY',
      }

      const { message, waUrl } = buildOrderSummary(mockCartItems, fulfillment, mockTenant)

      expect(message).toContain('Halo Kopi Artisan Nusantara, saya ingin memesan:')
      expect(message).toContain('*Kopi Susu Aren* (x2)')
      expect(message).toContain('*Croissant Butter* (x1)')
      expect(message).toContain('Total: Rp 72.000')
      expect(message).toContain('Metode: Takeaway (Bungkus)')
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('supports positional call with cart state object { items: CartLineItem[] }', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Siti Rahma',
        mode: 'PICKUP',
      }

      const { message, waUrl } = buildOrderSummary(
        { items: mockCartItems },
        fulfillment,
        mockTenant,
      )

      expect(message).toContain('Total: Rp 72.000')
      expect(message).toContain('Metode: Pickup (Ambil Sendiri)')
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('supports single-object call with items alias { items, fulfillment, tenant }', () => {
      const fulfillment: FulfillmentInput = {
        address: 'Jl. Merdeka No. 10',
        customerName: 'Agus Pratama',
        mode: 'DELIVERY',
      }

      const { message, waUrl } = buildOrderSummary({
        fulfillment,
        items: mockCartItems,
        tenant: mockTenant,
      })

      expect(message).toContain('Total: Rp 72.000')
      expect(message).toContain('Metode: Delivery (Pengiriman)')
      expect(message).toContain('Alamat: Jl. Merdeka No. 10')
      expect(waUrl).toContain('https://wa.me/6281234567890?text=')
    })

    it('compiles localized English order summary across all 4 fulfillment modes while keeping Rp 299.000', () => {
      const enItem: CartLineItem = {
        id: 'en-1',
        name: 'Signature Matcha Latte',
        notes: 'Extra hot',
        productId: 'prod-matcha',
        quantity: 1,
        selectedAddons: ['Oat Milk'],
        selectedVariants: { Size: 'Large' },
        subtotal: 299000,
      }

      const dineIn = buildOrderSummary({
        cartItems: [enItem],
        fulfillment: { customerName: 'Alice', mode: 'DINE_IN', tableNumber: 'A4' },
        locale: 'en',
        tenant: mockTenant,
      })
      expect(dineIn.message).toContain('Hello Kopi Artisan Nusantara, I would like to order:')
      expect(dineIn.message).toContain('   Options: Size: Large')
      expect(dineIn.message).toContain('   Add-ons: Oat Milk')
      expect(dineIn.message).toContain('   Notes: Extra hot')
      expect(dineIn.message).toContain('   Subtotal: Rp 299.000')
      expect(dineIn.message).toContain('*Total: Rp 299.000*')
      expect(dineIn.message).toContain('*Customer Details:*')
      expect(dineIn.message).toContain('- Name: Alice')
      expect(dineIn.message).toContain('- Fulfillment: Dine In')
      expect(dineIn.message).toContain('- Table No.: A4')

      const takeaway = buildOrderSummary({
        cartItems: [enItem],
        locale: 'en',
        tenant: mockTenant,
        fulfillment: {
          customerName: 'Bob',
          mode: 'TAKEAWAY',
          pickupPreferences: 'No straw',
        },
      })
      expect(takeaway.message).toContain('- Fulfillment: Takeaway')
      expect(takeaway.message).toContain('- Preferences: No straw')

      const pickup = buildOrderSummary({
        cartItems: [enItem],
        locale: 'en',
        tenant: mockTenant,
        fulfillment: {
          customerName: 'Charlie',
          mode: 'PICKUP',
          pickupPreferences: 'At counter',
        },
      })
      expect(pickup.message).toContain('- Fulfillment: Pickup')
      expect(pickup.message).toContain('- Preferences: At counter')

      const delivery = buildOrderSummary({
        cartItems: [enItem],
        locale: 'en',
        tenant: mockTenant,
        fulfillment: {
          address: 'Jl. Kemang Raya No. 12',
          customerName: 'Dana',
          mode: 'DELIVERY',
        },
      })
      expect(delivery.message).toContain('- Fulfillment: Delivery')
      expect(delivery.message).toContain('- Address: Jl. Kemang Raya No. 12')
    })

    it('supports custom messages and formatPrice overrides', () => {
      const customMessages: WhatsAppOrderMessages = {
        addonsLabel: 'Extras: {addons}',
        addressLabel: 'Ship to: {address}',
        customerHeading: 'Buyer:',
        customerNameLabel: 'Buyer Name: {customerName}',
        greeting: 'New order for {tenantName}',
        modeLabel: 'Method: {mode}',
        notesLabel: 'Remark: {notes}',
        preferencesLabel: 'Pref: {preferences}',
        subtotalLabel: 'Line: {subtotal}',
        tableNumberLabel: 'Seat: {tableNumber}',
        totalLabel: 'Grand Total: {total}',
        variantsLabel: 'Specs: {variants}',
        modes: {
          DELIVERY: 'Courier',
          DINE_IN: 'Table Service',
          PICKUP: 'Self Collect',
          TAKEAWAY: 'To Go',
        },
      }

      const { message } = buildOrderSummary({
        cartItems: [mockCartItems[0]],
        messages: customMessages,
        tenant: mockTenant,
        fulfillment: {
          address: 'Jl. Jenderal Sudirman Kav 1',
          customerName: 'Eko',
          mode: 'DELIVERY',
        },
        formatPrice: amount => `IDR ${amount}`,
      })

      expect(message).toContain('New order for Kopi Artisan Nusantara')
      expect(message).toContain('   Specs: Suhu: Less Ice, Ukuran: Large')
      expect(message).toContain('   Extras: Extra Shot, Oat Milk')
      expect(message).toContain('   Remark: Jangan terlalu manis')
      expect(message).toContain('   Line: IDR 54000')
      expect(message).toContain('Grand Total: IDR 54000')
      expect(message).toContain('Buyer:')
      expect(message).toContain('Buyer Name: Eko')
      expect(message).toContain('Method: Courier')
      expect(message).toContain('Ship to: Jl. Jenderal Sudirman Kav 1')
    })

    it('omits landline phone numbers from waUrl in buildOrderSummary and buildOrderSummaryWithLabels', () => {
      const fulfillment: FulfillmentInput = {
        customerName: 'Dewi',
        mode: 'TAKEAWAY',
      }

      const landlineTenant = {
        name: 'Resto Kota',
        phone: '0215551234',
        waNumber: '',
      }

      const summary = buildOrderSummary({
        cartItems: [],
        fulfillment,
        tenant: landlineTenant,
      })
      expect(summary.waUrl.startsWith('https://wa.me/?text=')).toBe(true)

      const summaryWithLabels = buildOrderSummaryWithLabels({
        cartItems: [],
        fulfillment,
        tenant: landlineTenant,
      })
      expect(summaryWithLabels.waUrl.startsWith('https://wa.me/?text=')).toBe(true)
    })
  })
})

describe('resolveTenantWhatsAppNumber', () => {
  it('resolves normalized number from branding socialLinks.whatsapp.url', () => {
    const tenant = {
      phone: '08999999999',
      brandingContent: {
        socialLinks: {
          whatsapp: { url: '081234567890' },
        },
      },
    }
    expect(resolveTenantWhatsAppNumber(tenant)).toBe('6281234567890')
  })

  it('resolves normalized number from branding.waNumber', () => {
    const tenant = {
      phone: '08999999999',
      brandingContent: {
        waNumber: '+62 812-3456-7890',
      },
    }
    expect(resolveTenantWhatsAppNumber(tenant)).toBe('6281234567890')
  })

  it('falls back to tenant.phone when branding lacks WhatsApp info', () => {
    const tenant = {
      phone: '081234567890',
    }
    expect(resolveTenantWhatsAppNumber(tenant)).toBe('6281234567890')
  })

  it('returns empty string when tenant is null or has no contact info', () => {
    expect(resolveTenantWhatsAppNumber(null)).toBe('')
    expect(resolveTenantWhatsAppNumber({})).toBe('')
  })

  it('returns empty string when phone or waNumber is a landline or invalid length', () => {
    expect(resolveTenantWhatsAppNumber({ phone: '0215551234' })).toBe('')
    expect(resolveTenantWhatsAppNumber({ phone: '(022) 420-1234' })).toBe('')
    expect(resolveTenantWhatsAppNumber({ phone: '62215551234' })).toBe('')
    expect(resolveTenantWhatsAppNumber({ waNumber: '0215551234' })).toBe('')
    expect(resolveTenantWhatsAppNumber({ phone: '0812345' })).toBe('')
    expect(
      resolveTenantWhatsAppNumber({
        brandingContent: { socialLinks: { whatsapp: { url: '0215551234' } } },
      }),
    ).toBe('')
  })

  it('skips landline candidates and resolves the next valid mobile candidate', () => {
    expect(
      resolveTenantWhatsAppNumber({
        phone: '081234567890',
        waNumber: '0215551234',
        brandingContent: {
          socialLinks: { whatsapp: { url: '(022) 420-1234' } },
          waNumber: '62215551234',
        },
      }),
    ).toBe('6281234567890')
  })
})

describe('TransactionIntent Intake Validation & Multi-Intent Order Summary', () => {
  const sampleItems: CartLineItem[] = [
    {
      id: 'item-svc-1',
      name: 'Signature Facial Treatment',
      basePrice: 250000,
      productId: 'prod-svc-1',
      quantity: 1,
      subtotal: 250000,
    },
  ]

  const tenant = {
    name: 'Glow Studio Jakarta',
    waNumber: '6281234567890',
  }

  it('validates direct_order intake via parseTransactionIntake in id and en', () => {
    const valid = parseTransactionIntake(
      'direct_order',
      { customerName: 'Rina', mode: 'DINE_IN', tableNumber: 'B2' },
      'en',
    )
    expect(valid.success).toBe(true)

    const invalidId = parseTransactionIntake(
      'direct_order',
      { customerName: '', mode: 'DINE_IN', tableNumber: '' },
      'id',
    )
    expect(invalidId.success).toBe(false)
    if (invalidId.success) throw new Error('Expected failure')
    const idMsgs = invalidId.error.issues.map(i => i.message)
    expect(idMsgs).toContain('Nama pemesan wajib diisi')
    expect(idMsgs).toContain('Nomor meja wajib diisi')

    const invalidEn = parseTransactionIntake(
      'direct_order',
      { address: 'Jl.', customerName: '', mode: 'DELIVERY' },
      'en',
    )
    expect(invalidEn.success).toBe(false)
    if (invalidEn.success) throw new Error('Expected failure')
    const enMsgs = invalidEn.error.issues.map(i => i.message)
    expect(enMsgs).toContain('Customer name is required')
    expect(enMsgs).toContain('Complete delivery address is required')
  })

  it('validates appointment_booking intake and emits localized id/en Zod errors and WhatsApp summary', () => {
    const invalidId = parseTransactionIntake(
      'appointment_booking',
      { customerName: ' ', preferredDate: '', preferredTime: '' },
      'id',
    )
    expect(invalidId.success).toBe(false)
    if (invalidId.success) throw new Error('Expected failure')
    const idMsgs = invalidId.error.issues.map(i => i.message)
    expect(idMsgs).toContain('Nama pemesan wajib diisi')
    expect(idMsgs).toContain('Tanggal pilihan wajib diisi')
    expect(idMsgs).toContain('Waktu pilihan wajib diisi')

    const invalidEn = parseTransactionIntake(
      'appointment_booking',
      { customerName: '', preferredDate: '', preferredTime: '' },
      'en',
    )
    expect(invalidEn.success).toBe(false)
    if (invalidEn.success) throw new Error('Expected failure')
    const enMsgs = invalidEn.error.issues.map(i => i.message)
    expect(enMsgs).toContain('Customer name is required')
    expect(enMsgs).toContain('Preferred date is required')
    expect(enMsgs).toContain('Preferred time is required')
    const validEn = parseTransactionIntake(
      'appointment_booking',
      {
        customerName: 'Maya',
        notes: 'Sensitive skin',
        preferredDate: '2026-12-15',
        preferredTime: '14:00',
      },
      'en',
    )
    expect(validEn.success).toBe(true)
    if (!validEn.success) throw new Error('Expected appointment_booking valid')

    const enSummary = buildOrderSummary({
      cartItems: sampleItems,
      fulfillment: validEn.data,
      locale: 'en',
      tenant,
    })
    expect(enSummary.message).toContain(
      'Hello Glow Studio Jakarta, I would like to book an appointment:',
    )
    expect(enSummary.message).toContain('1. *Signature Facial Treatment* (x1)')
    expect(enSummary.message).toContain('*Booking Details:*')
    expect(enSummary.message).toContain('- Name: Maya')
    expect(enSummary.message).toContain('- Preferred Date: 2026-12-15')
    expect(enSummary.message).toContain('- Preferred Time: 14:00')
    expect(enSummary.message).toContain('- Notes: Sensitive skin')
    expect(enSummary.waUrl.startsWith('https://wa.me/6281234567890?text=')).toBe(true)

    const idSummary = buildOrderSummary({
      cartItems: sampleItems,
      locale: 'id',
      tenant,
      fulfillment: {
        customerName: 'Maya',
        intent: 'appointment_booking',
        preferredDate: '2026-12-15',
        preferredTime: '14:00',
      },
    })
    expect(idSummary.message).toContain('Halo Glow Studio Jakarta, saya ingin membuat booking:')
    expect(idSummary.message).toContain('*Detail Booking:*')
    expect(idSummary.message).toContain('- Tanggal Pilihan: 2026-12-15')
    expect(idSummary.message).toContain('- Waktu Pilihan: 14:00')
    expect(idSummary.message).not.toContain('- Catatan:')
  })

  it('validates inquiry_quote intake and emits localized id/en Zod errors and WhatsApp summary', () => {
    const invalidId = parseTransactionIntake(
      'inquiry_quote',
      { companyOrProject: '', customerName: '' },
      'id',
    )
    expect(invalidId.success).toBe(false)
    if (invalidId.success) throw new Error('Expected failure')
    const idMsgs = invalidId.error.issues.map(i => i.message)
    expect(idMsgs).toContain('Nama pemesan wajib diisi')
    expect(idMsgs).toContain('Nama perusahaan atau proyek wajib diisi')

    const invalidEn = parseTransactionIntake(
      'inquiry_quote',
      { companyOrProject: '   ', customerName: '' },
      'en',
    )
    expect(invalidEn.success).toBe(false)
    if (invalidEn.success) throw new Error('Expected failure')
    const enMsgs = invalidEn.error.issues.map(i => i.message)
    expect(enMsgs).toContain('Customer name is required')
    expect(enMsgs).toContain('Company or project name is required')
    const validId = parseTransactionIntake(
      'inquiry_quote',
      {
        companyOrProject: 'PT Maju Bersama',
        customerName: 'Bapak Hendra',
        notes: 'Butuh penawaran 50 unit',
      },
      'id',
    )
    expect(validId.success).toBe(true)
    if (!validId.success) throw new Error('Expected inquiry_quote valid')

    const idSummary = buildOrderSummary({
      cartItems: sampleItems,
      fulfillment: validId.data,
      locale: 'id',
      tenant,
    })
    expect(idSummary.message).toContain('Halo Glow Studio Jakarta, saya ingin meminta penawaran:')
    expect(idSummary.message).toContain('*Detail Permintaan Penawaran:*')
    expect(idSummary.message).toContain('- Nama: Bapak Hendra')
    expect(idSummary.message).toContain('- Perusahaan / Proyek: PT Maju Bersama')
    expect(idSummary.message).toContain('- Catatan: Butuh penawaran 50 unit')

    const enSummary = buildOrderSummary({
      cartItems: sampleItems,
      locale: 'en',
      tenant,
      fulfillment: {
        companyOrProject: 'Acme Corp',
        customerName: 'Alice',
        intent: 'inquiry_quote',
      },
    })
    expect(enSummary.message).toContain(
      'Hello Glow Studio Jakarta, I would like to request a quote:',
    )
    expect(enSummary.message).toContain('*Inquiry Details:*')
    expect(enSummary.message).toContain('- Company / Project: Acme Corp')
  })

  it('validates reservation intake (guestCount >= 1) and emits localized id/en Zod errors and WhatsApp summary', () => {
    const invalidId = parseTransactionIntake(
      'reservation',
      { checkInOrDate: '', customerName: '', guestCount: 0 },
      'id',
    )
    expect(invalidId.success).toBe(false)
    if (invalidId.success) throw new Error('Expected failure')
    const idMsgs = invalidId.error.issues.map(i => i.message)
    expect(idMsgs).toContain('Nama pemesan wajib diisi')
    expect(idMsgs).toContain('Tanggal reservasi atau check-in wajib diisi')
    expect(idMsgs).toContain('Jumlah tamu minimal 1 orang')

    const invalidEn = parseTransactionIntake(
      'reservation',
      { checkInOrDate: '', customerName: '', guestCount: '0' },
      'en',
    )
    expect(invalidEn.success).toBe(false)
    if (invalidEn.success) throw new Error('Expected failure')
    const enMsgs = invalidEn.error.issues.map(i => i.message)
    expect(enMsgs).toContain('Customer name is required')
    expect(enMsgs).toContain('Check-in or reservation date is required')
    expect(enMsgs).toContain('Guest count must be at least 1')
    const validEn = parseTransactionIntake(
      'reservation',
      {
        checkInOrDate: '2026-12-20',
        customerName: 'Daniel',
        guestCount: '4',
        notes: 'Window table',
      },
      'en',
    )
    expect(validEn.success).toBe(true)
    if (!validEn.success) throw new Error('Expected reservation valid')

    const enSummary = buildOrderSummary({
      cartItems: sampleItems,
      fulfillment: validEn.data,
      locale: 'en',
      tenant,
    })
    expect(enSummary.message).toContain(
      'Hello Glow Studio Jakarta, I would like to make a reservation:',
    )
    expect(enSummary.message).toContain('*Reservation Details:*')
    expect(enSummary.message).toContain('- Check-in / Date: 2026-12-20')
    expect(enSummary.message).toContain('- Guests: 4')
    expect(enSummary.message).toContain('- Notes: Window table')

    const idSummary = buildOrderSummary({
      cartItems: sampleItems,
      locale: 'id',
      tenant,
      fulfillment: {
        checkInOrDate: '2026-12-20',
        customerName: 'Daniel',
        guestCount: 4,
        intent: 'reservation',
      },
    })
    expect(idSummary.message).toContain('Halo Glow Studio Jakarta, saya ingin melakukan reservasi:')
    expect(idSummary.message).toContain('*Detail Reservasi:*')
    expect(idSummary.message).toContain('- Tanggal / Check-in: 2026-12-20')
    expect(idSummary.message).toContain('- Jumlah Tamu: 4')
  })
})
