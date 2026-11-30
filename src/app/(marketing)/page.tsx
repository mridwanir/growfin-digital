import { MeracikWordmark } from '@/components/brand'
import { Button } from '@/components/ui/button'

export default function Home() {
  return (
    <main className="bg-page text-body flex min-h-screen flex-col items-center justify-center p-8">
      <div className="flex w-full max-w-md flex-col gap-6 text-center">
        <div className="flex flex-col gap-2">
          <h1>
            <MeracikWordmark size="xl" />
          </h1>
          <p className="text-secondary text-sm">
            Platform SaaS & AI Generator UMKM Indonesia. Clean-slate Next.js 16 App Shell.
          </p>
        </div>
        <div className="flex justify-center gap-3">
          <Button variant="primary">Mulai Sekarang</Button>
          <Button variant="outline">Pelajari Fitur</Button>
        </div>
      </div>
    </main>
  )
}
