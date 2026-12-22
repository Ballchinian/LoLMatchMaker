import type { ReactNode } from 'react';

export const fieldLabelCls = 'mb-1 block text-xs text-slate-400';

export function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
    return (
        <label className={`block ${className}`}>
            <span className={fieldLabelCls}>{label}</span>
            {children}
        </label>
    );
}
