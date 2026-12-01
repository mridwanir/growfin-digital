import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import { BentoFeatures } from './bento-features'
import { ThemesMarquee } from './themes-marquee'

import '@/styles/globals.css'

describe('Marketing BentoFeatures', () => {
  it('renders English section header and all four asymmetric Bento cards with verified mockup dimensions', async () => {
    await render(<BentoFeatures labels={enMarketing.bento} />)

    const section = document.querySelector('#features')
    expect(section).not.toBeNull()

    await expect
      .element(
        page.getByRole('heading', {
          name: 'Run your storefront and catalog in one place.',
          level: 2,
        }),
      )
      .toBeVisible()

    await expect
      .element(
        page.getByText(
          'Manage your products, storefront design, and WhatsApp checkouts without plugins or spreadsheets.',
        ),
      )
      .toBeVisible()

    const expectedCards = [
      {
        alt: enMarketing.bento.cards.editor.imageAlt,
        height: '2032',
        spanClass: 'lg:col-span-7',
        src: '/images/marketing/mockups/bento-storefront-editor.png',
        title: 'Live storefront editor',
        width: '3840',
        description:
          'Edit sections, colors, and product order with an instant preview before you publish.',
      },
      {
        alt: enMarketing.bento.cards.googleMaps.imageAlt,
        height: '1036',
        spanClass: 'lg:col-span-5',
        src: '/images/marketing/mockups/bento-google-maps-import.png',
        title: 'Google Maps import',
        width: '960',
        description:
          'Paste a Google Maps link during onboarding to fill in your store name, address, and opening hours.',
      },
      {
        alt: enMarketing.bento.cards.pricingInventory.imageAlt,
        height: '1576',
        spanClass: 'lg:col-span-5',
        src: '/images/marketing/mockups/bento-product-pricing-inventory.png',
        title: 'Pricing, variants, and inventory',
        width: '1032',
        description:
          'Set prices, compare-at discounts, variant modifiers, and stock alerts for every product.',
      },
      {
        alt: enMarketing.bento.cards.whatsappAnalytics.imageAlt,
        height: '1954',
        spanClass: 'lg:col-span-7',
        src: '/images/marketing/mockups/bento-whatsapp-analytics.png',
        title: 'WhatsApp checkouts and analytics',
        width: '3200',
        description:
          'Send structured WhatsApp order summaries for orders, bookings, inquiries, and reservations with live funnel analytics.',
      },
    ]

    const articles = Array.from(document.querySelectorAll('#features article'))
    expect(articles).toHaveLength(4)

    for (const [index, card] of expectedCards.entries()) {
      await expect.element(page.getByRole('heading', { name: card.title, level: 3 })).toBeVisible()
      await expect.element(page.getByText(card.description)).toBeVisible()

      const article = articles[index]
      expect(article?.className).toContain(card.spanClass)

      const img = page.getByRole('img', { name: card.alt })
      await expect.element(img).toBeVisible()
      await expect.element(img).toHaveAttribute('src', card.src)
      await expect.element(img).toHaveAttribute('width', card.width)
      await expect.element(img).toHaveAttribute('height', card.height)
    }
  })

  it('renders Indonesian Bento copy including WhatsApp checkouts and analytics card', async () => {
    await render(<BentoFeatures labels={idMarketing.bento} />)
    await expect
      .element(
        page.getByRole('heading', {
          name: idMarketing.bento.headline,
          level: 2,
        }),
      )
      .toBeVisible()
    await expect
      .element(
        page.getByRole('heading', {
          name: idMarketing.bento.cards.whatsappAnalytics.title,
          level: 3,
        }),
      )
      .toBeVisible()
    await expect
      .element(page.getByText(idMarketing.bento.cards.whatsappAnalytics.description))
      .toBeVisible()
  })
})

