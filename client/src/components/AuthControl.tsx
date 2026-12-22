import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { lookupServer, verifyToken } from '../api/client';
import { useAuth } from '../store/useAuth';
import { ConnectPanel } from './auth/ConnectPanel';
import { useConnectForm } from './auth/useConnectForm';

function useRestoredSession() {
    const { token, actor, serverKey, serverName, setAuth, setServer, clear } = useAuth();
    //biome-ignore lint/correctness/useExhaustiveDependencies: a token typed later is checked by the connect form
    useEffect(() => {
        if (token && !actor) {
            verifyToken()
                .then((r) => setAuth(token, r.actor, r.guildName ?? null))
                .catch(() => clear());
        }
        if (serverKey && !serverName) {
            lookupServer(serverKey)
                .then((r) => setServer(serverKey, r.guildName))
                .catch(() => undefined);
        }
    }, []);
}

function AccessBadges({ onViewAsPlayer }: { onViewAsPlayer: () => void }) {
    const { actor, serverName } = useAuth();
    return (
        <>
            {serverName && (
                <span className="rounded-full border border-indigo-700/50 bg-indigo-900/30 px-2.5 py-1 text-xs font-semibold text-indigo-300">
                    🖥️ {serverName}
                </span>
            )}
            {actor && (
                <>
                    <span className="rounded-full border border-emerald-700/50 bg-emerald-900/30 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                        🔓 {actor === 'admin' ? 'Admin' : 'Bot'}
                    </span>
                    <button
                        type="button"
                        onClick={onViewAsPlayer}
                        title="Drop admin and see exactly what players see (stay on this server)"
                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500"
                    >
                        View as player
                    </button>
                </>
            )}
        </>
    );
}

export function AuthControl() {
    const { actor, serverKey, serverName, setServer, clear } = useAuth();
    const qc = useQueryClient();
    const [open, setOpen] = useState(false);
    useRestoredSession();

    //Every query depends on which server and role is active
    const refreshData = () => qc.invalidateQueries();
    const form = useConnectForm(serverKey, () => {
        refreshData();
        closePanel();
    });
    const closePanel = () => {
        setOpen(false);
        form.reset();
    };
    const viewAsPlayer = () => {
        clear();
        refreshData();
    };
    const disconnect = () => {
        clear();
        setServer(null);
        refreshData();
        closePanel();
    };

    return (
        <div className="relative">
            <div className="flex items-center gap-2">
                <AccessBadges onViewAsPlayer={viewAsPlayer} />
                <button
                    type="button"
                    onClick={() => (open ? closePanel() : setOpen(true))}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500"
                >
                    {serverName || actor ? '⚙️ Server' : '🔒 Connect server'}
                </button>
            </div>
            {open && <ConnectPanel form={form} onCancel={closePanel} onDisconnect={disconnect} />}
        </div>
    );
}
