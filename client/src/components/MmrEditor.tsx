import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, updatePlayerMmr } from '../api/client';
import type { Player } from '../api/types';
import { NumberInput } from './NumberInput';

type MmrValues = Parameters<typeof updatePlayerMmr>[1];

function MmrField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
    return (
        <label className="flex items-center gap-1 text-slate-400">
            {label}
            <NumberInput
                className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100 outline-none focus:border-indigo-500"
                value={value}
                max={6000}
                onChange={onChange}
            />
        </label>
    );
}

function MmrForm({
    player,
    saving,
    error,
    onSave,
    onCancel,
}: {
    player: Player;
    saving: boolean;
    error: string | null;
    onSave: (values: MmrValues) => void;
    onCancel: () => void;
}) {
    const [seedMMR, setSeedMMR] = useState(player.seedMMR);
    const [mmr, setMmr] = useState(player.mmr);
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ seedMMR, mmr });
    };
    return (
        <form className="flex flex-wrap items-center gap-2 text-xs" onSubmit={submit}>
            <MmrField label="Seed" value={seedMMR} onChange={setSeedMMR} />
            <MmrField label="Current" value={mmr} onChange={setMmr} />
            <button
                type="submit"
                className="rounded bg-indigo-600 px-2 py-0.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                disabled={saving}
            >
                {saving ? 'Saving...' : 'Save'}
            </button>
            <button type="button" className="text-slate-400 hover:text-white" onClick={onCancel}>
                Cancel
            </button>
            {error && <span className="text-rose-400">{error}</span>}
        </form>
    );
}

export function MmrEditor({ player }: { player: Player }) {
    const qc = useQueryClient();
    const [open, setOpen] = useState(false);
    const save = useMutation({
        mutationFn: (values: MmrValues) => updatePlayerMmr(player.id, values),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['players'] });
            setOpen(false);
        },
    });

    if (!open) {
        return (
            <button type="button" className="text-xs text-slate-400 hover:text-indigo-300" onClick={() => setOpen(true)}>
                ✎ edit MMR
            </button>
        );
    }
    return (
        <MmrForm
            player={player}
            saving={save.isPending}
            error={save.isError ? apiErrorMessage(save.error) : null}
            onSave={save.mutate}
            onCancel={() => setOpen(false)}
        />
    );
}
