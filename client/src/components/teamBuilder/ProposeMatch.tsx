import type { Player } from '../../api/types';
import { btnPrimary, inputCls } from '../ui';
import type { Assignment } from './shared';
import { SaveError, type SaveMatch } from './useSaveMatch';

export interface Proposal {
    proposerId: string;
    reportedBy: string;
    winner: 'A' | 'B' | '';
}

export const EMPTY_PROPOSAL: Proposal = { proposerId: '', reportedBy: '', winner: '' };

interface FieldsProps {
    assign: Assignment;
    byId: Map<string, Player>;
    proposal: Proposal;
    onChange: (proposal: Proposal) => void;
}

function ProposalFields({ assign, byId, proposal, onChange }: FieldsProps) {
    const set = (change: Partial<Proposal>) => onChange({ ...proposal, ...change });
    return (
        <>
            <label htmlFor="proposer" className="text-xs text-slate-400">I am:</label>
            <select id="proposer" className={inputCls} value={proposal.proposerId} onChange={(e) => set({ proposerId: e.target.value })}>
                <option value="">Pick yourself...</option>
                {[...assign.a, ...assign.b].map((id) => (
                    <option key={id} value={id}>
                        {byId.get(id)?.displayName ?? id}
                    </option>
                ))}
            </select>
            <label htmlFor="reported-by" className="text-xs text-slate-400">Reported by:</label>
            <input
                id="reported-by"
                className={`${inputCls} w-40`}
                value={proposal.reportedBy}
                onChange={(e) => set({ reportedBy: e.target.value })}
                placeholder="your name (optional)"
            />
            <label htmlFor="claimed-winner" className="text-xs text-slate-400">Winner you claim:</label>
            <select
                id="claimed-winner"
                className={inputCls}
                value={proposal.winner}
                onChange={(e) => set({ winner: e.target.value as Proposal['winner'] })}
            >
                <option value="">Undecided (not played yet)</option>
                <option value="A">Team A</option>
                <option value="B">Team B</option>
            </select>
        </>
    );
}

export function ProposeMatch({
    save,
    teamsReady,
    ...fields
}: FieldsProps & { save: SaveMatch; teamsReady: boolean }) {
    const { proposerId, reportedBy, winner } = fields.proposal;
    const propose = () =>
        save.mutate({
            proposedWinner: winner || undefined,
            reportedBy: reportedBy.trim() || undefined,
            proposedByPlayerId: proposerId,
        });

    return (
        <div className="mt-4 border-t border-slate-800 pt-4">
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Propose this match</p>
            <p className="mb-3 text-xs text-slate-400">
                Propose this matchup as a game to play. Pick which player YOU are, non-admins can
                have one open proposal at a time, and you can delete your own proposal from the
                Matches tab. The lobby starts it from Discord with /match setup.
            </p>
            <div className="flex flex-wrap items-center gap-2">
                <ProposalFields {...fields} />
                <button type="button" className={btnPrimary} disabled={!teamsReady || !proposerId || save.isPending} onClick={propose}>
                    Propose match
                </button>
                {!teamsReady && <span className="text-xs text-slate-400">Both teams need a player.</span>}
                {teamsReady && !proposerId && (
                    <span className="text-xs text-slate-400">Pick which player you are.</span>
                )}
            </div>
            <SaveError save={save} />
        </div>
    );
}
