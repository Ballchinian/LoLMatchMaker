import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, cancelMatch, confirmMatch, deleteMatch, getProposalToken } from '../../api/client';
import type { MatchRecord } from '../../api/types';
import { usePrivileged } from '../../lib/usePrivileged';
import { askFirst, compactBtn } from './shared';

function useOpenMatchActions(id: string) {
    const qc = useQueryClient();
    const refreshMatches = () => qc.invalidateQueries({ queryKey: ['matches'] });
    const confirm = useMutation({
        mutationFn: (winner: 'A' | 'B') => confirmMatch(id, winner),
        onSuccess: () => {
            refreshMatches();
            qc.invalidateQueries({ queryKey: ['players'] });
        },
    });
    const discard = useMutation({ mutationFn: () => deleteMatch(id), onSuccess: refreshMatches });
    const cancel = useMutation({ mutationFn: () => cancelMatch(id), onSuccess: refreshMatches });
    return { confirm, discard, cancel, error: confirm.error ?? discard.error ?? cancel.error };
}

type Actions = ReturnType<typeof useOpenMatchActions>;

function DeleteButton({ discard, question, label, className = '' }: {
    discard: Actions['discard'];
    question: string;
    label: string;
    className?: string;
}) {
    return (
        <button
            type="button"
            className={`${compactBtn} ${className} border-rose-800/60 text-rose-300`}
            disabled={discard.isPending}
            onClick={askFirst(question, discard.mutate)}
        >
            {discard.isPending ? 'Deleting...' : label}
        </button>
    );
}

function AdminActions({ inProgress, actions }: { inProgress: boolean; actions: Actions }) {
    const { confirm, discard, cancel } = actions;
    return (
        <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-wide text-slate-400">Who won?</span>
            {(['A', 'B'] as const).map((side) => (
                <button
                    type="button"
                    key={side}
                    className={compactBtn}
                    disabled={confirm.isPending}
                    onClick={askFirst(
                        `Confirm Team ${side} won? MMR is applied immediately (you can reverse it later).`,
                        () => confirm.mutate(side),
                    )}
                >
                    Team {side}
                </button>
            ))}
            {inProgress && (
                <button
                    type="button"
                    className={`${compactBtn} ml-auto border-amber-800/60 text-amber-300`}
                    disabled={cancel.isPending}
                    onClick={askFirst(
                        'Cancel this in-progress game? It returns to Proposed (nothing is deleted) so it can be restarted, confirmed, or deleted later.',
                        cancel.mutate,
                    )}
                >
                    {cancel.isPending ? 'Cancelling...' : 'Cancel match'}
                </button>
            )}
            <DeleteButton
                discard={discard}
                className={inProgress ? '' : 'ml-auto'}
                label="Delete match"
                question={
                    inProgress
                        ? 'Delete this IN-PROGRESS match? This voids the game entirely (no MMR was applied) and removes it. Normally you should Cancel or Confirm instead.'
                        : 'Delete this proposed match? This removes it entirely.'
                }
            />
        </div>
    );
}

function ProposerActions({ discard }: { discard: Actions['discard'] }) {
    return (
        <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-slate-400">Your proposal, awaiting the lobby/an admin.</p>
            <DeleteButton
                discard={discard}
                className="ml-auto"
                label="Delete my proposal"
                question="Delete your proposal? You can propose a new match afterwards."
            />
        </div>
    );
}

function WaitingNote({ inProgress }: { inProgress: boolean }) {
    return (
        <p className="mt-4 text-sm text-slate-400">
            {inProgress
                ? 'Being played on Discord. Confirm or cancel it from there (or as an admin).'
                : 'Awaiting an admin to confirm the winner.'}
        </p>
    );
}

export function OpenMatchActions({ match }: { match: MatchRecord }) {
    const privileged = usePrivileged();
    const actions = useOpenMatchActions(match._id);
    const inProgress = match.status === 'inProgress';
    const proposedHere = getProposalToken(match._id) !== null;

    return (
        <>
            {privileged ? (
                <AdminActions inProgress={inProgress} actions={actions} />
            ) : proposedHere && !inProgress ? (
                <ProposerActions discard={actions.discard} />
            ) : (
                <WaitingNote inProgress={inProgress} />
            )}
            {actions.error && <p role="alert" className="mt-2 text-sm text-rose-400">{apiErrorMessage(actions.error)}</p>}
        </>
    );
}
