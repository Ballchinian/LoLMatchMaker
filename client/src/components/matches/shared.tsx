import type { ReactNode } from 'react';

export const compactBtn = 'rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 disabled:opacity-50';

export function StatusBadge({ tone, children }: { tone: string; children: ReactNode }) {
    return <span className={`rounded-full border px-2 py-0.5 font-semibold ${tone}`}>{children}</span>;
}

export function askFirst(question: string, action: () => void) {
    return () => {
        if (window.confirm(question)) action();
    };
}
