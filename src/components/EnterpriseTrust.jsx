import { ShieldCheck, FileText, Award, UserCheck, Truck, Lock } from 'lucide-react';
import Reveal from './Reveal';

export default function EnterpriseTrust() {
  const trustFeatures = [
    { icon: FileText, title: 'GST Compliant Invoicing', desc: 'Instant tax invoice generation with input tax credit for corporate entities.' },
    { icon: ShieldCheck, title: 'ISO 9001 Quality Assured', desc: 'Archival grade acid-free paper and precision laser etching standards.' },
    { icon: UserCheck, title: 'Dedicated Account Manager', desc: 'Direct WhatsApp & phone line with a senior corporate gifting strategist.' },
    { icon: Truck, title: 'Nationwide Multi-Desk Delivery', desc: 'White-glove fulfillment directly to employee home addresses or regional offices.' },
    { icon: Award, title: 'PAN Verified Enterprise', desc: 'Fully compliant B2B vendor onboarded with major financial institutions.' },
    { icon: Lock, title: 'Encrypted Security', desc: 'Bank-level 256-bit SSL transaction encryption and data privacy compliance.' },
  ];

  return (
    <section className="py-20 md:py-24 bg-secondary/40 border-y border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal className="text-center max-w-2xl mx-auto mb-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Enterprise Standards
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">Built for Corporate Procurement</h2>
          <p className="text-muted-foreground text-sm sm:text-base">
            Trusted by procurement teams, startups, and enterprises across India.
          </p>
        </Reveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {trustFeatures.map((feat, idx) => (
            <Reveal key={idx} delay={idx * 50}>
              <div className="p-6 rounded-xl bg-card border border-border hover:border-accent/60 transition-colors space-y-3 h-full">
                <div className="w-10 h-10 rounded-lg bg-accent-soft border border-accent/20 flex items-center justify-center text-accent">
                  <feat.icon className="w-5 h-5" />
                </div>
                <h3 className="font-serif-display text-base font-bold text-foreground">{feat.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{feat.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
