import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, injectRiotPlayer, searchPlayer } from '../../api/client';
import type { SearchResult } from '../../api/types';
import { Field } from '../Field';
import { Card, btnGhost, btnPrimary, inputCls } from '../ui';

function rankSummary({ rank, recent }: SearchResult['profile']): string {
    const standing = rank ? `${rank.tier} ${rank.division} · ${rank.leaguePoints} LP` : 'Unranked';
    return recent ? `${standing} · ${Math.round(recent.winRate * 100)}% WR over ${recent.games} games` : standing;
}

function ProfilePreview({ profile, preview }: SearchResult) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
                <p className="font-semibold text-white">{preview.displayName}</p>
                <p className="text-xs text-slate-400">{rankSummary(profile)}</p>
            </div>
            <div className="text-right">
                <p className="text-xs text-slate-400">Seed MMR</p>
                <p className="text-lg font-bold text-indigo-300">{preview.seedMMR}</p>
            </div>
        </div>
    );
}

function useRiotSearch() {
    const qc = useQueryClient();
    const [gameName, setGameName] = useState('');
    const [tagLine, setTagLine] = useState('');
    const [result, setResult] = useState<SearchResult | null>(null);

    const search = useMutation({
        mutationFn: () => searchPlayer(gameName.trim(), tagLine.trim()),
        onSuccess: setResult,
    });
    const inject = useMutation({
        mutationFn: ({ gameName, tagLine }: SearchResult['profile']) => injectRiotPlayer(gameName, tagLine),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['players'] });
            setResult(null);
            setGameName('');
            setTagLine('');
        },
    });
    return { gameName, setGameName, tagLine, setTagLine, result, search, inject };
}

function InjectPlayer({ result, inject }: { result: SearchResult; inject: ReturnType<typeof useRiotSearch>['inject'] }) {
    return (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <ProfilePreview {...result} />
            {result.alreadyInjected ? (
                <p className="mt-3 text-sm text-amber-400">
                    Already injected. Players can't be reuploaded.
                </p>
            ) : (
                <button type="button" className={`${btnPrimary} mt-3`} disabled={inject.isPending} onClick={() => inject.mutate(result.profile)}>
                    {inject.isPending ? 'Injecting...' : 'Inject player'}
                </button>
            )}
            {inject.isError && <p role="alert" className="mt-2 text-sm text-rose-400">{apiErrorMessage(inject.error)}</p>}
        </div>
    );
}

export function RiotSearch() {
    const { gameName, setGameName, tagLine, setTagLine, result, search, inject } = useRiotSearch();
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (gameName.trim() && tagLine.trim()) search.mutate();
    };

    return (
        <Card>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
                Search &amp; inject from Riot
            </h3>
            <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
                <Field label="Game name" className="flex-1 min-w-[160px]">
                    <input className={inputCls} value={gameName} onChange={(e) => setGameName(e.target.value)} placeholder="Faker" />
                </Field>
                <Field label="Tag" className="w-28">
                    <input className={inputCls} value={tagLine} onChange={(e) => setTagLine(e.target.value)} placeholder="KR1" />
                </Field>
                <button type="submit" className={btnGhost} disabled={search.isPending}>
                    {search.isPending ? 'Searching...' : 'Search'}
                </button>
            </form>
            {search.isError && <p role="alert" className="mt-3 text-sm text-rose-400">{apiErrorMessage(search.error)}</p>}
            {result && <InjectPlayer result={result} inject={inject} />}
        </Card>
    );
}
