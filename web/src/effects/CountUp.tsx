import { useEffect, useRef, useState } from 'react';

/**
 * 数字滚动（参考 React Bits · Count Up）
 * 从 0 平滑增长到目标值，支持小数与千分位。
 */
export function CountUp({
  to,
  duration = 1400,
  decimals = 0,
  suffix = '',
  prefix = '',
  className = '',
}: {
  to: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);
  const hostRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    // 减少动画偏好的用户直接显示终值
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(to);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || startedRef.current) return;
        startedRef.current = true;
        const t0 = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / duration);
          // easeOutCubic
          const eased = 1 - Math.pow(1 - p, 3);
          setValue(to * eased);
          if (p < 1) requestAnimationFrame(tick);
          else setValue(to);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [to, duration]);

  const shown = value.toFixed(decimals);
  const formatted = decimals === 0 ? Number(shown).toLocaleString('zh-CN') : shown;

  return (
    <span ref={hostRef} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}