import type { ReactNode } from 'react';

export const fieldLabelCls = 'mb-1 block text-xs text-slate-400';

export function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
    return (
        //biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
        <label className={`block ${className}`}>
            <span className={fieldLabelCls}>{label}</span>
            {children}
        </label>
    );
}
