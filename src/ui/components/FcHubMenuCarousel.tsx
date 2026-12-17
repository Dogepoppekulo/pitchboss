import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';

export interface FcHubCardItem {
  id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  preview: React.ReactNode;
}

interface FcHubMenuCarouselProps {
  items: FcHubCardItem[];
  onEnter: (id: string) => void;
  initialSelectedId?: string;
}

export const FcHubMenuCarousel: React.FC<FcHubMenuCarouselProps> = ({
  items,
  onEnter,
  initialSelectedId,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    () => initialSelectedId ?? items[0]?.id ?? ''
  );
  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeItem = items.find((it) => it.id === selectedId) ?? items[0];

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center py-2">
      <div className="relative w-full flex items-center justify-center">
        {items.length > 3 && (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollRail(-1)}
            className="hidden lg:inline-flex shrink-0 h-10 w-10 items-center justify-center text-white/80 hover:text-white transition mr-2"
          >
            <ChevronLeft className="h-6 w-6 text-white" />
          </button>
        )}

        <LayoutGroup id="fc-hub-carousel">
          <div
            ref={railRef}
            className="flex items-stretch gap-5 overflow-x-auto py-3 px-2 max-w-full scrollbar-none"
          >
            {items.map((item, idx) => {
              const isSelected = activeItem?.id === item.id;
              return (
                <motion.button
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  type="button"
                  onMouseEnter={() => setSelectedId(item.id)}
                  onFocus={() => setSelectedId(item.id)}
                  onClick={() => onEnter(item.id)}
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{
                    opacity: isSelected ? 1 : 0.88,
                    y: 0,
                    scale: isSelected ? 1.018 : 1,
                  }}
                  whileHover={{ y: -5, scale: 1.024, opacity: 1 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{
                    type: 'spring',
                    stiffness: 320,
                    damping: 28,
                    mass: 0.8,
                    opacity: { duration: 0.2, delay: Math.min(idx * 0.035, 0.18) },
                  }}
                  className={`relative fc-hub-card w-[275px] sm:w-[300px] xl:w-[325px] h-[390px] xl:h-[430px] shrink-0 p-6 flex flex-col justify-between text-center cursor-pointer overflow-hidden ${
                    isSelected ? 'fc-selected-card' : ''
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="fc-hub-card-glow"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="pointer-events-none absolute top-0 left-6 right-6 h-0.5 rounded-full bg-gradient-to-r from-sky-400 via-teal-300 to-emerald-400 shadow-[0_0_12px_rgba(45,212,191,0.8)]"
                      aria-hidden="true"
                    />
                  )}

                  <div className="space-y-1">
                    <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <div className="text-xs font-semibold text-teal-300 truncate">
                        {item.subtitle}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col items-center justify-center w-full py-3">
                    {item.preview}
                  </div>

                  <div className="h-1" aria-hidden="true" />
                </motion.button>
              );
            })}
          </div>
        </LayoutGroup>

        {items.length > 3 && (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scrollRail(1)}
            className="hidden lg:inline-flex shrink-0 h-10 w-10 items-center justify-center text-white/80 hover:text-white transition ml-2"
          >
            <ChevronRight className="h-6 w-6 text-white" />
          </button>
        )}
      </div>
    </div>
  );
};
