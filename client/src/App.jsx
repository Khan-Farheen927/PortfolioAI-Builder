import { Route, Routes } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop.jsx';
import { AlexaProvider } from './context/AlexaContext.jsx';
import MarketingLayout from './layouts/MarketingLayout.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import ProtectedRoute from './components/dashboard/ProtectedRoute.jsx';
import AdminRoute from './components/admin/AdminRoute.jsx';

import Landing from './pages/Landing.jsx';
import FeaturesPage from './pages/FeaturesPage.jsx';
import TemplatesPage from './pages/TemplatesPage.jsx';
import TemplatePreviewPage from './pages/TemplatePreviewPage.jsx';
import Premium from './pages/Premium.jsx';
import Privacy from './pages/Privacy.jsx';
import Terms from './pages/Terms.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Builder from './pages/Builder.jsx';
import TemplatesWorkspace from './pages/TemplatesWorkspace.jsx';
import StartProject from './pages/StartProject.jsx';
import MyPortfolios from './pages/MyPortfolios.jsx';
import ProjectBuilder from './pages/ProjectBuilder.jsx';
import Editor from './pages/Editor.jsx';
import Analyzer from './pages/Analyzer.jsx';
import BlogStudio from './pages/BlogStudio.jsx';
import BlogEditor from './pages/BlogEditor.jsx';
import PublishSuccess from './pages/PublishSuccess.jsx';
import Settings from './pages/Settings.jsx';
import PublicPortfolio from './pages/PublicPortfolio.jsx';
import { PublicBlogList, PublicBlogPost } from './pages/PublicBlog.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminPortfolios from './pages/admin/AdminPortfolios.jsx';
import AdminSubscriptions from './pages/admin/AdminSubscriptions.jsx';
import AdminPayments from './pages/admin/AdminPayments.jsx';
import AdminTemplates from './pages/admin/AdminTemplates.jsx';
import AdminAiProjects from './pages/admin/AdminAiProjects.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <AlexaProvider>
      <ScrollToTop />
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/templates/preview/:id" element={<TemplatePreviewPage />} />
          <Route path="/templates/:id" element={<TemplatePreviewPage />} />
          <Route path="/premium" element={<Premium />} />
          <Route path="/pricing" element={<Premium />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/signup" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>

        {/* Public portfolio + blog render on their own, without app chrome. */}
        <Route path="/p/:slug" element={<PublicPortfolio />} />
        <Route path="/p/:slug/blog" element={<PublicBlogList />} />
        <Route path="/p/:slug/blog/:postSlug" element={<PublicBlogPost />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/dashboard/builder" element={<Builder />} />
            <Route path="/dashboard/project-builder" element={<ProjectBuilder />} />
            <Route path="/dashboard/create" element={<StartProject />} />
            <Route path="/dashboard/new" element={<StartProject />} />
            <Route path="/dashboard/templates" element={<TemplatesWorkspace />} />
            <Route path="/dashboard/portfolios" element={<MyPortfolios />} />
            <Route path="/dashboard/portfolio/:id/edit" element={<Editor />} />
            <Route path="/dashboard/portfolio/:id/analyze" element={<Analyzer />} />
            <Route path="/dashboard/analyzer" element={<Analyzer />} />
            <Route path="/dashboard/blog" element={<BlogStudio />} />
            <Route path="/dashboard/blog/:id" element={<BlogEditor />} />
            <Route path="/dashboard/publish/:id" element={<PublishSuccess />} />
            <Route path="/dashboard/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* Separate RBAC-protected Admin Console */}
        <Route element={<AdminRoute />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/portfolios" element={<AdminPortfolios />} />
            <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
            <Route path="/admin/payments" element={<AdminPayments />} />
            <Route path="/admin/templates" element={<AdminTemplates />} />
            <Route path="/admin/ai-projects" element={<AdminAiProjects />} />
            <Route path="/admin/settings" element={<AdminSettings />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </AlexaProvider>
  );
}
