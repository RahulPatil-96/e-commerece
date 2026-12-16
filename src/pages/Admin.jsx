import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, Package, ShoppingCart, Mail, Users, Palette, FolderTree, Ticket, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { isSuperAdminRole } from '@/lib/roles';
import AdminOverview from '@/components/admin/AdminOverview';
import ProductManager from '@/components/admin/ProductManager';
import OrdersManager from '@/components/admin/OrdersManager';
import InquiriesManager from '@/components/admin/InquiriesManager';
import UsersManager from '@/components/admin/UsersManager';
import CustomizationRulesManager from '@/components/admin/CustomizationRulesManager';
import CategoryManager from '@/components/admin/CategoryManager';
import SiteContentManager from '@/components/admin/SiteContentManager';
import CouponManager from '@/components/admin/CouponManager';
import PageMeta from '@/components/PageMeta';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'coupons', label: 'Coupons', icon: Ticket },
  { id: 'inquiries', label: 'B2B Inquiries', icon: Mail },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'customization', label: 'Customization', icon: Palette },
  { id: 'site-content', label: 'Banners & Content', icon: LayoutDashboard },
];

export default function Admin() {
  const [tab, setTab] = useState('overview');
  const { user } = useAuth();
  const superAdmin = isSuperAdminRole(user?.role);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-6">
      <PageMeta title="Admin Control Center" description="Manage Swipe4Gift products, orders, B2B inquiries, and site content." />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div>
          <p className="text-xs uppercase tracking-widest font-medium text-muted-foreground">
            {superAdmin ? 'Super Admin Governance' : 'Store Administration'}
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground mt-1">
            Operations Console
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Storefront
          </Link>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-secondary border border-border overflow-x-auto no-scrollbar">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-card text-foreground shadow-sm border border-border/70 font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <t.icon className={`w-3.5 h-3.5 ${active ? 'text-accent' : ''}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content Canvas */}
      <div className="pt-1">
        {tab === 'overview' && <AdminOverview onNavigate={setTab} />}
        {tab === 'products' && <ProductManager />}
        {tab === 'categories' && <CategoryManager />}
        {tab === 'orders' && <OrdersManager />}
        {tab === 'coupons' && <CouponManager />}
        {tab === 'inquiries' && <InquiriesManager />}
        {tab === 'users' && <UsersManager />}
        {tab === 'customization' && <CustomizationRulesManager />}
        {tab === 'site-content' && <SiteContentManager />}
      </div>
    </div>
  );
}
