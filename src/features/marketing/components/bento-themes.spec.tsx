import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import { ThemesMarquee } from './themes-marquee'

import '@/styles/globals.css'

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
    await userEvent.hover(page.getByRole('heading', { name: enMarketing.themes.headline }))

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
