'use client';

import { useEffect, useRef, useState } from 'react';

type Point = { x: number; y: number };

export function SignaturePad({
  label,
  clearLabel,
  onChange,
}: {
  label: string;
  clearLabel: string;
  onChange: (dataUrl: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const last = useRef<Point | null>(null);
  const inkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const width = Math.max(280, Math.floor(parent.clientWidth));
      const height = 160;
      const ratio = window.devicePixelRatio || 1;
      const prev = canvas.toDataURL('image/png');
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#071F5E';
      ctx.lineWidth = 2.5;
      if (hasInk && prev.startsWith('data:image/png')) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, width, height);
        img.src = prev;
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
    // only size on mount / ink flag for restore is optional — empty pad on resize is ok
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pointFromEvent(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function emit() {
    const canvas = canvasRef.current;
    if (!canvas || !inkRef.current) {
      onChange(null);
      return;
    }
    onChange(canvas.toDataURL('image/png'));
  }

  function clear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    inkRef.current = false;
    setHasInk(false);
    onChange(null);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#071F5E]">{label}</p>
        <button
          type="button"
          onClick={clear}
          className="text-xs font-semibold text-[#009179] underline-offset-2 hover:underline"
        >
          {clearLabel}
        </button>
      </div>
      <div className="mt-1 overflow-hidden rounded-xl border border-[#071F5E]/20 bg-white touch-none">
        <canvas
          ref={canvasRef}
          className="block h-40 w-full cursor-crosshair touch-none"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drawing.current = true;
            last.current = pointFromEvent(event);
          }}
          onPointerMove={(event) => {
            if (!drawing.current || !canvasRef.current) return;
            const ctx = canvasRef.current.getContext('2d');
            if (!ctx || !last.current) return;
            const next = pointFromEvent(event);
            ctx.beginPath();
            ctx.moveTo(last.current.x, last.current.y);
            ctx.lineTo(next.x, next.y);
            ctx.stroke();
            last.current = next;
            if (!inkRef.current) {
              inkRef.current = true;
              setHasInk(true);
            }
          }}
          onPointerUp={() => {
            drawing.current = false;
            last.current = null;
            emit();
          }}
          onPointerCancel={() => {
            drawing.current = false;
            last.current = null;
            emit();
          }}
        />
      </div>
    </div>
  );
}
