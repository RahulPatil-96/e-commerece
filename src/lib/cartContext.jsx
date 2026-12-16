import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { apiClient } from '@/api/apiClient';
import { isAdminRole, normalizeRole } from '@/lib/roles';
import { toast } from '@/components/ui/use-toast';

/** @typedef {{ id: string | number, name: string, slug?: string, image_url?: string, price?: number, wholesale_price?: number, bulk_min_qty?: number, audience?: string, mode_created?: 'retail' | 'wholesale', customization?: any, customization_price?: number, qty: number, lineId: string | number, [key: string]: any }} CartItem */
/** @typedef {{ items: CartItem[], addItem: (product: any, qty?: number, customization?: any) => void, removeItem: (lineId: string | number) => void, updateQty: (lineId: string | number, qty: number) => void, clearCart: () => void, count: number, subtotal: number, mode: 'retail' | 'wholesale', setMode: (mode: 'retail' | 'wholesale') => void, canSwitchMode: boolean, itemPrice: (item: CartItem) => number }} CartContextValue */

/** @type {React.Context<CartContextValue | null>} */
const CartContext = createContext(/** @type {CartContextValue | null} */ (null));

const STORAGE_KEY = 'swipe_cart';
const MODE_KEY = 'swipe_mode';

/**
 * @returns {'retail' | 'wholesale'}
 */
function getInitialMode() {
  try {
    return localStorage.getItem(MODE_KEY) === 'wholesale' ? 'wholesale' : 'retail';
  } catch {
    return 'retail';
  }
}

/**
 * @param {{ children: import('react').ReactNode }} props
 */
