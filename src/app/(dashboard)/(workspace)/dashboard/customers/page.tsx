import { ComingSoonWorkspace } from '@/features/dashboard/server'

export default async function CustomersPage() {
  return await ComingSoonWorkspace({ workspace: 'customers' })
}
