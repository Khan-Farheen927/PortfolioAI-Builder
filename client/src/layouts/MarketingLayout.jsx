import { Outlet } from 'react-router-dom';
import Navbar from '../components/marketing/Navbar.jsx';
import Footer from '../components/marketing/Footer.jsx';
import GlobalAlexaAssistant from '../components/alexa/GlobalAlexaAssistant.jsx';

export default function MarketingLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <GlobalAlexaAssistant />
    </div>
  );
}
