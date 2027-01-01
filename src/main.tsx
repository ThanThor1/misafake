import '@fontsource-variable/inter'
import './index.css'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { CongMay } from './features/auth/CongMay'

const qc = new QueryClient({
  mutationCache: new MutationCache(),
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: (n, e) => n < 1 && !(e as { code?: string }).code } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={qc}><CongMay><App /></CongMay></QueryClientProvider></StrictMode>,
)
