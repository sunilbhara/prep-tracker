import { MessagesPage } from './pages/Messages'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './lib/auth'
import { ApplicationsPage } from './pages/Applications'
import { Login } from './pages/Login'
import { PrepPage } from './pages/Prep'
import { Progress } from './pages/Progress'
import { AutomationPage } from './pages/Automation'
import { CompaniesPage } from './pages/Companies'
import { Guide } from './pages/Guide'
import { More } from './pages/More'
import { PlanPage } from './pages/Plan'
import { ResumesPage } from './pages/Resumes'
import { Problems } from './pages/Problems'
import { Today } from './pages/Today'

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Today /> },
      { path: '/problems', element: <Problems /> },
      { path: '/prep', element: <PrepPage /> },
      { path: '/applications', element: <ApplicationsPage /> },
      { path: '/progress', element: <Progress /> },
      { path: '/messages', element: <MessagesPage /> },
      { path: '/companies', element: <CompaniesPage /> },
      { path: '/resumes', element: <ResumesPage /> },
      { path: '/plan', element: <PlanPage /> },
      { path: '/automation', element: <AutomationPage /> },
      { path: '/guide', element: <Guide /> },
      { path: '/more', element: <More /> },
    ],
  },
]

const router = createBrowserRouter(routes)
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
})

function Gate() {
  const { session, loading } = useAuth()
  if (loading) return null
  if (!session) return <Login />
  return <RouterProvider router={router} />
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* With "reduce motion" on, Framer drops transform/size animations everywhere; opacity fades stay. */}
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}
