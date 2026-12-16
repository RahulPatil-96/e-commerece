import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, Menu, X, User, LogOut, Package, LayoutDashboard, UserCircle, ChevronRight } from 'lucide-react';
import { useCart } from '@/lib/cartContext';
import { useAuth } from '@/lib/AuthContext';
import { isAdminRole, isWholesaleRole, normalizeRole, ROLE_LABELS } from '@/lib/roles';
import SearchSuggestions from '@/components/SearchSuggestions';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuTriggerRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const menuCloseRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const menuDrawerRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const { count, mode, setMode, canSwitchMode } = useCart();
  const { user, isAuthenticated, logout, navigateToLogin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    menuCloseRef.current?.focus();

    const handleMenuKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = menuDrawerRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleMenuKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleMenuKeyDown);
      menuTriggerRef.current?.focus();
    };
  }, [open]);

  const role = normalizeRole(user?.role);
  const isAdmin = isAdminRole(role);
  const isWholesale = isWholesaleRole(role);

  // Retail and wholesale users only see their respective features; admins can access all.
  const navLinks = [
    { label: 'Shop', path: '/shop' },
    ...(!isWholesale || isAdmin ? [{ label: 'Gift Builder', path: '/gift-builder' }] : []),
    ...(isWholesale || isAdmin ? [{ label: 'B2B / Wholesale', path: '/b2b' }] : []),
    { label: 'About', path: '/about' },
  ];
  const displayName = (user?.first_name || user?.last_name || user?.email || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ') || 'User';
  const showAnnouncement = !scrolled;

  return (
    <>
      {/* Top Announcement Bar */}
      <div className={`bg-[#161616] text-white border-b border-white/10 overflow-hidden transition-all duration-300 ${showAnnouncement ? 'max-h-10 opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-center gap-2 text-xs tracking-wide">
          <span className="truncate text-white/85">
            Free shipping on orders of ₹999 or more
          </span>
          <Link to="/shop" className="hidden sm:inline-flex items-center gap-0.5 text-accent font-medium hover:underline shrink-0 ml-1">
            Shop Collection <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Crisp Architectural Header */}
      <header className={`sticky top-0 z-50 border-b transition-colors duration-200 ${scrolled ? 'bg-background/95 backdrop-blur-md border-border shadow-sm' : 'bg-background/90 backdrop-blur-sm border-border/70'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">

            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#173D32] border border-[#C7A451]/40">
                <span className="font-serif-display text-xl font-bold leading-none text-[#E8C878]">
                  S
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-serif-display text-xl font-bold tracking-tight text-foreground leading-none">
                  Swipe4Gift<span className="text-accent font-sans">.</span>
                </span>
                <span className="text-[9px] uppercase tracking-[0.22em] text-muted-foreground font-medium mt-0.5 hidden sm:block">
                  Archival Stationery
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-7">
              {navLinks.map((link) => {
                const active = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`relative text-xs font-medium tracking-wide uppercase transition-colors py-1.5 ${
                      active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {link.label}
                    {active && (
                      <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-accent rounded-full" />
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Search Bar */}
            <div className="hidden lg:block w-64 xl:w-72">
              <SearchSuggestions
                onSelect={(product) => {
                  navigate(`/product/${product.id}`);
                  setOpen(false);
                }}
              />
            </div>

            {/* Actions: Mode Toggle (Admin/Super Admin only), Cart, Account */}
            <div className="flex items-center gap-2.5">
              {/* Retail / Wholesale Mode Toggle — visible only to Admin & Super Admin */}
              {canSwitchMode && (
                <div className="hidden sm:flex items-center bg-secondary rounded-lg p-0.5 text-[11px] font-medium border border-border">
                  <button
                    onClick={() => setMode('retail')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${mode === 'retail'
                      ? 'bg-card text-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                      }`}
                  >
                    Retail
                  </button>
                  <button
                    onClick={() => setMode('wholesale')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${mode === 'wholesale'
                      ? 'bg-accent text-accent-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                      }`}
                  >
                    Wholesale
                  </button>
                </div>
              )}

              {/* Wholesale account badge (non-interactive, no toggle) */}
              {!canSwitchMode && isWholesale && (
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg bg-accent-soft text-accent border border-accent/25 text-[10px] font-semibold uppercase tracking-wider">
                  Wholesale
                </span>
              )}

              {/* Cart Icon */}
              <Link
                to="/cart"
                className="relative p-2 rounded-lg bg-secondary/70 border border-border hover:bg-secondary transition-colors"
                aria-label="Cart"
              >
                <ShoppingBag className="w-4 h-4 text-foreground" />
                {count > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-accent text-accent-foreground text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums">
                    {count}
                  </span>
                )}
              </Link>

              {/* User Account Menu */}
              {isAuthenticated && user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="p-0.5 rounded-full ring-1 ring-border hover:ring-accent transition-all outline-none" aria-label="Account">
                      <Avatar className="w-8 h-8">
                        {user.avatar_url ? (
                          <AvatarImage src={user.avatar_url} alt={displayName} />
                        ) : (
                          <AvatarFallback className="bg-primary text-primary-foreground font-semibold text-xs">
                            {(displayName || 'U').charAt(0).toUpperCase()}
                          </AvatarFallback>
                        )}
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5 shadow-lg bg-card border-border">
                    <div className="px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold truncate text-foreground">{displayName}</p>
                        <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent-soft text-accent">
                          {ROLE_LABELS[role]}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                    </div>
                    <DropdownMenuSeparator className="my-1 bg-border" />
                    <DropdownMenuItem onClick={() => navigate('/cart')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium">
                      <ShoppingBag className="w-4 h-4 mr-2 text-muted-foreground" />
                      My Cart {count > 0 ? `(${count})` : ''}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/orders')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium">
                      <Package className="w-4 h-4 mr-2 text-muted-foreground" />
                      My Orders
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/profile')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium">
                      <UserCircle className="w-4 h-4 mr-2 text-muted-foreground" />
                      My Profile
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator className="my-1 bg-border" />
                        <DropdownMenuItem onClick={() => navigate('/admin')} className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium">
                          <LayoutDashboard className="w-4 h-4 mr-2 text-accent" />
                          Admin Dashboard
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator className="my-1 bg-border" />
                    <DropdownMenuItem onClick={logout} className="cursor-pointer text-destructive focus:text-destructive rounded-lg px-2.5 py-2 text-xs font-medium">
                      <LogOut className="w-4 h-4 mr-2" />
                      Log out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <button
                  onClick={navigateToLogin}
                  className="p-2 rounded-lg bg-secondary/70 border border-border hover:bg-secondary transition-colors"
                  aria-label="Sign in"
                >
                  <User className="w-4 h-4" />
                </button>
              )}

              {/* Mobile Menu Trigger */}
              <button
                ref={menuTriggerRef}
                className="md:hidden p-2 rounded-lg bg-secondary border border-border hover:bg-secondary/80 transition-colors"
                onClick={() => setOpen(!open)}
                aria-label={open ? 'Close menu' : 'Open menu'}
                aria-expanded={open}
                aria-controls="mobile-navigation"
              >
                {open ? <X className="w-4 h-4 text-foreground" /> : <Menu className="w-4 h-4 text-foreground" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div
            ref={menuDrawerRef}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="absolute right-0 top-0 bottom-0 w-[85%] max-w-sm bg-card shadow-xl flex flex-col border-l border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 h-16 border-b border-border">
              <span className="font-serif-display text-xl font-bold">Swipe4Gift<span className="text-accent">.</span></span>
              <button ref={menuCloseRef} onClick={() => setOpen(false)} className="p-2 rounded-lg bg-secondary hover:bg-secondary/80" aria-label="Close menu">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-4">
              <SearchSuggestions
                onSelect={(product) => {
                  navigate(`/product/${product.id}`);
                  setOpen(false);
                }}
              />
            </div>

            <nav aria-label="Mobile navigation links" className="px-5 py-5 space-y-1.5 flex-1 overflow-y-auto">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${location.pathname === link.path ? 'bg-primary text-primary-foreground font-semibold' : 'text-foreground/80 hover:bg-secondary'
                    }`}
                >
                  {link.label}
                </Link>
              ))}

              {canSwitchMode && (
                <div className="pt-5 border-t border-border">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 px-1">Preview Pricing Mode</p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setMode('retail')}
                      className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-colors ${mode === 'retail' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                        }`}
                    >
                      Retail
                    </button>
                    <button
                      onClick={() => setMode('wholesale')}
                      className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-colors ${mode === 'wholesale' ? 'bg-accent text-accent-foreground' : 'bg-secondary text-muted-foreground'
                        }`}
                    >
                      Wholesale
                    </button>
                  </div>
                </div>
              )}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
