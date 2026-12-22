import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, getPlayers, injectManualPlayer } from '../../api/client';
import { DIVISIONS, TIERS, type Division, type Tier } from '../../api/types';
import { collectTags } from '../../lib/tags';
import { Field, fieldLabelCls } from '../Field';
import { NumberInput } from '../NumberInput';
import { TagPicker } from '../TagPicker';
import { Card, btnGhost, btnPrimary, inputCls } from '../ui';

interface Rank {
    tier: Tier;
    division: Division;
    leaguePoints: number;
}

const hasNoDivisions = (tier: Tier) => tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER';

function options(values: readonly string[]) {
    return values.map((value) => (
        <option key={value} value={value}>
            {value}
        </option>
    ));
}

function RankFields({ rank, onChange }: { rank: Rank; onChange: (rank: Rank) => void }) {
    return (
        <div className="grid grid-cols-3 gap-2">
            <Field label="Tier">
                <select className={inputCls} value={rank.tier} onChange={(e) => onChange({ ...rank, tier: e.target.value as Tier })}>
                    {options(TIERS)}
                </select>
            </Field>
            <Field label="Division">
                <select
                    className={inputCls}
                    value={rank.division}
                    disabled={hasNoDivisions(rank.tier)}
                    onChange={(e) => onChange({ ...rank, division: e.target.value as Division })}
                >
                    {options(DIVISIONS)}
                </select>
            </Field>
            <Field label="LP">
                <NumberInput
                    className={inputCls}
                    value={rank.leaguePoints}
                    max={2000}
                    onChange={(leaguePoints) => onChange({ ...rank, leaguePoints })}
                />
            </Field>
        </div>
    );
}

function useManualAdd() {
    const qc = useQueryClient();
    const [displayName, setDisplayName] = useState('');
    const [mode, setMode] = useState<'rank' | 'mmr'>('rank');
    const [rank, setRank] = useState<Rank>({ tier: 'SILVER', division: 'II', leaguePoints: 50 });
    const [mmr, setMmr] = useState(1000);
    const [tags, setTags] = useState<string[]>([]);

    const strength =
        mode === 'mmr' ? { mmr } : { rank: { ...rank, division: hasNoDivisions(rank.tier) ? undefined : rank.division } };
    const add = useMutation({
        mutationFn: () => injectManualPlayer({ displayName: displayName.trim(), tags, ...strength }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['players'] });
            setDisplayName('');
            setTags([]);
        },
    });
    return { displayName, setDisplayName, mode, setMode, rank, setRank, mmr, setMmr, tags, setTags, add };
}

export function ManualAdd() {
    const { data: players } = useQuery({ queryKey: ['players'], queryFn: getPlayers });
    const { displayName, setDisplayName, mode, setMode, rank, setRank, mmr, setMmr, tags, setTags, add } = useManualAdd();
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (displayName.trim()) add.mutate();
    };

    return (
        <Card>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Add manually</h3>
            <form className="space-y-3" onSubmit={submit}>
                <Field label="Display name">
                    <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="ScuttleEnjoyer" />
                </Field>
                <div className="flex gap-2">
                    <button
                        type="button"
                        aria-pressed={mode === 'rank'}
                        className={mode === 'rank' ? btnPrimary : btnGhost}
                        onClick={() => setMode('rank')}
                    >
                        By rank
                    </button>
                    <button
                        type="button"
                        aria-pressed={mode === 'mmr'}
                        className={mode === 'mmr' ? btnPrimary : btnGhost}
                        onClick={() => setMode('mmr')}
                    >
                        By raw MMR
                    </button>
                </div>
                {mode === 'rank' ? (
                    <RankFields rank={rank} onChange={setRank} />
                ) : (
                    <Field label="Raw MMR (0-6000)">
                        <NumberInput className={inputCls} value={mmr} max={6000} onChange={setMmr} />
                    </Field>
                )}
                <fieldset>
                    <legend className={fieldLabelCls}>Tags (optional)</legend>
                    <TagPicker value={tags} onChange={setTags} allTags={collectTags(players ?? [])} />
                </fieldset>
                <button type="submit" className={btnPrimary} disabled={add.isPending}>
                    {add.isPending ? 'Adding...' : 'Add player'}
                </button>
                {add.isError && <p role="alert" className="text-sm text-rose-400">{apiErrorMessage(add.error)}</p>}
            </form>
        </Card>
    );
}
