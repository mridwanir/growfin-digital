export interface StorefrontHeroLabels {
  closed: string
  defaultTitle: string
  defaultWhatsAppGreeting: string
  openNow: string
  primaryButtonText: string
  whatsappButtonText: string
}

export interface StorefrontCatalogLabels {
  add: string
  allCategory: string
  chooseOptions: string
  clearSearch: string
  defaultTitle: string
  emptyAction: string
  emptyDescription: string
  emptyTitle: string
  searchPlaceholder: string
}

export interface StorefrontGalleryLabels {
  badge: string
  defaultCaption: string
  defaultDescription: string
  defaultTitle: string
  photoAlt: string
}

export interface StorefrontReviewsLabels {
  badge: string
  defaultCustomerName: string
  defaultDescription: string
  defaultTitle: string
  googleMapsLink: string
}

export interface StorefrontOperatingHoursLabels {
  badge: string
  closed: string
  closedDay: string
  defaultDescription: string
  defaultTitle: string
  fullAddressLabel: string
  locationContactTitle: string
  openInGoogleMaps: string
  openNow: string
  phoneLabel: string
  timezoneLabel: string
  weekdays: readonly [string, string, string, string, string, string, string]
  weeklyScheduleTitle: string
}

export interface StorefrontFooterLabels {
  contactTitle: string
  copyright: string
  defaultTitle: string
  directionsLink: string
  navigation: {
    catalog: string
    gallery: string
    home: string
    operatingHours: string
    reviews: string
  }
  navigationTitle: string
  poweredBy: string
}

export interface StorefrontWatermarkLabels {
  asideLabel: string
  createFreeCta: string
  linkLabel: string
  madeWith: string
}

export interface StorefrontExpiredLabels {
  dashboardCta: string
  description: string
  fallbackBusinessName: string
  footerBrand: string
  heading: string
  supportCta: string
  supportWhatsAppGreeting: string
}

export interface StorefrontCartLabels {
  checkoutButton: string
  closeButtonLabel: string
  customerNameLabel: string
  customerNamePlaceholder: string
  decreaseQuantityLabel: string
  deliveryAddressLabel: string
  deliveryAddressPlaceholder: string
  emptyCta: string
  emptyDescription: string
  emptyTitle: string
  fulfillmentModeLabel: string
  increaseQuantityLabel: string
  modes: {
    DELIVERY: string
    DINE_IN: string
    PICKUP: string
    TAKEAWAY: string
  }
  optionalBadge: string
  orderTotalLabel: string
  pickupPreferencesLabel: string
  pickupPreferencesPlaceholder: string
  removeItemLabel: string
  tableNumberLabel: string
  tableNumberPlaceholder: string
  title: string
}

export interface StorefrontCustomizationLabels {
  addToCart: string
  addonsOptional: string
  closeButtonLabel: string
  decreaseQuantityLabel: string
  galleryAlt: string
  increaseQuantityLabel: string
  notesOptional: string
  notesPlaceholder: string
  subtotal: string
}

export interface StorefrontMobileCartBarLabels {
  ariaLabel: string
  itemCount: string
  viewCart: string
}

export interface StorefrontChromeLabels {
  cart: StorefrontCartLabels
  catalog: StorefrontCatalogLabels
  customization: StorefrontCustomizationLabels
  expired: StorefrontExpiredLabels
  footer: StorefrontFooterLabels
  gallery: StorefrontGalleryLabels
  hero: StorefrontHeroLabels
  mobileCartBar: StorefrontMobileCartBarLabels
  operatingHours: StorefrontOperatingHoursLabels
  reviews: StorefrontReviewsLabels
  watermark: StorefrontWatermarkLabels
}

export function formatChromeTemplate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  )
}

export const DEFAULT_HERO_LABELS: StorefrontHeroLabels = {
  closed: 'Sedang Tutup',
  defaultTitle: 'Storefront',
  defaultWhatsAppGreeting: 'Halo {name}, saya tertarik dengan produk Anda.',
  openNow: 'Buka Sekarang',
  primaryButtonText: 'Lihat Produk & Menu',
  whatsappButtonText: 'WhatsApp',
}

export const DEFAULT_CATALOG_LABELS: StorefrontCatalogLabels = {
  add: 'Tambah',
  allCategory: 'Semua',
  chooseOptions: 'Pilih Opsi',
  clearSearch: 'Hapus pencarian',
  defaultTitle: 'Katalog Produk',
  emptyAction: 'Reset Filter',
  emptyDescription: 'Tidak ada produk yang sesuai dengan filter atau kata kunci pencarian Anda.',
  emptyTitle: 'Produk Tidak Ditemukan',
  searchPlaceholder: 'Cari produk...',
}

export const DEFAULT_GALLERY_LABELS: StorefrontGalleryLabels = {
  badge: 'Dokumentasi & Suasana',
  defaultCaption: 'Dokumentasi suasana {index}',
  defaultDescription: 'Suasana dan dokumentasi terbaik dari tempat kami.',
  defaultTitle: 'Galeri Foto',
  photoAlt: 'Foto galeri {index}',
}

