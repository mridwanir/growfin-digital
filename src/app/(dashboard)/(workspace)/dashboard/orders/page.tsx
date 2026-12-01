import { ComingSoonWorkspace } from '@/features/dashboard/server'

export default async function OrdersPage() {
  return await ComingSoonWorkspace({ workspace: 'orders' })
}
