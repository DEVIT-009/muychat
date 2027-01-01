import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration } from 'react-router'
import './index.css'
import AuthProvider from '@/components/AuthProvider'
import ProtectedRoute from '@/components/ProtectedRoute'
import RequirePlan from '@/components/RequirePlan'
import ChannelsPage from '@/pages/ChannelsPage'
import CheckoutPage from '@/pages/CheckoutPage'
import ContactPage from '@/pages/ContactPage'
import CreateShopPage from '@/pages/CreateShopPage'
import FacebookConnectPage from '@/pages/FacebookConnectPage'
import ForgotPasswordPage from '@/pages/ForgotPasswordPage'
import HomePage from '@/pages/HomePage'
import InboxPage from '@/pages/InboxPage'
import LoginPage from '@/pages/LoginPage'
import PlansPage from '@/pages/PlansPage'
import PrivacyPage from '@/pages/PrivacyPage'
import RegisterPage from '@/pages/RegisterPage'
import SetPasswordPage from '@/pages/SetPasswordPage'
import TeamPage from '@/pages/TeamPage'
import TermsPage from '@/pages/TermsPage'

const pages = [
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  {
    path: '/plans',
    element: (
      <ProtectedRoute>
        <PlansPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/checkout',
    element: (
      <ProtectedRoute>
        <CheckoutPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/inbox',
    element: (
      <ProtectedRoute>
        <RequirePlan>
          <InboxPage />
        </RequirePlan>
      </ProtectedRoute>
    ),
  },
  {
    path: '/channels',
    element: (
      <ProtectedRoute>
        <RequirePlan>
          <ChannelsPage />
        </RequirePlan>
      </ProtectedRoute>
    ),
  },
  {
    path: '/channels/facebook',
    element: (
      <ProtectedRoute>
        <RequirePlan>
          <FacebookConnectPage />
        </RequirePlan>
      </ProtectedRoute>
    ),
  },
  {
    path: '/team',
    element: (
      <ProtectedRoute>
        <RequirePlan>
          <TeamPage />
        </RequirePlan>
      </ProtectedRoute>
    ),
  },
  {
    path: '/set-password',
    element: (
      <ProtectedRoute>
        <SetPasswordPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/create-shop',
    element: (
      <ProtectedRoute>
        {/* The key makes the next page check the plan and shops again. */}
        <RequirePlan key="own" own>
          <CreateShopPage />
        </RequirePlan>
      </ProtectedRoute>
    ),
  },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/contact', element: <ContactPage /> },
  { path: '*', element: <Navigate to="/inbox" replace /> },
]

const router = createBrowserRouter([
  {
    // A new page opens at the top (or at its #part); "back" returns to where you were.
    element: (
      <>
        <Outlet />
        <ScrollRestoration />
      </>
    ),
    children: pages,
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
