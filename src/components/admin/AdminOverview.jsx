import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  Package,
  ShoppingCart,
  IndianRupee,
  Users,
  ArrowUpRight,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import WorldOrdersMap from '@/components/admin/WorldOrdersMap';

const STATUS_META = {
  pending: { label: 'Pending', bar: '#d97706', badge: 'bg-amber-500/10 text-amber-700 border-amber-500/20' },
  processing: { label: 'Processing', bar: '#2563eb', badge: 'bg-blue-500/10 text-blue-700 border-blue-500/20' },
  shipped: { label: 'Shipped', bar: '#7c3aed', badge: 'bg-purple-500/10 text-purple-700 border-purple-500/20' },
  delivered: { label: 'Delivered', bar: '#059669', badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' },
  cancelled: { label: 'Cancelled', bar: '#dc2626', badge: 'bg-rose-500/10 text-rose-700 border-rose-500/20' },
};

const PAYMENT_META = {
  paid: { label: 'Accepted', badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20', bar: '#059669' },
  pending: { label: 'COD Pending', badge: 'bg-amber-500/10 text-amber-700 border-amber-500/20', bar: '#d97706' },
  failed: { label: 'Failed', badge: 'bg-rose-500/10 text-rose-700 border-rose-500/20', bar: '#dc2626' },
  refunded: { label: 'Refunded', badge: 'bg-secondary text-muted-foreground border-border', bar: '#6b7280' },
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const formatInrCompact = (value) => {
  const num = Number(value || 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${num.toLocaleString('en-IN')}`;
};

function buildFallbackOverview(products = [], orders = [], inquiries = []) {
  const totalRevenue = orders
    .filter((o) => o.payment_status === 'paid')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);
  const paidOrders = orders.filter((o) => o.payment_status === 'paid').length;
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const totalStockUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const lowStockProducts = products.filter((p) => Number(p.stock || 0) <= 10).length;
  const outOfStockProducts = products.filter((p) => Number(p.stock || 0) <= 0).length;

  const dayMap = new Map();
  for (let i = 29; i >= 0; i -= 1) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const key = dt.toISOString().slice(0, 10);
    dayMap.set(key, { date: key, orders: 0, paidOrders: 0, revenue: 0, grossValue: 0 });
  }
  for (const o of orders) {
    const key = String(o.created_at || o.created_date || '').slice(0, 10);
    const bucket = dayMap.get(key);
    if (bucket) {
      bucket.orders += 1;
      bucket.grossValue += Number(o.total || 0);
      if (o.payment_status === 'paid') {
        bucket.paidOrders += 1;
        bucket.revenue += Number(o.total || 0);
      }
    }
  }

  const statusMap = new Map();
  const paymentMap = new Map();
  const locationMap = new Map();
  for (const o of orders) {
    const st = o.status || 'pending';
    statusMap.set(st, (statusMap.get(st) || 0) + 1);

    const ps = o.payment_status || 'pending';
    const pEntry = paymentMap.get(ps) || { payment_status: ps, count: 0, amount: 0 };
    pEntry.count += 1;
    pEntry.amount += Number(o.total || 0);
    paymentMap.set(ps, pEntry);

    const city = String(o.city || '').trim() || 'Unknown';
    const state = String(o.state || '').trim();
    const locKey = `${city.toLowerCase()}|${state.toLowerCase()}`;
    const lEntry = locationMap.get(locKey) || { city, state, orderCount: 0, paidCount: 0, revenue: 0 };
    lEntry.orderCount += 1;
    if (o.payment_status === 'paid') lEntry.paidCount += 1;
    lEntry.revenue += Number(o.total || 0);
    locationMap.set(locKey, lEntry);
  }

  const catMap = new Map();
  for (const p of products) {
    const cat = String(p.category || '').trim() || 'Uncategorized';
    const cEntry = catMap.get(cat) || { category: cat, skuCount: 0, totalStock: 0, lowStockSkus: 0 };
    cEntry.skuCount += 1;
    cEntry.totalStock += Number(p.stock || 0);
    if (Number(p.stock || 0) <= 20) cEntry.lowStockSkus += 1;
    catMap.set(cat, cEntry);
  }

  return {
    totalRevenue,
    totalOrders: orders.length,
    paidOrders,
    totalUsers: 0,
    totalProducts: products.length,
    totalStockUnits,
    pendingOrders,
    lowStockProducts,
    outOfStockProducts,
    newInquiries: inquiries.length,
    recentOrders: orders.slice(0, 8),
    topProducts: [],
    ordersByDay: Array.from(dayMap.values()),
    ordersByStatus: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    paymentBreakdown: Array.from(paymentMap.values()),
    stockByCategory: Array.from(catMap.values()).sort((a, b) => b.totalStock - a.totalStock),
    lowStockItems: [...products].sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0)).slice(0, 10),
    ordersByLocation: Array.from(locationMap.values()).sort((a, b) => b.orderCount - a.orderCount),
  };
}

function ChartTooltipBox({ active, payload, label, mode }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="bg-card border border-border rounded-lg px-3 py-2 shadow-md text-xs space-y-1">
      {mode === 'daily' && (
        <>
          <p className="font-semibold text-foreground">{formatShortDate(label)}</p>
          <p className="text-muted-foreground tabular-nums">
            Orders: <span className="font-semibold text-foreground">{row.orders}</span> ({row.paidOrders} paid)
          </p>
          <p className="text-muted-foreground tabular-nums">
            Accepted Revenue: <span className="font-semibold text-foreground">₹{Number(row.revenue || 0).toLocaleString('en-IN')}</span>
          </p>
          <p className="text-muted-foreground tabular-nums">
            Gross Order Value: <span className="font-semibold text-foreground">₹{Number(row.grossValue || 0).toLocaleString('en-IN')}</span>
          </p>
        </>
      )}
      {mode === 'category' && (
        <>
          <p className="font-semibold text-foreground">{row.category}</p>
          <p className="text-muted-foreground tabular-nums">
            Total Stock: <span className="font-semibold text-foreground">{Number(row.totalStock || 0).toLocaleString('en-IN')} units</span>
          </p>
          <p className="text-muted-foreground tabular-nums">
            SKUs: <span className="font-semibold text-foreground">{row.skuCount}</span> ({row.lowStockSkus} low stock)
          </p>
        </>
      )}
      {mode === 'sku' && (
        <>
          <p className="font-semibold text-foreground max-w-[220px] truncate">{row.name}</p>
          <p className="text-muted-foreground tabular-nums">
            Remaining: <span className="font-semibold text-foreground">{row.stock} units</span>
          </p>
          <p className="text-muted-foreground">Category: {row.category || 'General'}</p>
        </>
      )}
    </div>
  );
}

export default function AdminOverview({ onNavigate }) {
  const [overview, setOverview] = useState(/** @type {any} */ (null));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [rangeDays, setRangeDays] = useState(/** @type {7 | 14 | 30} */ (14));

  const loadData = useCallback(async (isRefresh = false) => {
    setLoadError('');
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await apiClient.reports.overview();
      setOverview(data);
    } catch {
      try {
        const [products, orders, inquiries] = await Promise.all([
          apiClient.entities.Product.list('-created_date', 200),
          apiClient.entities.Order.list('-created_date', 200),
          apiClient.entities.B2BInquiry.filter({ status: 'new' }),
        ]);
        setOverview(buildFallbackOverview(products, orders, inquiries));
      } catch (error) {
        console.error('Failed to load admin overview data:', error);
        setLoadError('Dashboard data could not be loaded. Check the connection and try again.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const dailySeries = useMemo(() => {
    const all = Array.isArray(overview?.ordersByDay) ? overview.ordersByDay : [];
    return all.slice(-rangeDays).map((d) => ({
      ...d,
      label: formatShortDate(d.date),
    }));
  }, [overview, rangeDays]);

  const statusList = useMemo(() => {
    const raw = Array.isArray(overview?.ordersByStatus) ? overview.ordersByStatus : [];
    const map = new Map(raw.map((r) => [String(r.status || '').toLowerCase(), Number(r.count || 0)]));
    return Object.entries(STATUS_META).map(([key, meta]) => ({
      key,
      label: meta.label,
      bar: meta.bar,
      count: map.get(key) || 0,
    }));
  }, [overview]);

  const paymentList = useMemo(() => {
    const raw = Array.isArray(overview?.paymentBreakdown) ? overview.paymentBreakdown : [];
    const map = new Map(
      raw.map((r) => [
        String(r.payment_status || 'pending').toLowerCase(),
        { count: Number(r.count || 0), amount: Number(r.amount || 0) },
      ])
    );
    return ['paid', 'pending', 'failed', 'refunded'].map((key) => {
      const val = map.get(key) || { count: 0, amount: 0 };
      const meta = PAYMENT_META[key];
      return {
        key,
        label: meta.label,
        bar: meta.bar,
        badge: meta.badge,
        count: val.count,
        amount: val.amount,
      };
    });
  }, [overview]);

  const lowStockChartData = useMemo(() => {
    const items = Array.isArray(overview?.lowStockItems) ? overview.lowStockItems : [];
    return items.slice(0, 7).map((item) => ({
      ...item,
      shortName: item.name.length > 22 ? `${item.name.slice(0, 21)}…` : item.name,
    }));
  }, [overview]);

  if ((loading || refreshing) && !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 bg-secondary animate-pulse rounded-xl border border-border" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 h-80 bg-secondary animate-pulse rounded-xl border border-border" />
          <div className="lg:col-span-5 h-80 bg-secondary animate-pulse rounded-xl border border-border" />
        </div>
        <div className="h-80 bg-secondary animate-pulse rounded-xl border border-border" />
      </div>
    );
  }

  if (!overview) {
    return (
      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
        <h2 className="mt-3 text-sm font-semibold text-foreground">Overview unavailable</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {loadError || 'Dashboard data could not be loaded. Check the connection and try again.'}
        </p>
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Retrying…' : 'Try again'}
        </button>
      </div>
    );
  }

  const totalOrdersCount = Math.max(1, Number(overview.totalOrders || 0));

  const kpis = [
    {
      label: 'Accepted Revenue',
      value: `₹${Number(overview.totalRevenue || 0).toLocaleString('en-IN')}`,
      sub: `${overview.paidOrders || 0} of ${overview.totalOrders || 0} orders paid`,
      icon: IndianRupee,
      tab: 'orders',
    },
    {
      label: 'Total Orders',
      value: Number(overview.totalOrders || 0).toLocaleString('en-IN'),
      sub: `${overview.pendingOrders || 0} pending fulfillment`,
      icon: ShoppingCart,
      tab: 'orders',
    },
    {
      label: 'Inventory Units',
      value: Number(overview.totalStockUnits || 0).toLocaleString('en-IN'),
      sub: `${overview.lowStockProducts || 0} low stock · ${overview.outOfStockProducts || 0} out of stock`,
      icon: Package,
      tab: 'products',
      warn: Number(overview.lowStockProducts || 0) > 0 || Number(overview.outOfStockProducts || 0) > 0,
    },
    {
      label: 'Accounts & B2B',
      value: Number(overview.totalUsers || 0).toLocaleString('en-IN'),
      sub: `${overview.newInquiries || 0} open B2B inquiries`,
      icon: Users,
      tab: 'inquiries',
    },
  ];

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">{loadError} Showing the last available data.</p>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex shrink-0 items-center gap-2 self-start rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Retry
          </button>
        </div>
      )}
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground font-body">Operations & Analytics</h2>
          <p className="text-xs text-muted-foreground">Live order volume, inventory health, and regional demand</p>
        </div>
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-medium text-foreground transition-colors self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh Metrics'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.tab)}
            className="text-left bg-card border border-border rounded-xl p-5 hover:border-accent/70 transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">{kpi.label}</span>
              <div className="flex items-center gap-1.5">
                <kpi.icon className="w-4 h-4 text-muted-foreground" />
                <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground/60 group-hover:text-accent transition-colors" />
              </div>
            </div>
            <p className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums font-body">
              {kpi.value}
            </p>
            <p className={`mt-1 text-xs tabular-nums flex items-center gap-1 ${kpi.warn ? 'text-amber-600' : 'text-muted-foreground'}`}>
              {kpi.warn && <AlertTriangle className="w-3 h-3 shrink-0" />}
              <span>{kpi.sub}</span>
            </p>
          </button>
        ))}
      </div>

      {/* Row 2: Orders & Revenue Trend + Fulfillment/Payment Pipeline */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* Orders & Revenue Chart */}
        <div className="lg:col-span-7 bg-card border border-border rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground font-body">Orders & Revenue Trend</h3>
              <p className="text-xs text-muted-foreground">Daily order count vs accepted payment revenue</p>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border self-start sm:self-auto">
              {/** @type {Array<7 | 14 | 30>} */ ([7, 14, 30]).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums transition-colors ${
                    rangeDays === days
                      ? 'bg-card text-foreground shadow-sm border border-border/60'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  yAxisId="left"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={formatInrCompact}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip content={<ChartTooltipBox mode="daily" active={undefined} payload={undefined} label={undefined} />} />
                <Bar
                  yAxisId="left"
                  dataKey="orders"
                  name="Orders"
                  fill="#284B3D"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#C7A451"
                  strokeWidth={2.2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#C7A451' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-border flex items-center gap-5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#284B3D]" /> Orders (left axis)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-[#C7A451]" /> Accepted Revenue (right axis)
            </span>
          </div>
        </div>

        {/* Order Pipeline & Payment Breakdown */}
        <div className="lg:col-span-5 bg-card border border-border rounded-xl p-5 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-foreground font-body">Fulfillment Pipeline</h3>
            <p className="text-xs text-muted-foreground mb-3">Distribution of orders by stage</p>
            <div className="space-y-2.5">
              {statusList.map((item) => {
                const pct = Math.round((item.count / totalOrdersCount) * 100);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{item.label}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {item.count} ({overview.totalOrders ? pct : 0}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${overview.totalOrders ? Math.max(item.count > 0 ? 4 : 0, pct) : 0}%`,
                          backgroundColor: item.bar,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-border">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 font-body">
              Payment Status Split
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              {paymentList.map((p) => (
                <div key={p.key} className="p-3 rounded-lg bg-secondary/50 border border-border/70">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">{p.label}</span>
                    <span className="text-xs font-semibold text-foreground tabular-nums">{p.count}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-foreground tabular-nums">
                    ₹{p.amount.toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Inventory & Stock Graphs */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* Stock by Category */}
        <div className="lg:col-span-6 bg-card border border-border rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground font-body">Stock Volume by Category</h3>
              <p className="text-xs text-muted-foreground">Total available inventory units across categories</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-accent hover:underline"
            >
              Manage Stock
            </button>
          </div>

          {overview.stockByCategory?.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.stockByCategory} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltipBox mode="category" active={undefined} payload={undefined} label={undefined} />} />
                  <Bar dataKey="totalStock" fill="#284B3D" radius={[5, 5, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-16 text-center">No product inventory available.</p>
          )}
        </div>

        {/* Lowest Stock SKUs */}
        <div className="lg:col-span-6 bg-card border border-border rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground font-body">Lowest Stock SKUs</h3>
              <p className="text-xs text-muted-foreground">Products closest to replenishment threshold</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#dc2626]" /> ≤10
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#d97706]" /> ≤50
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#284B3D]" /> Healthy
              </span>
            </div>
          </div>

          {lowStockChartData.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={lowStockChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={140}
                    tick={{ fontSize: 11, fill: 'hsl(var(--foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltipBox mode="sku" active={undefined} payload={undefined} label={undefined} />} />
                  <Bar dataKey="stock" radius={[0, 4, 4, 0]} maxBarSize={18}>
                    {lowStockChartData.map((entry) => {
                      const s = Number(entry.stock || 0);
                      const fill = s <= 10 ? '#dc2626' : s <= 50 ? '#d97706' : '#284B3D';
                      return <Cell key={entry.id} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-16 text-center">No SKU stock records found.</p>
          )}
        </div>
      </div>

      {/* Row 4: World Orders Map */}
      <WorldOrdersMap locations={overview.ordersByLocation || []} />

      {/* Row 5: Top Selling Products & Recent Orders */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* Top Products */}
        <div className="lg:col-span-5 bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground font-body">Top Products (Paid Orders)</h3>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-accent hover:underline"
            >
              View Catalog
            </button>
          </div>
          {overview.topProducts?.length > 0 ? (
            <div className="divide-y divide-border">
              {overview.topProducts.slice(0, 6).map((p, idx) => (
                <div key={p.name || idx} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">{p.units_sold} units sold</p>
                  </div>
                  <span className="font-semibold text-foreground tabular-nums shrink-0">
                    ₹{Number(p.revenue || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-10 text-xs text-muted-foreground text-center">
              Accept payment on orders to populate product revenue rankings.
            </p>
          )}
        </div>

        {/* Recent Orders */}
        <div className="lg:col-span-7 bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground font-body">Recent Orders</h3>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-accent hover:underline"
            >
              Manage All Orders
            </button>
          </div>
          {overview.recentOrders?.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-secondary/50 border-b border-border text-[11px] text-muted-foreground">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Order</th>
                    <th className="text-left font-medium px-4 py-2.5">Customer</th>
                    <th className="text-left font-medium px-4 py-2.5">Location</th>
                    <th className="text-center font-medium px-4 py-2.5">Payment</th>
                    <th className="text-center font-medium px-4 py-2.5">Status</th>
                    <th className="text-right font-medium px-4 py-2.5">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.recentOrders.map((o) => {
                    const st = STATUS_META[String(o.status || 'pending').toLowerCase()] || STATUS_META.pending;
                    const ps = PAYMENT_META[String(o.payment_status || 'pending').toLowerCase()] || PAYMENT_META.pending;
                    const loc = [o.city, o.state].filter(Boolean).join(', ') || '—';
                    return (
                      <tr key={o.id} className="hover:bg-secondary/30 transition-colors">
                        <td className="px-4 py-3 font-semibold text-foreground tabular-nums">#{o.id}</td>
                        <td className="px-4 py-3 font-medium text-foreground max-w-[140px] truncate">{o.customer_name}</td>
                        <td className="px-4 py-3 text-muted-foreground max-w-[140px] truncate">{loc}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${ps.badge}`}>
                            {ps.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${st.badge}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-foreground tabular-nums">
                          ₹{Number(o.total || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-10 text-xs text-muted-foreground text-center">No recent orders recorded.</p>
          )}
        </div>
      </div>
    </div>
  );
}
