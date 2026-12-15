import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import Breadcrumbs from './Breadcrumbs';
import GDPRBanner from './GDPRBanner';
import SmoothScroll from './SmoothScroll';
import PageTransition from './PageTransition';
import CorporateQuoteWidget from './CorporateQuoteWidget';

export default function Layout() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <SmoothScroll>
      <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-accent/20">
        <Navbar />
        <main className="flex-1">
          {!isHome && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
              <Breadcrumbs />
            </div>
          )}
          <PageTransition key={location.pathname}>
            <Outlet />
          </PageTransition>
        </main>
        <Footer />
        <GDPRBanner />
        <CorporateQuoteWidget />
      </div>
    </SmoothScroll>
  );
}
