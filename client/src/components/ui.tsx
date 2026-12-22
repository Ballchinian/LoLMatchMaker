import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    return (
        <div className={`rounded-2xl border border-slate-800 bg-slate-900/50 p-5 ${className}`}>{children}</div>
    );
}

export const btnPrimary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50';

export const btnGhost = 'rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 disabled:opacity-50';

//text-base below sm: anything under 16px makes iOS Safari zoom in on focus
export const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-base text-slate-100 sm:text-sm';
