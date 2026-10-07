import { motion, useReducedMotion } from 'motion/react';
import { ReactNode } from 'react';

interface RevealProps {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: 'div' | 'section';
  id?: string;
}

/**
 * Scroll-triggered fade/slide-up used across editorial sections. Respects
 * prefers-reduced-motion (motion's useReducedMotion) by skipping the
 * transform entirely, not just shortening it.
 */
export const Reveal = ({ children, delay = 0, className, as = 'div', id }: RevealProps) => {
  const shouldReduceMotion = useReducedMotion();
  const Component = motion[as];

  return (
    <Component
      id={id}
      className={className}
      initial={shouldReduceMotion ? undefined : { opacity: 0, y: 16 }}
      whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Component>
  );
};
