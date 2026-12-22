import { useState } from 'react';
import type { Player } from '../../api/types';
import { useSelection, type ConstraintType } from '../../store/useSelection';
import { Card, btnGhost, inputCls } from '../ui';

const CHIP: Record<ConstraintType, { sign: string; tone: string }> = {
    same: { sign: '=', tone: 'border-emerald-700/50 bg-emerald-900/30 text-emerald-200' },
    opposite: { sign: '⨯', tone: 'border-rose-700/50 bg-rose-900/30 text-rose-200' },
};

interface NameProps {
    nameOf: (id: string) => string;
}

function PlayerSelect({
    label,
    value,
    onChange,
    nameOf,
}: NameProps & { label: string; value: string; onChange: (id: string) => void }) {
    const { selectedIds } = useSelection();
    return (
        <select aria-label={label} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">{label}...</option>
            {selectedIds.map((id) => (
                <option key={id} value={id}>
                    {nameOf(id)}
                </option>
            ))}
        </select>
    );
}

function AddConstraint({ nameOf }: NameProps) {
    const { addConstraint } = useSelection();
    const [a, setA] = useState('');
    const [b, setB] = useState('');
    const add = (type: ConstraintType) => {
        if (a && b && a !== b) addConstraint(type, a, b);
    };
    return (
        <div className="flex flex-wrap items-center gap-2">
            <PlayerSelect label="Player A" value={a} onChange={setA} nameOf={nameOf} />
            <PlayerSelect label="Player B" value={b} onChange={setB} nameOf={nameOf} />
            <button className={btnGhost} onClick={() => add('same')} type="button">
                Same team
            </button>
            <button className={btnGhost} onClick={() => add('opposite')} type="button">
                Opposite teams
            </button>
        </div>
    );
}

function ConstraintChips({ type, nameOf }: NameProps & { type: ConstraintType }) {
    const { sameTeam, oppositeTeam, removeConstraint } = useSelection();
    const { sign, tone } = CHIP[type];
    return (type === 'same' ? sameTeam : oppositeTeam).map(([a, b], i) => (
        <span key={`${a}-${b}`} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${tone}`}>
            {nameOf(a)} {sign} {nameOf(b)}
            <button
                type="button"
                onClick={() => removeConstraint(type, i)}
                className="text-slate-400 hover:text-white"
                aria-label={`Remove constraint on ${nameOf(a)} and ${nameOf(b)}`}
                title="Remove"
            >
                ✕
            </button>
        </span>
    ));
}

export function Constraints({ byId }: { byId: Map<string, Player> }) {
    const { selectedIds, sameTeam, oppositeTeam } = useSelection();
    const nameOf = (id: string) => byId.get(id)?.displayName ?? id;

    return (
        <Card>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">Constraints</h3>
            {selectedIds.length < 2 ? (
                <p className="text-sm text-slate-400">Select at least two players to add constraints.</p>
            ) : (
                <>
                    <AddConstraint nameOf={nameOf} />
                    <div className="mt-3 flex flex-wrap gap-2">
                        <ConstraintChips type="same" nameOf={nameOf} />
                        <ConstraintChips type="opposite" nameOf={nameOf} />
                        {sameTeam.length === 0 && oppositeTeam.length === 0 && (
                            <p className="text-sm text-slate-400">No constraints, fully free balancing.</p>
                        )}
                    </div>
                </>
            )}
        </Card>
    );
}
