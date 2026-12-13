import type { CSSProperties, ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";

type MotionShellProps = {
  pageKey: string;
  enabled: boolean;
  speed?: number;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
};

export function MotionShell({ pageKey, enabled, speed = 1, className, style, children }: MotionShellProps) {
  const systemReducedMotion = useReducedMotion();
  const active = enabled && !systemReducedMotion;
  // The full-screen map contains viewport-fixed controls; never transform its
  // page root because that would change the containing block for fixed layers.
  const canTranslate = active && pageKey !== "map";
  const duration = Math.min(0.72, Math.max(0.18, 0.48 * Math.min(1.6, Math.max(0.5, speed))));

  return (
    <MotionConfig reducedMotion="user" transition={{ duration, ease: [0.22, 0.72, 0.24, 1] }}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={pageKey}
          className={className}
          style={style}
          initial={active ? (canTranslate ? { opacity: 0, y: 14 } : { opacity: 0 }) : false}
          animate={canTranslate ? { opacity: 1, y: 0 } : { opacity: 1 }}
          exit={active ? (canTranslate ? { opacity: 0, y: -8 } : { opacity: 0 }) : { opacity: 1 }}
          transition={{ duration, ease: [0.22, 0.72, 0.24, 1] }}
        >
          {children}
        </motion.main>
      </AnimatePresence>
    </MotionConfig>
  );
}
