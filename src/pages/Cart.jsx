import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, CheckCircle2, Banknote, AlertCircle, Truck, Sparkles, CalendarClock } from 'lucide-react';
import { useCart } from '@/lib/cartContext';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { apiClient } from '@/api/apiClient';
import { Image } from '@/components/ui/image';
import PageMeta from '@/components/PageMeta';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { INDIAN_STATES, validateShippingDetails } from '@/utils/indianValidation';

/** @typedef {{ customer_name: string, email: string, phone: string, address: string, city: string, state: string, pincode: string }} ShippingForm */
/** @typedef {{ id?: string | number, label?: string, full_name?: string, phone?: string, address?: string, city?: string, state?: string, pincode?: string, is_default?: boolean }} SavedAddress */
/** @typedef {{ code: string, discount_type: string, discount_value: number | string, [key: string]: any }} Coupon */
/** @typedef {{ customer_name?: string, email?: string, phone?: string, address?: string, city?: string, state?: string, pincode?: string }} ValidationErrors */

export default function Cart() {
  const { items, removeItem, updateQty, subtotal, mode, clearCart, itemPrice } = useCart();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [checkingOut, setCheckingOut] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [orderConfirmationOpen, setOrderConfirmationOpen] = useState(false);
  const [clearBagDialogOpen, setClearBagDialogOpen] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [validationErrors, setValidationErrors] = useState(/** @type {ValidationErrors} */ ({}));
  const [paymentMethod] = useState(/** @type {'cod'} */ ('cod'));
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(/** @type {Coupon | null} */ (null));
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [savedAddresses, setSavedAddresses] = useState(/** @type {SavedAddress[]} */ ([]));
  const [selectedAddressId, setSelectedAddressId] = useState(/** @type {string | number | ''} */ (''));
  const [saveAddressChecked, setSaveAddressChecked] = useState(false);
  const [form, setForm] = useState(/** @type {ShippingForm} */ ({
    customer_name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: ''
  }));

  useEffect(() => {
    if (!user) {
      setSavedAddresses([]);
      return;
    }
    let mounted = true;
    apiClient.entities.User.addresses.list()
      .then((data) => {
        if (!mounted) return;
        const list = Array.isArray(data) ? data : [];
        setSavedAddresses(list);
        const def = list.find(a => a.is_default) || list[0];
        if (def) {
          setSelectedAddressId(def.id || '');
          setForm({
            customer_name: def.full_name || '',
            email: user?.email || '',
            phone: def.phone || '',
            address: def.address || '',
            city: def.city || '',
            state: def.state || '',
            pincode: def.pincode || '',
          });
        } else if (user?.email) {
          setForm(prev => ({ ...prev, email: user.email }));
        }
      })
      .catch(() => {
        if (mounted && user?.email) {
          setForm(prev => ({ ...prev, email: user.email }));
        }
      });
    return () => { mounted = false; };
  }, [user?.id, user?.email]);

  const applySavedAddress = (/** @type {SavedAddress | undefined} */ addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id || '');
    setForm({
      customer_name: addr.full_name || '',
      email: user?.email || form.email || '',
      phone: addr.phone || '',
      address: addr.address || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
    });
  };

  const saveShippingAddress = async () => {
    if (!user || !saveAddressChecked) return;
    try {
      await apiClient.entities.User.addresses.create({
        label: 'Home',
        full_name: form.customer_name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        is_default: savedAddresses.length === 0,
      });
    } catch (error) {
      console.warn('Failed to save address during checkout:', error);
    }
  };

  const shipping = subtotal >= 999 || subtotal === 0 ? 0 : 49;
  const discount = couponApplied
    ? (couponApplied.discount_type === 'percentage'
        ? Math.floor((subtotal * Number(couponApplied.discount_value)) / 100)
        : Number(couponApplied.discount_value))
    : 0;
  const total = Math.max(0, subtotal - discount + shipping);

  const freeShippingThreshold = 999;
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - subtotal);
  const shippingProgress = Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100));

  const moqViolations = items.filter(i => mode === 'wholesale' && Number(i.bulk_min_qty || 1) > 1 && i.qty < Number(i.bulk_min_qty));
  const stockViolations = items.filter(i => typeof i.stock === 'number' && i.qty > i.stock);
  const canCheckout = moqViolations.length === 0 && stockViolations.length === 0;

  const hasEnteredCheckoutDetails = Boolean(
    form.customer_name.trim() ||
    form.phone.trim() ||
    form.address.trim() ||
    form.city.trim() ||
    form.pincode.trim() ||
    couponApplied
  );

  useEffect(() => {
    if (items.length === 0 || placed || !hasEnteredCheckoutDetails) return;
    const handleBeforeUnload = (/** @type {BeforeUnloadEvent} */ event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [items.length, placed, hasEnteredCheckoutDetails]);

  const estimatedDeliveryWindow = (() => {
    const startDays = mode === 'wholesale' ? 5 : 3;
    const endDays = mode === 'wholesale' ? 7 : 5;
    const now = Date.now();
    const fmt = (/** @type {number} */ d) => new Date(now + d * 86400000).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
    return `${fmt(startDays)} – ${fmt(endDays)}`;
  })();

  const handleQtyUpdate = (/** @type {string | number} */ lineId, /** @type {number} */ nextQty) => {
    try {
      updateQty(lineId, nextQty);
    } catch (err) {
      toast({
        title: 'Minimum order quantity',
        description: err instanceof Error ? err.message : 'Quantity below minimum requirement.',
        variant: 'destructive',
      });
    }
  };

  const applyCoupon = async () => {
    if (!couponCode.trim()) {
      setCouponError('Please enter a coupon code.');
      return;
    }

    setApplyingCoupon(true);
    setCouponError('');
    try {
      // Validate the coupon (usage is only incremented at order creation,
      // so abandoned carts / failed orders never consume coupon limits).
      const coupon = await apiClient.entities.Coupon.validate(
        couponCode.toUpperCase(),
        mode,
        subtotal
      );

      setCouponApplied(coupon);
      setCouponCode('');
      setCouponError('');
    } catch (error) {
      setCouponError(error instanceof Error ? error.message : 'Unable to apply coupon.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const removeCoupon = () => {
    setCouponApplied(null);
    setCouponCode('');
    setCouponError('');
  };

  const placeOrder = (/** @type {import('react').FormEvent<HTMLFormElement>} */ e) => {
    e.preventDefault();
    setValidationErrors({});
    setPaymentError('');

    const validation = validateShippingDetails(form);
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      return;
    }

    setOrderConfirmationOpen(true);
  };

  const confirmPlaceOrder = async () => {
    setCheckingOut(true);

    try {
      await apiClient.entities.Order.create({
        ...form,
        items: items.map(i => ({ id: i.id, name: i.name, qty: i.qty, product_id: i.id, customization: i.customization || null })),
        order_type: mode,
        status: 'pending',
        payment_method: 'cod',
        payment_status: 'pending',
        coupon_code: couponApplied?.code || null,
      });
      setOrderConfirmationOpen(false);
      saveShippingAddress();
      clearCart();
      setPlaced(true);
    } catch (error) {
      setOrderConfirmationOpen(false);
      setPaymentError(error instanceof Error ? error.message : 'Unable to place order.');
    } finally {
      setCheckingOut(false);
    }
  };

  if (placed) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-6">
        <PageMeta title="Order Placed" description="Thank you for your order with Swipe4Gift Stationery." />
        <div className="w-20 h-20 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center mx-auto shadow-glow">
          <CheckCircle2 className="w-10 h-10 text-accent" />
        </div>
        <h1 className="font-serif-display text-4xl font-bold tracking-tight">Order Confirmed!</h1>
        <p className="text-muted-foreground font-light text-base leading-relaxed max-w-md mx-auto">
          {paymentMethod === 'cod'
            ? 'Your order has been confirmed with Cash on Delivery. You can pay upon delivery.'
            : 'Thank you for your business. We have received your payment and will begin white-glove packaging.'}
        </p>
        <p className="text-xs text-muted-foreground font-medium">Tracking and invoice sent to {form.email || form.phone}</p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-8 py-4 rounded-full text-xs font-semibold hover:bg-accent transition-colors shadow-lift"
        >
          Continue Shopping <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-6">
        <PageMeta title="Shopping Bag" description="Your shopping cart is currently empty." />
        <div className="w-20 h-20 rounded-full bg-secondary border border-border/80 flex items-center justify-center mx-auto shadow-soft">
          <ShoppingBag className="w-10 h-10 text-muted-foreground/40" />
        </div>
        <h1 className="font-serif-display text-4xl font-bold">Your Bag is Empty</h1>
        <p className="text-muted-foreground font-light text-sm">Discover our executive notebooks, pens, and personalized gifts.</p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-8 py-4 rounded-full text-xs font-semibold hover:bg-accent transition-colors shadow-lift"
        >
          Explore Catalog <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
      <PageMeta title="Cart & Checkout" description="Review items and complete your order with Swipe4Gift." />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10 pb-6 border-b border-border/60">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">Review Bag</span>
          <h1 className="font-serif-display text-4xl sm:text-5xl font-bold tracking-tight text-foreground">Shopping Bag</h1>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setClearBagDialogOpen(true)}
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-destructive transition-colors"
          >
            Clear Bag
          </button>
          <Link to="/shop" className="text-xs font-semibold uppercase tracking-wider text-accent hover:underline">
            ← Continue Browsing Catalog
          </Link>
        </div>
      </div>

      {/* Free Shipping Progress Bar */}
      <div className="bg-card border border-border/80 rounded-3xl p-6 shadow-soft mb-10">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-2xl bg-accent-soft flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5 text-accent" />
          </div>
          {remainingForFreeShipping > 0 ? (
            <p className="text-sm font-light">
              Add <span className="font-bold text-foreground">₹{remainingForFreeShipping.toLocaleString('en-IN')}</span> more for <span className="font-bold text-accent">free standard shipping</span>
            </p>
          ) : (
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Free standard shipping unlocked!
            </p>
          )}
        </div>
        <div className="h-2.5 rounded-full bg-secondary overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${shippingProgress >= 100 ? 'bg-emerald-500' : 'bg-gradient-to-r from-accent/60 to-accent'}`}
            style={{ width: `${shippingProgress}%` }}
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-12 items-start">
        {/* Cart Items & Shipping Form */}
        <div className="lg:col-span-7 space-y-10">
          
          {/* Items List */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground px-1">Order Items ({items.length})</h2>
            
            {items.map((item) => {
              const price = itemPrice(item);
              const itemMoq = mode === 'wholesale' ? Math.max(1, Number(item.bulk_min_qty) || 1) : 1;
              const isMoqViolated = mode === 'wholesale' && itemMoq > 1 && item.qty < itemMoq;
              const hasKnownStock = typeof item.stock === 'number';
              const isStockViolated = hasKnownStock && item.qty > item.stock;
              return (
                <div key={item.lineId ?? item.id} className="bg-card border border-border/80 rounded-3xl p-4 sm:p-5 flex gap-4 sm:gap-5 shadow-soft hover:shadow-card transition-all">
                  <div className="w-24 h-28 rounded-2xl overflow-hidden bg-secondary shrink-0 border border-border/60">
                    <Image src={item.image_url} alt={item.name} className="w-full h-full object-cover" fittingType="fill" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase font-bold tracking-widest text-accent">{item.category}</p>
                        <h3 className="font-serif-display text-lg font-bold text-foreground truncate">{item.name}</h3>
                        <p className="text-[11px] text-muted-foreground">
                          ₹{price.toLocaleString('en-IN')} / unit
                          {mode === 'wholesale' && itemMoq > 1 ? ` · MOQ ${itemMoq} units` : ''}
                          {hasKnownStock ? ` · ${item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.lineId ?? item.id)}
                        className="text-muted-foreground hover:text-destructive min-w-[44px] min-h-[44px] -m-2 flex items-center justify-center rounded-full transition-colors"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.customization?.name && (
                      <p className="text-xs font-medium text-accent italic">
                        Personalization: "{item.customization.name}"
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center border border-border/80 rounded-full bg-secondary p-1">
                        <button
                          type="button"
                          onClick={() => handleQtyUpdate(item.lineId ?? item.id, Math.max(itemMoq, item.qty - 1))}
                          disabled={item.qty <= itemMoq}
                          className="w-11 h-11 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-card transition-colors disabled:opacity-40"
                          aria-label={`Decrease quantity for ${item.name}`}
                        >
                          <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-bold">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => handleQtyUpdate(item.lineId ?? item.id, item.qty + 1)}
                          disabled={hasKnownStock && item.qty >= item.stock}
                          className="w-11 h-11 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-card transition-colors disabled:opacity-40"
                          aria-label={`Increase quantity for ${item.name}`}
                        >
                          <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>

                      <p className="font-serif-display text-lg font-bold text-foreground">
                        ₹{(price * item.qty).toLocaleString('en-IN')}
                      </p>
                    </div>

                    {isStockViolated && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <p className="text-xs font-semibold text-destructive">
                          Only {item.stock} unit{item.stock === 1 ? '' : 's'} currently available in stock.
                        </p>
                        {item.stock > 0 && (
                          <button
                            type="button"
                            onClick={() => handleQtyUpdate(item.lineId ?? item.id, item.stock)}
                            className="text-[11px] font-semibold text-accent hover:underline"
                          >
                            Set to {item.stock}
                          </button>
                        )}
                      </div>
                    )}

                    {isMoqViolated && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <p className="text-xs font-semibold text-destructive">
                          Minimum wholesale quantity required: {itemMoq} units
                        </p>
                        <button
                          type="button"
                          onClick={() => handleQtyUpdate(item.lineId ?? item.id, itemMoq)}
                          className="text-[11px] font-semibold text-accent hover:underline"
                        >
                          Set to {itemMoq}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Shipping Details Form */}
          <form onSubmit={placeOrder} className="bg-card border border-border/80 rounded-3xl p-6 sm:p-8 space-y-6 shadow-soft">
            <h2 className="font-serif-display text-2xl font-bold tracking-tight">Shipping & Delivery Details</h2>

            {/* Saved Addresses Selector */}
            {savedAddresses.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Select Saved Address</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className={`p-4 rounded-2xl border text-left transition-all ${
                        selectedAddressId === addr.id
                          ? 'border-accent bg-accent-soft/40 shadow-soft'
                          : 'border-border/80 bg-secondary/50 hover:bg-secondary'
                      }`}
                    >
                      <p className="text-xs font-bold text-foreground">{addr.full_name}</p>
                      <p className="text-xs text-muted-foreground truncate">{addr.address}, {addr.city}</p>
                      <p className="text-[11px] text-muted-foreground">{addr.state} - {addr.pincode}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1 block">Full Name *</label>
                <input
                  required
                  value={form.customer_name}
                  onChange={e => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="Amit Kumar"
                  className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                />
                {validationErrors.customer_name && <p className="text-[11px] text-destructive mt-1">{validationErrors.customer_name}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1 block">Email Address *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  placeholder="rahul@example.com"
                  className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                />
                {validationErrors.email && <p className="text-[11px] text-destructive mt-1">{validationErrors.email}</p>}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground mb-1 block">Mobile Number *</label>
              <input
                required
                value={form.phone}
                onChange={e => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
              />
              {validationErrors.phone && <p className="text-[11px] text-destructive mt-1">{validationErrors.phone}</p>}
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground mb-1 block">Street Address *</label>
              <input
                required
                value={form.address}
                onChange={e => setForm({ ...form, address: e.target.value })}
                placeholder="Suite 402, Indiranagar 100ft Road"
                className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
              />
              {validationErrors.address && <p className="text-[11px] text-destructive mt-1">{validationErrors.address}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1 block">City *</label>
                <input
                  required
                  value={form.city}
                  onChange={e => setForm({ ...form, city: e.target.value })}
                  placeholder="Bengaluru"
                  className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1 block">State *</label>
                <Select
                  value={form.state}
                  onValueChange={val => setForm({ ...form, state: val })}
                >
                  <SelectTrigger className="w-full bg-secondary">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1 block">Pincode *</label>
                <input
                  required
                  value={form.pincode}
                  onChange={e => setForm({ ...form, pincode: e.target.value })}
                  placeholder="560038"
                  className="w-full px-4 py-3 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
            </div>

            {user && (
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={saveAddressChecked}
                  onChange={e => setSaveAddressChecked(e.target.checked)}
                  className="rounded border-border text-accent focus:ring-accent"
                />
                <span className="text-xs font-semibold text-muted-foreground">Save address for future purchases</span>
              </label>
            )}

            {/* Payment Method */}
            <div className="space-y-3 pt-4 border-t border-border/60">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Payment Method</p>
              <div className="grid grid-cols-1 gap-3">
                <div className="p-4 rounded-2xl border border-accent bg-accent-soft/40 shadow-soft text-left flex items-center gap-3">
                  <Banknote className="w-5 h-5 text-accent shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-foreground">Cash on Delivery (Only Available Method)</p>
                    <p className="text-[11px] text-muted-foreground">
                      Pay in cash or UPI upon delivery. Online prepaid checkout is currently unavailable.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {paymentError && (
              <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {paymentError}
              </div>
            )}

            <button
              type="submit"
              disabled={checkingOut || !canCheckout}
              className="w-full bg-primary text-primary-foreground py-4 rounded-full text-xs font-semibold uppercase tracking-wider hover:bg-accent hover:text-accent-foreground transition-all duration-300 shadow-lift disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {checkingOut ? 'Placing Order...' : `Complete Order · ₹${total.toLocaleString('en-IN')}`}
            </button>
          </form>
        </div>

        {/* Order Summary Sidebar */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
          <div className="bg-card border border-border/80 rounded-3xl p-6 sm:p-8 space-y-6 shadow-lift">
            <h2 className="font-serif-display text-2xl font-bold tracking-tight">Order Summary</h2>

            {/* Coupon Box */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Promotional Code</label>
              {couponApplied ? (
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-accent-soft border border-accent/30">
                  <div>
                    <p className="text-xs font-bold text-accent">{couponApplied.code}</p>
                    <p className="text-[10px] text-muted-foreground">Discount Applied</p>
                  </div>
                  <button onClick={removeCoupon} className="text-xs text-destructive hover:underline font-semibold">Remove</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={couponCode}
                    onChange={e => setCouponCode(e.target.value)}
                    placeholder="Enter coupon code"
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-secondary border border-border/80 text-xs font-medium uppercase focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    disabled={applyingCoupon}
                    className="bg-primary text-primary-foreground px-5 py-2.5 rounded-2xl text-xs font-semibold hover:bg-accent transition-colors"
                  >
                    Apply
                  </button>
                </div>
              )}
              {couponError && <p className="text-[11px] text-destructive">{couponError}</p>}
            </div>

            {/* Price Calculations */}
            <div className="space-y-3 text-xs pt-4 border-t border-border/60">
              <div className="flex justify-between text-muted-foreground">
                <span>Items Subtotal</span>
                <span className="font-semibold text-foreground">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Coupon Savings ({couponApplied?.code})</span>
                  <span>-₹{discount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>Standard Shipping</span>
                <span className="font-semibold text-foreground">{shipping === 0 ? 'FREE' : `₹${shipping}`}</span>
              </div>

              <div className="flex items-center justify-between text-muted-foreground pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-accent" />
                  Estimated Delivery
                </span>
                <span className="font-semibold text-foreground">{estimatedDeliveryWindow}</span>
              </div>

              <div className="flex justify-between text-base font-bold text-foreground pt-4 border-t border-border/60">
                <span>Final Total</span>
                <span className="font-serif-display text-2xl text-accent">₹{total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground space-y-1 text-center font-light pt-2">
              <p>Includes all applicable GST taxes.</p>
              <p>Payment limitation: Cash on Delivery only at checkout.</p>
            </div>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={orderConfirmationOpen}
        onOpenChange={setOrderConfirmationOpen}
        title="Place this order?"
        description={`Confirm your order of ₹${total.toLocaleString('en-IN')} with Cash on Delivery (Estimated delivery: ${estimatedDeliveryWindow}).`}
        confirmLabel="Confirm order"
        cancelLabel="Review details"
        loading={checkingOut}
        onConfirm={confirmPlaceOrder}
      />
      <ConfirmDialog
        open={clearBagDialogOpen}
        onOpenChange={setClearBagDialogOpen}
        title="Abandon cart & clear bag?"
        description="Are you sure you want to remove all items and any entered checkout progress from your shopping bag?"
        confirmLabel="Clear bag"
        cancelLabel="Keep items"
        variant="destructive"
        onConfirm={() => {
          clearCart();
          setCouponApplied(null);
          setClearBagDialogOpen(false);
        }}
      />
    </div>
  );
}
