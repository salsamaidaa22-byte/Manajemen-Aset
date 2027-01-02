import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Package } from 'lucide-react';

/* ==================== Ambient Liquid Glass Backdrop (Scroll Parallax) ==================== */
export function LiquidBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none no-print"
    >
      <div className="scroll-parallax-mid absolute -top-28 -left-24">
        <div className="liquid-orb-a w-[480px] h-[480px] rounded-full bg-indigo-500/22 blur-[96px]" />
      </div>
      <div className="scroll-parallax-slow absolute top-10 -right-28">
        <div className="liquid-orb-b w-[440px] h-[440px] rounded-full bg-blue-500/20 blur-[92px]" />
      </div>
      <div className="scroll-parallax-rev absolute -bottom-32 left-1/3">
        <div className="liquid-orb-a w-[520px] h-[520px] rounded-full bg-indigo-600/16 blur-[110px]" />
      </div>
      <div className="scroll-parallax-slow absolute bottom-16 right-1/4">
        <div className="liquid-orb-b w-[320px] h-[320px] rounded-full bg-sky-400/16 blur-[84px]" />
      </div>
      {/* Subtle architectural dot matrix with gentle scroll drift */}
      <div className="scroll-parallax-slow absolute -inset-y-24 inset-x-0 bg-[radial-gradient(#3730A3_0.8px,transparent_0.8px)] [background-size:28px_28px] opacity-[0.045]" />
    </div>
  );
}

/* ==================== Scroll-Driven Motion Controller ==================== */
export function useScrollDrivenMotion(resetKey?: string) {
  useEffect(() => {
    let rafId = 0;

    const applyScrollVars = () => {
      rafId = 0;
      const scrollY = window.scrollY || 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = doc.scrollHeight <= window.innerHeight + 8 ? 0 : Math.min(1, Math.max(0, scrollY / maxScroll));
      doc.style.setProperty('--scroll-p', progress.toFixed(4));
      doc.style.setProperty('--scroll-y', `${Math.min(scrollY, 2400).toFixed(1)}px`);
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(applyScrollVars);
    };

    applyScrollVars();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [resetKey]);
}

/* ==================== Top Liquid Scroll Progress Bar ==================== */
export function ScrollProgressBar() {
  return <div aria-hidden="true" className="scroll-progress-bar no-print" />;
}

/* ==================== Global Spotlight Pointer Tracking ==================== */
export function useGlobalSpotlightTracker() {
  useEffect(() => {
    function handleMove(e: PointerEvent) {
      const target = (e.target as HTMLElement | null)?.closest?.(
        '.spotlight-card',
      ) as HTMLElement | null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      target.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    }
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, []);
}

/* ==================== Spotlight Card Component ==================== */
interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  liquid?: boolean;
  onClick?: () => void;
  as?: 'div' | 'section' | 'article';
}

export function SpotlightCard({
  children,
  className = '',
  liquid = false,
  onClick,
  as = 'div',
}: SpotlightCardProps) {
  const Component = as;
  return (
    <Component
      onClick={onClick}
      className={`spotlight-card scroll-driven-card ${liquid ? 'liquid-glass' : 'glass-panel'} rounded-2xl ${className}`}
    >
      {children}
    </Component>
  );
}

/* ==================== Scroll Reveal Component ==================== */
interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: 0 | 1 | 2 | 3 | 4 | 5;
}

export function ScrollReveal({
  children,
  className = '',
  delay = 0,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Immediately show elements already inside viewport on mount
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 1.05) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const delayClass = delay > 0 ? `reveal-delay-${delay}` : '';
  return (
    <div
      ref={ref}
      className={`scroll-reveal ${visible ? 'is-revealed' : ''} ${delayClass} ${className}`}
    >
      {children}
    </div>
  );
}

/* ==================== Fly-to-Card Engine ==================== */
interface FlyParticle {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  label?: string;
}

interface FlyToCardContextValue {
  fly: (options: {
    sourceEl?: HTMLElement | null;
    sourceRect?: DOMRect | null;
    targetId: string;
    label?: string;
  }) => void;
}

const FlyToCardContext = createContext<FlyToCardContextValue>({
  fly: () => {},
});

export function useFlyToCard() {
  return useContext(FlyToCardContext);
}

function FlyProjectile({
  particle,
  onDone,
}: {
  particle: FlyParticle;
  onDone: (id: number) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) {
      onDone(particle.id);
      return;
    }

    // Arc keyframes for liquid curved fly-to-card motion
    const midX = particle.dx * 0.48;
    const midY = particle.dy * 0.32 - 58;

    const anim = el.animate(
      [
        {
          transform: 'translate3d(0, 0, 0) scale(1)',
          opacity: 0.96,
        },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(1.12)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate3d(${particle.dx}px, ${particle.dy}px, 0) scale(0.32)`,
          opacity: 0.15,
        },
      ],
      {
        duration: 620,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      },
    );

    anim.onfinish = () => onDone(particle.id);
    const safety = window.setTimeout(() => onDone(particle.id), 720);
    return () => {
      window.clearTimeout(safety);
      anim.cancel();
    };
  }, [particle, onDone]);

  return (
    <div
      ref={elRef}
      style={{
        position: 'fixed',
        left: particle.startX,
        top: particle.startY,
        transform: 'translate(-50%, -50%)',
        zIndex: 9999,
        pointerEvents: 'none',
      }}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white text-[11px] font-semibold shadow-[0_10px_28px_-4px_rgba(67,56,202,0.55)] border border-white/40 whitespace-nowrap"
    >
      <Package className="w-3.5 h-3.5 shrink-0" />
      {particle.label && <span className="max-w-[140px] truncate">{particle.label}</span>}
    </div>
  );
}

export function FlyToCardProvider({ children }: { children: ReactNode }) {
  const [particles, setParticles] = useState<FlyParticle[]>([]);
  const nextIdRef = useRef(1);

  const handleDone = useCallback((id: number) => {
    setParticles((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const fly = useCallback(
    ({
      sourceEl,
      sourceRect,
      targetId,
      label,
    }: {
      sourceEl?: HTMLElement | null;
      sourceRect?: DOMRect | null;
      targetId: string;
      label?: string;
    }) => {
      if (typeof window === 'undefined') return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      const fromRect =
        sourceRect ||
        sourceEl?.getBoundingClientRect() ||
        new DOMRect(window.innerWidth * 0.5, window.innerHeight * 0.45, 0, 0);
      const toRect = targetEl.getBoundingClientRect();

      if (toRect.width === 0 && toRect.height === 0) return;

      const startX = fromRect.left + fromRect.width / 2;
      const startY = fromRect.top + fromRect.height / 2;
      const endX = toRect.left + toRect.width / 2;
      const endY = toRect.top + toRect.height / 2;

      const id = nextIdRef.current++;
      setParticles((prev) => [
        ...prev.slice(-6),
        {
          id,
          startX,
          startY,
          dx: endX - startX,
          dy: endY - startY,
          label,
        },
      ]);

      window.setTimeout(() => {
        targetEl.classList.remove('fly-target-pulse');
        // Force reflow so pulse restarts cleanly on rapid actions
        void targetEl.offsetWidth;
        targetEl.classList.add('fly-target-pulse');
        window.setTimeout(() => targetEl.classList.remove('fly-target-pulse'), 520);
      }, 540);
    },
    [],
  );

  return (
    <FlyToCardContext.Provider value={{ fly }}>
      {children}
      {particles.map((p) => (
        <FlyProjectile key={p.id} particle={p} onDone={handleDone} />
      ))}
    </FlyToCardContext.Provider>
  );
}