export function CartProvider({ children }) {
  const { user, authChecked } = useAuth();
  const role = normalizeRole(user?.role);
  const canSwitchMode = isAdminRole(role);

  /** @type {[CartItem[], import('react').Dispatch<import('react').SetStateAction<CartItem[]>>]} */
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      // Migrate legacy items that lack a lineId
      return parsed.map(/** @param {any} i */ (i) => ({ ...i, lineId: i.lineId || i.id }));
    } catch {
      return [];
    }
  });

  const [adminMode, setAdminMode] = useState(getInitialMode);

  // Retail and wholesale users (as well as guests) are strictly locked to their role's mode.
  // Only Admin and Super Admin can toggle between retail and wholesale views.
  const mode = canSwitchMode
    ? adminMode
    : (role === 'wholesale' ? 'wholesale' : 'retail');

  const setMode = useCallback((/** @type {'retail' | 'wholesale'} */ nextMode) => {
    if (!canSwitchMode) return;
    setAdminMode(nextMode === 'wholesale' ? 'wholesale' : 'retail');
  }, [canSwitchMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (canSwitchMode) {
      localStorage.setItem(MODE_KEY, adminMode);
    }
  }, [adminMode, canSwitchMode]);

  // Sync cart items with the backend catalog whenever the user logs in, logs out,
  // changes role, or (for admins) switches mode. Removes conflicting audience items,
  // refreshes retail/wholesale prices & MOQ, and bumps quantities to meet wholesale MOQ.
  const lastSyncKeyRef = useRef(/** @type {string | null} */ (null));
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (!authChecked) return;
    const syncKey = `${user?.id ?? 'guest'}:${role}:${mode}`;
    if (lastSyncKeyRef.current === syncKey) return;
    lastSyncKeyRef.current = syncKey;

    if (itemsRef.current.length === 0) return;

    let cancelled = false;
    const filterParams = canSwitchMode ? { audience: mode } : {};
    apiClient.entities.Product.filter(filterParams, '-created_date', 200)
      .then((catalog) => {
        if (cancelled || !Array.isArray(catalog)) return;
        const catalogMap = new Map(catalog.map((p) => [String(p.id), p]));
        let removedCount = 0;
        let adjustedMoqCount = 0;
        let changed = false;

        setItems((prev) => {
          const next = [];
          for (const item of prev) {
            const isGiftBox = String(item.id).startsWith('giftbox_');
            if (isGiftBox) {
              if (item.mode_created && item.mode_created !== mode) {
                removedCount += 1;
                changed = true;
                continue;
              }
              next.push(item);
              continue;
            }

            const fresh = catalogMap.get(String(item.id));
            if (!fresh) {
              removedCount += 1;
              changed = true;
              continue;
            }

            const allow = mode === 'wholesale' ? ['wholesale', 'both'] : ['retail', 'both'];
            if (!allow.includes(fresh.audience || 'both')) {
              removedCount += 1;
              changed = true;
              continue;
            }

            const freshMoq = Math.max(1, Number(fresh.bulk_min_qty) || 1);
            let nextQty = Number(item.qty) || 1;
            if (mode === 'wholesale' && nextQty < freshMoq) {
              nextQty = freshMoq;
              adjustedMoqCount += 1;
              changed = true;
            }

            const nextCustPrice = item.customization && fresh.customization_price
              ? Number(fresh.customization_price)
              : 0;

            if (
              item.price !== fresh.price ||
              item.wholesale_price !== fresh.wholesale_price ||
              item.bulk_min_qty !== freshMoq ||
              item.qty !== nextQty ||
              item.customization_price !== nextCustPrice
            ) {
              changed = true;
            }

            next.push({
              ...item,
              name: fresh.name || item.name,
              image_url: fresh.image_url || item.image_url,
              category: fresh.category || item.category,
              audience: fresh.audience || 'both',
              stock: fresh.stock ?? item.stock,
              price: fresh.price,
              wholesale_price: fresh.wholesale_price,
              bulk_min_qty: freshMoq,
              customization_price: nextCustPrice,
              qty: nextQty,
            });
          }
          return changed ? next : prev;
        });

        if (removedCount > 0 || adjustedMoqCount > 0) {
          const parts = [];
          if (removedCount > 0) {
            parts.push(`${removedCount} incompatible item${removedCount > 1 ? 's' : ''} removed`);
          }
          if (adjustedMoqCount > 0) {
            parts.push(`${adjustedMoqCount} item${adjustedMoqCount > 1 ? 's' : ''} updated to minimum wholesale quantity`);
          }
          toast({
            title: `Cart synced for ${mode === 'wholesale' ? 'Wholesale' : 'Retail'}`,
            description: parts.join('; ') + '.',
          });
        }
      })
      .catch(() => {
        // Ignore transient network errors during cart sync
      });

    return () => {
      cancelled = true;
    };
  }, [authChecked, user?.id, role, mode, canSwitchMode]);

  const addItem = useCallback((/** @type {any} */ product, /** @type {number} */ qty = 1, /** @type {any} */ customization = null) => {
    const moq = Math.max(1, Number(product.bulk_min_qty) || 1);
    // Enforce MOQ check for wholesale
    if (mode === 'wholesale' && qty < moq) {
      throw new Error(`Minimum order quantity for this product is ${moq} units`);
    }

    setItems(prev => {
      const lineId = customization
        ? `${product.id}__${customization.name || customization.occasion || 'custom'}__${customization.font || ''}__${customization.color || ''}`
        : product.id;
      const existing = prev.find(i => i.lineId === lineId);

      if (existing) {
        const newQty = existing.qty + qty;
        // Re-check MOQ after update
        if (mode === 'wholesale' && newQty < moq) {
          throw new Error(`Minimum order quantity for this product is ${moq} units`);
        }
        return prev.map(i =>
          i.lineId === lineId ? { ...i, qty: newQty, bulk_min_qty: moq } : i
        );
      }

      return [...prev, {
        lineId,
        id: product.id,
        name: product.name,
        slug: product.slug,
        category: product.category,
        audience: product.audience || 'both',
        stock: product.stock,
        mode_created: mode,
        image_url: product.image_url,
        price: product.price,
        wholesale_price: product.wholesale_price,
        bulk_min_qty: moq,
        customization,
        customization_price: customization && product.customization_price ? product.customization_price : 0,
        qty
      }];
    });
  }, [mode]);

  const removeItem = useCallback((/** @type {string | number} */ lineId) => {
    setItems(prev => prev.filter(i => i.lineId !== lineId));
  }, []);

  const updateQty = useCallback((/** @type {string | number} */ lineId, /** @type {number} */ qty) => {
    if (qty < 1) return;

    setItems(prev => {
      const item = prev.find(i => i.lineId === lineId);
      const moq = Math.max(1, Number(item?.bulk_min_qty) || 1);
      // Enforce MOQ check for wholesale when updating quantity
      if (mode === 'wholesale' && item && qty < moq) {
        throw new Error(`Minimum order quantity for this product is ${moq} units`);
      }
      return prev.map(i => i.lineId === lineId ? { ...i, qty } : i);
    });
  }, [mode]);

  const clearCart = useCallback(() => setItems([]), []);

  const count = items.reduce((sum, i) => sum + i.qty, 0);

  const itemPrice = (/** @type {CartItem} */ item) => {
    const base = mode === 'wholesale'
      ? (item.wholesale_price ?? item.price ?? 0)
      : (item.price ?? 0);
    return base + (item.customization_price || 0);
  };

  const subtotal = items.reduce((sum, i) => sum + itemPrice(i) * i.qty, 0);

  return (
    <CartContext.Provider value={{
      items, addItem, removeItem, updateQty, clearCart,
      count, subtotal, mode, setMode, canSwitchMode, itemPrice
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}

