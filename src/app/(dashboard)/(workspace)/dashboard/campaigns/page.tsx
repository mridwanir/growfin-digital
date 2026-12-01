import { ComingSoonWorkspace } from '@/features/dashboard/server'

export default async function CampaignsPage() {
  return await ComingSoonWorkspace({ workspace: 'campaigns' })
}
