import { Navigate, Route, Routes } from 'react-router'
import { Analytics } from './components/Analytics'
import { ADMIN_URL } from './lib/siteInfo'
import { PublicLayout } from './components/PublicLayout'
import { Home } from './pages/Home'
import { About } from './pages/About'
import { Services } from './pages/Services'
import { Projects } from './pages/Projects'
import { ProjectDetail } from './pages/ProjectDetail'
import { Blog } from './pages/Blog'
import { BlogPost } from './pages/BlogPost'
import { Contact } from './pages/Contact'
import { TestimonialSubmission } from './pages/TestimonialSubmission'
import { NotFound } from './pages/NotFound'
import { AdminLayout } from './admin/AdminLayout'
import { AdminTheme } from './admin/AdminTheme'
import { RequireAuth } from './admin/RequireAuth'
import { Login } from './admin/pages/Login'
import { Dashboard } from './admin/pages/Dashboard'
import { AdminProjects } from './admin/pages/Projects'
import { AdminCompanies } from './admin/pages/Companies'
import { AdminTestimonials } from './admin/pages/Testimonials'
import { AdminQuotes } from './admin/pages/Quotes'
import { AdminInvoices } from './admin/pages/Invoices'
import { AdminReceipts } from './admin/pages/Receipts'
import { AdminExpenses } from './admin/pages/Expenses'
import { AdminReports } from './admin/pages/Reports'
import { AdminAgreements } from './admin/pages/Agreements'
import { AdminStaff } from './admin/pages/Staff'
import { AdminCustomers } from './admin/pages/Customers'
import { AdminSettings } from './admin/pages/Settings'
import { AdminWork } from './admin/pages/Work'

const ADMIN_HOSTNAME = new URL(ADMIN_URL).hostname
const isAdminHost = typeof window !== 'undefined' && window.location.hostname === ADMIN_HOSTNAME

const adminRoutes = (
  <Route element={<AdminTheme />}>
    <Route path="admin/login" element={<Login />} />
    <Route
      path="admin"
      element={
        <RequireAuth>
          <AdminLayout />
        </RequireAuth>
      }
    >
      <Route index element={<Dashboard />} />
      <Route path="projects" element={<AdminProjects />} />
      <Route path="companies" element={<AdminCompanies />} />
      <Route path="testimonials" element={<AdminTestimonials />} />
      <Route path="quotes" element={<AdminQuotes />} />
      <Route path="invoices" element={<AdminInvoices />} />
      <Route path="receipts" element={<AdminReceipts />} />
      <Route path="expenses" element={<AdminExpenses />} />
      <Route path="reports" element={<AdminReports />} />
      <Route path="agreements" element={<AdminAgreements />} />
      <Route path="staff" element={<AdminStaff />} />
      <Route path="customers" element={<AdminCustomers />} />
      <Route path="settings" element={<AdminSettings />} />
      <Route path="work" element={<AdminWork />} />
    </Route>
  </Route>
)

function App() {
  return (
    <>
      <Routes>
        {isAdminHost ? (
          <>
            {adminRoutes}
            <Route index element={<Navigate to="/admin" replace />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </>
        ) : (
          <>
            <Route element={<PublicLayout />}>
              <Route index element={<Home />} />
              <Route path="about" element={<About />} />
              <Route path="services" element={<Services />} />
              <Route path="projects" element={<Projects />} />
              <Route path="projects/:projectId" element={<ProjectDetail />} />
              <Route path="blog" element={<Blog />} />
              <Route path="blog/:slug" element={<BlogPost />} />
              <Route path="contact" element={<Contact />} />
              <Route path="testimonial/:token" element={<TestimonialSubmission />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </>
        )}
      </Routes>
      <Analytics />
    </>
  )
}

export default App