describe('Marketing ThemesMarquee', () => {
  it('renders 8 unbadged theme cards in English without Live/Soon badges or third-party trademarks', async () => {
    await render(<ThemesMarquee labels={enMarketing.themes} />)

    const section = document.querySelector('#themes')
    expect(section).not.toBeNull()

    await expect
      .element(
        page.getByRole('heading', {
          name: 'A storefront theme for every kind of catalog.',
          level: 2,
        }),
      )
      .toBeVisible()
    await expect
      .element(
        page.getByText(
          'Pick a ready-made layout for your brand and switch anytime without losing your catalog, prices, or domain.',
        ),
      )
      .toBeVisible()

    const expectedThemes = [
      {
        description: 'Dark editorial coffee & roastery',
        src: '/images/marketing/themes/theme-roast-craft.png',
        title: 'Roast Craft',
      },
      {
        description: 'Fresh botanical & artisan catalog',
        src: '/images/marketing/themes/theme-botanical.png',
        title: 'Botanical Brew',
      },
      {
        description: 'Lookbook & studio storytelling',
        src: '/images/marketing/themes/theme-editorial.png',
        title: 'Warm Editorial',
      },
      {
        description: 'High-contrast treats & drinks',
        src: '/images/marketing/themes/theme-bright.png',
        title: 'Bright Retail',
      },
      {
        description: 'Image-first print & craft grid',
        src: '/images/marketing/themes/theme-gallery.png',
        title: 'Gallery Grid',
      },
      {
        description: 'Bold dark catalog & gear',
        src: '/images/marketing/themes/theme-kinetic.png',
        title: 'Dark Kinetic',
      },
      {
        description: 'Compact list for daily menus',
        src: '/images/marketing/themes/theme-pantry.png',
        title: 'Pantry List',
      },
      {
        description: 'Clean monochrome wholesale',
        src: '/images/marketing/themes/theme-minimal.png',
        title: 'Mono Minimal',
      },
    ]

    // Accessibility tree exposes each theme once (cloned track is aria-hidden + inert)
    for (const theme of expectedThemes) {
      const heading = page.getByRole('heading', { name: theme.title, level: 3 })
      expect(heading.elements()).toHaveLength(1)
      await expect.element(heading).toBeVisible()

      const desc = page.getByText(theme.description)
      expect(desc.elements()).toHaveLength(2)
      await expect.element(desc.first()).toBeVisible()
    }

    const primaryList = section?.querySelector('ul:not([aria-hidden="true"])')
    expect(primaryList?.querySelectorAll('li')).toHaveLength(8)

    const primaryImages = Array.from(primaryList?.querySelectorAll('img') ?? [])
    expect(primaryImages).toHaveLength(8)
    for (const [index, theme] of expectedThemes.entries()) {
      expect(primaryImages[index]?.getAttribute('src')).toBe(theme.src)
      expect(primaryImages[index]?.getAttribute('width')).toBe('684')
      expect(primaryImages[index]?.getAttribute('height')).toBe('854')
    }

    const clonedTrack = section?.querySelector('ul[aria-hidden="true"]')
    expect(clonedTrack).not.toBeNull()
    expect(clonedTrack?.hasAttribute('inert')).toBe(true)
    expect(clonedTrack?.className).toContain('motion-reduce:hidden')
    expect(clonedTrack?.querySelectorAll('li')).toHaveLength(8)

    // No Live or Soon badges, no 8 themes claim, no third-party trademarks
    const sectionText = section?.textContent ?? ''
    for (const forbidden of [
      'Live',
      'Soon',
      '8 themes',
      'Kopi Kenangan',
      'Janji Jiwa',
      'J.CO',
      'Erigo',
    ]) {
      expect(sectionText).not.toContain(forbidden)
    }
  })

  it('toggles pause/play state with aria-pressed and pauses marquee on toggle, hover, and focus-within', async () => {
    await render(<ThemesMarquee labels={enMarketing.themes} />)

    const toggleButton = page.getByRole('button', { name: 'Pause themes marquee' })
    await expect.element(toggleButton).toHaveAttribute('aria-pressed', 'false')

    const track = document.querySelector('#themes [data-marquee-track]') as HTMLElement | null
    expect(track).not.toBeNull()
    expect(track?.className).toContain('animate-marquee')
    expect(track?.className).toContain('motion-reduce:animate-none')
    expect(track?.className).toContain('group-hover:paused')
    expect(track?.className).toContain('group-focus-within:paused')
    expect(getComputedStyle(track!).animationPlayState).toBe('running')

    // Click pause toggle
    await userEvent.click(toggleButton)
    const playButton = page.getByRole('button', { name: 'Play themes marquee' })
    await expect.element(playButton).toHaveAttribute('aria-pressed', 'true')
    expect(getComputedStyle(track!).animationPlayState).toBe('paused')

    // Click play toggle to resume
    await userEvent.click(playButton)
    await expect
      .element(page.getByRole('button', { name: 'Pause themes marquee' }))
      .toHaveAttribute('aria-pressed', 'false')
    expect(getComputedStyle(track!).animationPlayState).toBe('running')

    // Focus viewport triggers :focus-within pause
    const viewport = document.querySelector('#themes [data-marquee-viewport]') as HTMLElement | null
    expect(viewport).not.toBeNull()
    expect(viewport?.className).toContain('motion-reduce:overflow-x-auto')
    expect(viewport?.className).toContain('motion-reduce:snap-x')
    expect(viewport?.className).toContain('motion-reduce:snap-mandatory')

    viewport!.focus()
    expect(getComputedStyle(track!).animationPlayState).toBe('paused')
    viewport!.blur()

    // Hover viewport triggers :hover pause
    await userEvent.hover(viewport!)
    expect(getComputedStyle(track!).animationPlayState).toBe('paused')
  })

  it('renders Indonesian themes copy and localized pause/play toggle', async () => {
    await render(<ThemesMarquee labels={idMarketing.themes} />)

    await expect
      .element(
        page.getByRole('heading', {
          name: idMarketing.themes.headline,
          level: 2,
        }),
      )
      .toBeVisible()

    const toggleButton = page.getByRole('button', { name: idMarketing.themes.pauseLabel })
    await expect.element(toggleButton).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(toggleButton)
    await expect
      .element(page.getByRole('button', { name: idMarketing.themes.playLabel }))
      .toHaveAttribute('aria-pressed', 'true')
  })
})