export const DEFAULT_REVIEWS_LABELS: StorefrontReviewsLabels = {
  badge: 'Testimoni & Pengalaman',
  defaultCustomerName: 'Pelanggan',
  defaultDescription: 'Lihat kepuasan dan testimoni nyata dari para pelanggan setia kami.',
  defaultTitle: 'Ulasan Pelanggan',
  googleMapsLink: 'Ulasan Google Maps',
}

export const DEFAULT_OPERATING_HOURS_LABELS: StorefrontOperatingHoursLabels = {
  badge: 'Waktu Operasional',
  closed: 'Sedang Tutup',
  closedDay: 'Tutup',
  defaultDescription: 'Kunjungi kami langsung atau hubungi kami pada jam operasional di bawah ini.',
  defaultTitle: 'Jam Operasional & Lokasi',
  fullAddressLabel: 'Alamat Lengkap',
  locationContactTitle: 'Lokasi & Kontak',
  openInGoogleMaps: 'Buka di Google Maps',
  openNow: 'Buka Sekarang',
  phoneLabel: 'Nomor Telepon',
  timezoneLabel: 'Waktu Indonesia Barat (WIB)',
  weekdays: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'],
  weeklyScheduleTitle: 'Jadwal Mingguan',
}

export const DEFAULT_FOOTER_LABELS: StorefrontFooterLabels = {
  contactTitle: 'Alamat & Kontak',
  copyright: '© {year} {name}. All rights reserved.',
  defaultTitle: 'Storefront',
  directionsLink: 'Petunjuk Arah Google Maps',
  navigationTitle: 'Navigasi Halaman',
  poweredBy: 'Powered by MeracikWeb',
  navigation: {
    catalog: 'Katalog & Menu',
    gallery: 'Galeri Foto',
    home: 'Beranda',
    operatingHours: 'Jam Operasional',
    reviews: 'Ulasan Pelanggan',
  },
}

export const DEFAULT_WATERMARK_LABELS: StorefrontWatermarkLabels = {
  asideLabel: 'Watermark MeracikWeb',
  createFreeCta: 'Buat Web Gratis',
  linkLabel: 'Website UMKM oleh MeracikWeb — Buat Web Gratis',
  madeWith: 'Website UMKM oleh',
}

export const DEFAULT_EXPIRED_LABELS: StorefrontExpiredLabels = {
  dashboardCta: 'Masuk ke Dashboard MeracikWeb',
  fallbackBusinessName: 'Bisnis Ini',
  footerBrand: 'MeracikWeb Platform UMKM',
  heading: 'Masa Pembaruan Layanan',
  supportCta: 'Bantuan Layanan (WhatsApp)',
  description:
    'Website {businessName} sedang dalam masa pembaruan layanan. Jika Anda adalah pemilik bisnis ini, silakan masuk ke Dashboard MeracikWeb untuk memperpanjang masa aktif.',
  supportWhatsAppGreeting:
    'Halo MeracikWeb, saya ingin bertanya tentang perpanjangan website {businessName}',
}

export const DEFAULT_CART_LABELS: StorefrontCartLabels = {
  checkoutButton: 'Pesan via WhatsApp',
  closeButtonLabel: 'Tutup keranjang belanja',
  customerNameLabel: 'Nama Pemesan',
  customerNamePlaceholder: 'Nama Anda',
  decreaseQuantityLabel: 'Kurangi kuantitas',
  deliveryAddressLabel: 'Alamat Pengiriman',
  deliveryAddressPlaceholder: 'Alamat pengiriman lengkap',
  emptyCta: 'Mulai Belanja',
  emptyTitle: 'Keranjang Belanja Kosong',
  fulfillmentModeLabel: 'Metode Pemesanan',
  increaseQuantityLabel: 'Tambah kuantitas',
  optionalBadge: '(opsional)',
  orderTotalLabel: 'Total Pesanan',
  pickupPreferencesLabel: 'Preferensi Pengambilan',
  pickupPreferencesPlaceholder: 'Contoh: Diambil jam 14.00, tanpa sedotan',
  removeItemLabel: 'Hapus item',
  tableNumberLabel: 'Nomor Meja',
  tableNumberPlaceholder: 'Contoh: Meja 12',
  title: 'Keranjang Belanja',
  emptyDescription:
    'Belum ada produk di keranjang Anda. Jelajahi menu dan tambahkan item favorit Anda!',
  modes: {
    DELIVERY: 'Delivery',
    DINE_IN: 'Dine In',
    PICKUP: 'Pickup',
    TAKEAWAY: 'Takeaway',
  },
}

export const DEFAULT_CUSTOMIZATION_LABELS: StorefrontCustomizationLabels = {
  addonsOptional: 'Tambahan (Opsional)',
  addToCart: 'Tambahkan ke Keranjang',
  closeButtonLabel: 'Tutup dialog kustomisasi',
  decreaseQuantityLabel: 'Kurangi jumlah',
  galleryAlt: '{productName} gallery',
  increaseQuantityLabel: 'Tambah jumlah',
  notesOptional: 'Catatan Khusus (Opsional)',
  notesPlaceholder: 'Contoh: Kurangi gula, sedikit es batu...',
  subtotal: 'Subtotal',
}

export const DEFAULT_MOBILE_CART_BAR_LABELS: StorefrontMobileCartBarLabels = {
  ariaLabel: 'Buka keranjang belanja, {count} produk, total {total}',
  itemCount: '{count} produk',
  viewCart: 'Lihat Keranjang',
}
