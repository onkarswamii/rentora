import { lazy, Suspense, type ComponentType } from 'react'
import { useEffect } from 'react'
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './components/ui/Toast'
import { Navbar } from './components/layout/Navbar'
import { Footer } from './components/layout/Footer'
import { RequireAuth, GuestOnly } from './components/layout/Guards'
import { Spinner } from './components/ui'
import { ApiError } from './lib/api'
import Home from './pages/Home'

// Route-level code splitting.
const named = <T extends Record<string, ComponentType<any>>>(loader: () => Promise<T>, name: keyof T) =>
  lazy(() => loader().then((m) => ({ default: m[name] as ComponentType<any> })))

const auth = () => import('./pages/Auth')
const Login = named(auth, 'Login')
const Register = named(auth, 'Register')
const ForgotPassword = named(auth, 'ForgotPassword')
const ResetPassword = named(auth, 'ResetPassword')
const VerifyEmail = named(auth, 'VerifyEmail')

const StudentDashboard = lazy(() => import('./pages/student/Dashboard'))
const ProfileEdit = lazy(() => import('./pages/student/ProfileEdit'))
const StudentView = lazy(() => import('./pages/student/StudentView'))
const Roommates = lazy(() => import('./pages/student/Roommates'))
const Connections = lazy(() => import('./pages/student/Connections'))
const Saved = lazy(() => import('./pages/student/Saved'))
const Verification = lazy(() => import('./pages/student/Verification'))
const Properties = lazy(() => import('./pages/Properties'))
const PropertyDetail = lazy(() => import('./pages/PropertyDetail'))
const Messages = lazy(() => import('./pages/Messages'))
const account = () => import('./pages/Account')
const Notifications = named(account, 'Notifications')
const Settings = named(account, 'Settings')

const OwnerDashboard = lazy(() => import('./pages/owner/OwnerDashboard'))
const OwnerProperties = lazy(() => import('./pages/owner/OwnerProperties'))
const PropertyForm = lazy(() => import('./pages/owner/PropertyForm'))
const OwnerProfile = lazy(() => import('./pages/owner/OwnerProfile'))

const admin = () => import('./pages/admin/Admin')
const AdminLayout = named(admin, 'AdminLayout')
const AdminOverview = named(admin, 'AdminOverview')
const AdminUsers = named(admin, 'AdminUsers')
const AdminUserDetail = named(admin, 'AdminUserDetail')
const AdminListings = named(admin, 'AdminListings')
const AdminVerifications = named(admin, 'AdminVerifications')
const AdminReports = named(admin, 'AdminReports')
const AdminContact = named(admin, 'AdminContact')
const AdminAudit = named(admin, 'AdminAudit')

const info = () => import('./pages/info/Info')
const About = named(info, 'About')
const HowItWorks = named(info, 'HowItWorks')
const Contact = named(info, 'Contact')
const FAQ = named(info, 'FAQ')
const Pricing = named(info, 'Pricing')
const NotFound = named(info, 'NotFound')
const legal = () => import('./pages/info/Legal')
const Privacy = named(legal, 'Privacy')
const Terms = named(legal, 'Terms')
const Community = named(legal, 'Community')
const Safety = named(legal, 'Safety')

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
})

function Shell() {
  const loc = useLocation()
  useEffect(() => {
    if (!loc.hash) window.scrollTo(0, 0)
  }, [loc.pathname, loc.hash])
  const bare = loc.pathname.startsWith('/messages')
  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main id="main" className="flex flex-1 flex-col">
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      </main>
      {!bare && <Footer />}
    </div>
  )
}

const S = RequireAuth

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<Home />} />
                <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
                <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
                <Route path="forgot-password" element={<ForgotPassword />} />
                <Route path="reset-password" element={<ResetPassword />} />
                <Route path="verify-email" element={<VerifyEmail />} />

                <Route path="roommates" element={<Roommates />} />
                <Route path="properties" element={<Properties />} />
                <Route path="properties/:id" element={<PropertyDetail />} />

                <Route path="dashboard" element={<S roles={['STUDENT']}><StudentDashboard /></S>} />
                <Route path="profile" element={<S roles={['STUDENT']}><ProfileEdit /></S>} />
                <Route path="students/:id" element={<S roles={['STUDENT', 'ADMIN']}><StudentView /></S>} />
                <Route path="connections" element={<S roles={['STUDENT']}><Connections /></S>} />
                <Route path="saved" element={<S roles={['STUDENT']}><Saved /></S>} />
                <Route path="verification" element={<S roles={['STUDENT']}><Verification /></S>} />
                <Route path="messages" element={<S roles={['STUDENT', 'OWNER']}><Messages /></S>} />
                <Route path="messages/:id" element={<S roles={['STUDENT', 'OWNER']}><Messages /></S>} />
                <Route path="notifications" element={<S><Notifications /></S>} />
                <Route path="settings" element={<S><Settings /></S>} />

                <Route path="owner" element={<S roles={['OWNER']}><OwnerDashboard /></S>} />
                <Route path="owner/properties" element={<S roles={['OWNER']}><OwnerProperties /></S>} />
                <Route path="owner/properties/new" element={<S roles={['OWNER']}><PropertyForm /></S>} />
                <Route path="owner/properties/:id/edit" element={<S roles={['OWNER']}><PropertyForm /></S>} />
                <Route path="owner/profile" element={<S roles={['OWNER']}><OwnerProfile /></S>} />

                <Route path="admin" element={<S roles={['ADMIN']}><AdminLayout /></S>}>
                  <Route index element={<AdminOverview />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="users/:id" element={<AdminUserDetail />} />
                  <Route path="listings" element={<AdminListings />} />
                  <Route path="verifications" element={<AdminVerifications />} />
                  <Route path="reports" element={<AdminReports />} />
                  <Route path="contact" element={<AdminContact />} />
                  <Route path="audit" element={<AdminAudit />} />
                </Route>

                <Route path="about" element={<About />} />
                <Route path="how-it-works" element={<HowItWorks />} />
                <Route path="contact" element={<Contact />} />
                <Route path="faq" element={<FAQ />} />
                <Route path="pricing" element={<Pricing />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="terms" element={<Terms />} />
                <Route path="community-guidelines" element={<Community />} />
                <Route path="safety" element={<Safety />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
