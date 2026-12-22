import { useState } from 'react';

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function TagChip({ tag, disabled, onRemove }: { tag: string; disabled: boolean; onRemove: () => void }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-xs text-slate-300">
            {tag}
            <button
                type="button"
                className="text-slate-400 hover:text-rose-300"
                onClick={onRemove}
                aria-label={`Remove tag ${tag}`}
                title="Remove tag"
                disabled={disabled}
            >
                ✕
            </button>
        </span>
    );
}

function ExistingTags({ tags, disabled, onPick }: { tags: string[]; disabled: boolean; onPick: (tag: string) => void }) {
    if (tags.length === 0) return null;
    return (
        <select
            value=""
            disabled={disabled}
            onChange={(e) => onPick(e.target.value)}
            className="rounded-full border border-dashed border-slate-700 bg-slate-950 px-2 py-0.5 text-xs text-slate-400"
            aria-label="Apply an existing tag"
            title="Apply an existing tag"
        >
            <option value="">+ tag...</option>
            {tags.map((t) => (
                <option key={t} value={t}>
                    {t}
                </option>
            ))}
        </select>
    );
}

function NewTag({ disabled, onCreate }: { disabled: boolean; onCreate: (tag: string) => void }) {
    const [draft, setDraft] = useState<string | null>(null);
    if (draft === null) {
        return (
            <button
                type="button"
                className="rounded-full border border-dashed border-slate-700 px-2 py-0.5 text-xs text-slate-400 hover:border-indigo-500 hover:text-indigo-300"
                onClick={() => setDraft('')}
                disabled={disabled}
                title="Create a brand-new tag"
            >
                ✚ new
            </button>
        );
    }
    const create = () => {
        setDraft(null);
        onCreate(draft.trim());
    };
    return (
        <input
            //biome-ignore lint/a11y/noAutofocus: only shown after pressing the new tag button
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    create();
                }
                if (e.key === 'Escape') setDraft(null);
            }}
            onBlur={create}
            aria-label="New tag"
            placeholder="new tag"
            disabled={disabled}
            className="w-24 rounded-full border border-dashed border-indigo-500/60 bg-transparent px-2 py-0.5 text-xs text-slate-200 placeholder:text-slate-400"
        />
    );
}

export function TagPicker({
    value,
    onChange,
    allTags,
    disabled = false,
    error,
}: {
    value: string[];
    onChange: (tags: string[]) => void;
    allTags: string[];
    disabled?: boolean;
    error?: string;
}) {
    const has = (tag: string) => value.some((t) => sameTag(t, tag));
    const add = (tag: string) => {
        if (!tag || has(tag)) return;
        //Reuses the roster's spelling, so "Main" and "main" cannot both exist
        onChange([...value, allTags.find((t) => sameTag(t, tag)) ?? tag]);
    };

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {value.map((t) => (
                <TagChip key={t} tag={t} disabled={disabled} onRemove={() => onChange(value.filter((x) => x !== t))} />
            ))}
            <ExistingTags tags={allTags.filter((t) => !has(t))} disabled={disabled} onPick={add} />
            <NewTag disabled={disabled} onCreate={add} />
            {error && <span role="alert" className="text-xs text-rose-400">{error}</span>}
        </div>
    );
}
