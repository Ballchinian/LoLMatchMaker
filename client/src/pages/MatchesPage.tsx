import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage, getMatches } from '../api/client';
import type { MatchRecord } from '../api/types';
import { HistoryCard } from '../components/matches/HistoryCard';
import { OpenMatchCard } from '../components/matches/OpenMatchCard';
import { Card } from '../components/ui';

const isOpen = (m: MatchRecord) => m.status === 'pending' || m.status === 'inProgress';

function latestConfirmed(matches: MatchRecord[]): MatchRecord | undefined {
    const time = (m: MatchRecord) => new Date(m.confirmedAt ?? m.createdAt).getTime();
    return matches.filter((m) => m.status === 'confirmed').sort((a, b) => time(b) - time(a))[0];
}

function Section({ title, tone, children }: { title: string; tone: string; children: ReactNode }) {
    return (
        <section className="space-y-4">
            <h2 className={`text-sm font-semibold uppercase tracking-wide ${tone}`}>{title}</h2>
            {children}
        </section>
    );
}

export default function MatchesPage() {
    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['matches'],
        queryFn: getMatches,
        //Open games also change state on Discord
        refetchInterval: (q) => ((q.state.data ?? []).some(isOpen) ? 5_000 : false),
    });

    if (isLoading) return <Card>Loading match history...</Card>;
    if (isError) return <Card><span role="alert" className="text-rose-400">{apiErrorMessage(error)}</span></Card>;
    if (!data || data.length === 0)
        return (
            <Card>
                <span className="text-slate-400">No games yet. Build teams and confirm or save a result.</span>
            </Card>
        );

    const open = data.filter(isOpen);
    const latest = latestConfirmed(data);
    const earlier = data.filter((m) => !isOpen(m) && m !== latest);

    return (
        <div className="space-y-6">
            {open.length > 0 && (
                <Section title={`Open (${open.length})`} tone="text-amber-400">
                    {open.map((m) => <OpenMatchCard key={m._id} match={m} />)}
                </Section>
            )}
            {latest && (
                <Section title="Latest result" tone="text-emerald-400">
                    <div className="rounded-2xl ring-1 ring-emerald-700/40">
                        <HistoryCard match={latest} />
                    </div>
                </Section>
            )}
            <Section title={`History (${earlier.length})`} tone="text-slate-400">
                {earlier.length === 0 && (
                    <Card><span className="text-slate-400">{latest ? 'No earlier games.' : 'No confirmed games yet.'}</span></Card>
                )}
                {earlier.map((m) => <HistoryCard key={m._id} match={m} />)}
            </Section>
        </div>
    );
}
