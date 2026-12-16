import { Link } from 'react-router-dom';
import { Mail, Heart, ShieldCheck, Truck, Award } from 'lucide-react';
import NewsletterSignup from '@/components/NewsletterSignup';

export default function Footer() {
  return (
    <footer className="bg-[#161616] text-white mt-24 border-t border-white/10">
      {/* Trust & Craft Banner */}
      <div className="border-b border-white/10 bg-white/[0.02]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              { icon: Truck, title: 'Complimentary Delivery', desc: 'On all orders above ₹999' },
              { icon: Award, title: 'Archival Quality', desc: 'Acid-free 120gsm paper' },
              { icon: ShieldCheck, title: 'Enterprise Ready', desc: 'Custom laser engraving & embossing' },
              { icon: Heart, title: 'Artisanal Craft', desc: 'Handcrafted in Pune' },
            ].map((t, i) => (
              <div key={i} className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <t.icon className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">{t.title}</p>
                  <p className="text-[11px] text-white/55">{t.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">

          {/* Brand & Newsletter Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#173D32] border border-[#C7A451]/40">
                <span className="font-serif-display text-xl font-bold leading-none text-[#E8C878]">
                  S
                </span>
              </span>
              <span className="font-serif-display text-2xl font-bold tracking-tight text-white">
                Swipe4Gift<span className="text-accent font-sans">.</span>
              </span>
            </div>

            <p className="text-sm text-white/70 leading-relaxed max-w-md font-light">
              Designing luxury stationery, executive desk accoutrements, and custom corporate gift kits for modern organizations.
            </p>

            {/* Newsletter Box */}
            <div className="p-5 rounded-xl bg-white/[0.04] border border-white/10 space-y-3 max-w-md">
              <p className="text-[11px] uppercase font-semibold tracking-widest text-accent">Newsletter</p>
              <h4 className="font-serif-display text-base font-bold text-white">Subscribe to Private Editions</h4>
              <NewsletterSignup />
            </div>

          </div>

          {/* Navigation Links Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-5">Collections</h4>
              <ul className="space-y-3 text-sm">
                <li><Link to="/shop" className="text-white/70 hover:text-white transition-colors">All Collections</Link></li>
                <li><Link to="/shop?category=Notebooks" className="text-white/70 hover:text-white transition-colors">Executive Notebooks</Link></li>
                <li><Link to="/shop?category=Pens" className="text-white/70 hover:text-white transition-colors">Fountain Pens</Link></li>
                <li><Link to="/shop?category=Desk" className="text-white/70 hover:text-white transition-colors">Desk Accessories</Link></li>
                <li><Link to="/gift-builder" className="text-white/70 hover:text-white transition-colors">Custom Gift Boxes</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-5">Corporate</h4>
              <ul className="space-y-3 text-sm">
                <li><Link to="/b2b" className="text-white/70 hover:text-white transition-colors">B2B Wholesale</Link></li>
                <li><Link to="/b2b#inquiry" className="text-white/70 hover:text-white transition-colors">Bulk Quotes</Link></li>
                <li><Link to="/about" className="text-white/70 hover:text-white transition-colors">Brand Story</Link></li>
                <li><Link to="/about" className="text-white/70 hover:text-white transition-colors">Sustainability</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-5">Client Care</h4>
              <ul className="space-y-3 text-sm">
                <li><Link to="/shipping" className="text-white/70 hover:text-white transition-colors">Shipping & Returns</Link></li>
                <li><Link to="/privacy-policy" className="text-white/70 hover:text-white transition-colors">Privacy Policy</Link></li>
                <li><Link to="/terms" className="text-white/70 hover:text-white transition-colors">Terms of Service</Link></li>
                <li className="pt-2 text-xs text-white/50 space-y-1">
                  <a href="mailto:hello@swipe.co" className="flex items-center gap-2 text-white/80 hover:text-white transition-colors">
                    <Mail className="w-3.5 h-3.5 text-accent" /> hello@swipe.co
                  </a>
                </li>
              </ul>
            </div>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="mt-16 pt-8 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 relative z-10 text-xs text-white/50">
          <p>© {new Date().getFullYear()} Swipe Luxury Stationery Pvt. Ltd. All rights reserved.</p>
          <p className="flex items-center gap-1.5">
            Designed for Excellence with <Heart className="w-3.5 h-3.5 text-accent fill-accent" /> in Bengaluru
          </p>
        </div>
      </div>
    </footer>
  );
}
