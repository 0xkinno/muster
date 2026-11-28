import { type HTMLAttributes, type PointerEvent } from "react";

/** Paper glass card. The Iris edge glow follows the pointer through two CSS variables. */
export function Card({ className = "", onPointerMove, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
    onPointerMove?.(e);
  };
  return <div className={`card ${className}`} onPointerMove={move} {...rest} />;
}
