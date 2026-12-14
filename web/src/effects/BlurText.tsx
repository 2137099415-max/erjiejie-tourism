import { useEffect, useState } from 'react';

/**
 * 逐词渐显标题（参考 React Bits · Blur Text / Split Text）
 * 挂载后按顺序淡入并轻微上移。
 */
export function BlurText({
  text,
  className = '',
  delay = 60,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setShow(true), 80);
    return () => clearTimeout(t);
  }, []);

  const lines = text.split('\n');

  return (
    <span className={`blur-text ${show ? 'is-in' : ''} ${className}`}>
      {lines.map((line, li) => (
        <span className="bt-line" key={li}>
          {line.split('').map((ch, i) => (
            <span
              className="bt-char"
              key={i}
              style={{ transitionDelay: `${li * 240 + i * delay}ms` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}