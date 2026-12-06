import type { auth } from '@/lib/auth/server'

import { inferOrgAdditionalFields, organizationClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({
  plugins: [
    organizationClient({
      schema: inferOrgAdditionalFields<typeof auth>(),
    }),
  ],
})

export async function listMerchantTenants() {
  if (typeof authClient.organization?.list !== 'function') {
    return []
  }
  const result = await authClient.organization.list()
  if (result?.error || !Array.isArray(result?.data)) {
    return []
  }
  return result.data
}

export async function hasMerchantTenants(): Promise<boolean> {
  const tenants = await listMerchantTenants()
  return tenants.length > 0
}
