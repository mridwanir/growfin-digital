import type { ReactElement } from 'react'

import { render } from 'react-email'

/**
 * Renders a `react-email` template element into a compact HTML string in Node.
 */
export async function renderEmailHtml(element: ReactElement): Promise<string> {
  return render(element)
}
