import { Link } from 'react-router-dom';
import { Star, Plus, ShoppingBag } from 'lucide-react';
import { useCart } from '@/lib/cartContext';
import { useToast } from '@/components/ui/use-toast';
import { Image } from '@/components/ui/image';
import FeaturedBadge from '@/components/FeaturedBadge';

/**
 * @typedef {Object} Product
 * @property {string | number} id
 * @property {string} name
 * @property {string} [category]
 * @property {string} [image_url]
 * @property {number} price
 * @property {number} [wholesale_price]
 * @property {number} [bulk_min_qty]
 * @property {number} [rating]
 * @property {boolean} [featured]
 * @property {string} [material]
 */

/**
 * @param {{ product: Product }} props
 */
export default function ProductCard({ product }) {
  const { addItem, mode } = useCart();
  const { toast } = useToast();

  const displayPrice = mode === 'wholesale'
    ? (product.wholesale_price || product.price)
    : product.price;

  const discount = mode === 'wholesale' && product.wholesale_price && product.price
    ? Math.round(((product.price - product.wholesale_price) / product.price) * 100)
    : 0;

  const handleAdd = (/** @type {React.MouseEvent<HTMLButtonElement>} */ e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      addItem(product, 1);
      toast({ title: 'Added to cart', description: product.name });
    } catch (err) {
      toast({ title: 'Cannot add to cart', description: err instanceof Error ? err.message : 'Please check minimum quantity.', variant: 'destructive' });
    }
  };

  const rating = Number(product.rating);

  return (
    <Link
      to={`/product/${product.id}`}
      className="group block"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-secondary rounded-2xl border border-border/70 transition-colors duration-300 group-hover:border-accent/60">
        <Image
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          fittingType="fill"
        />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
          <div>{product.featured && <FeaturedBadge />}</div>
          {discount > 0 && (
            <span className="bg-destructive text-destructive-foreground text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md">
              {discount}% OFF
            </span>
          )}
        </div>

        {/* Quick Add Button */}
        <div className="absolute bottom-3 right-3 z-10">
          <button
            onClick={handleAdd}
            className="w-9 h-9 bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground rounded-lg flex items-center justify-center shadow-sm transition-colors"
            aria-label="Add to cart"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Details */}
      <div className="mt-3 space-y-1 px-0.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{product.category || 'Stationery'}</span>
          {Number.isFinite(rating) && rating > 0 && (
            <div className="flex items-center gap-1 tabular-nums" aria-label={`Rated ${rating.toFixed(1)} out of 5`}>
              <Star className="w-3 h-3 fill-accent text-accent" aria-hidden="true" />
              <span className="text-xs font-medium text-foreground">{rating.toFixed(1)}</span>
            </div>
          )}
        </div>

        <h3 className="font-serif-display text-base font-semibold leading-snug tracking-tight group-hover:text-accent transition-colors text-foreground line-clamp-1">
          {product.name}
        </h3>

        <div className="flex items-baseline gap-2 pt-0.5 tabular-nums">
          <span className="text-sm font-semibold text-foreground">₹{displayPrice.toLocaleString('en-IN')}</span>
          {mode === 'wholesale' && product.wholesale_price && (
            <span className="text-xs text-muted-foreground line-through">₹{product.price.toLocaleString('en-IN')}</span>
          )}
        </div>

        {mode === 'wholesale' && (product.bulk_min_qty || 0) > 1 && (
          <p className="text-[11px] text-accent font-medium pt-0.5 inline-flex items-center gap-1 tabular-nums">
            <ShoppingBag className="w-3 h-3" /> MOQ: {product.bulk_min_qty} units
          </p>
        )}
      </div>
    </Link>
  );
}
