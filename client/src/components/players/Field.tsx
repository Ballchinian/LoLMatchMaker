import type { ReactNode } from 'react';

export function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
    return (
        <div className={className}>
            <label className="mb-1 block text-xs text-slate-400">{label}</label>
            {children}
        </div>
    );
}
