import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

/** Subtle fade-up on scroll; disabled entirely when the user prefers reduced motion. */
export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, delay }}
      style={{ height: '100%' }} // cards in a row keep equal heights
    >
      {children}
    </motion.div>
  );
}
