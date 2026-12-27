import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import './index.css'
import AuthProvider from '@/components/AuthProvider'
import ProtectedRoute from '@/components/ProtectedRoute'
import ChannelsPage from '@/pages/ChannelsPage'
import CreateShopPage from '@/pages/CreateShopPage'
import FacebookConnectPage from '@/pages/FacebookConnectPage'
import HomePage from '@/pages/HomePage'
import InboxPage from '@/pages/InboxPage'
import LoginPage from '@/pages/LoginPage'
import SetPasswordPage from '@/pages/SetPasswordPage'
import TeamPage from '@/pages/TeamPage'

const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  {
    path: '/inbox',
    element: (
      <ProtectedRoute>
        <InboxPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/channels',
    element: (
      <ProtectedRoute>
        <ChannelsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/channels/facebook',
    element: (
      <ProtectedRoute>
        <FacebookConnectPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/team',
    element: (
      <ProtectedRoute>
        <TeamPage />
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
        <CreateShopPage />
      </ProtectedRoute>
    ),
  },
  { path: '*', element: <Navigate to="/inbox" replace /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
