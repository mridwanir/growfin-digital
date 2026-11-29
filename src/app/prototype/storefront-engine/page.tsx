import { Suspense } from 'react'

import { PrototypeWorkbench } from './prototype-workbench'

// Throwaway UI prototype route (Ticket #57): three structurally distinct Roast Craft variants
// switchable via ?variant=A|B|C on /prototype/storefront-engine.
export default function StorefrontEnginePrototypePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FB] text-sm font-medium text-[#51565D]">
          Loading Storefront Engine Prototype...
        </div>
      }
    >
      <PrototypeWorkbench />
    </Suspense>
  )
}
