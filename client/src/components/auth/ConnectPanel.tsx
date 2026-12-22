import { useAuth } from '../../store/useAuth';
import { Field } from '../Field';
import type { ConnectForm } from './useConnectForm';

//text-base below sm: anything under 16px makes iOS Safari zoom in on focus
const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-base text-slate-100 sm:text-sm';

function ConnectionStatus() {
    const { actor, serverKey, serverName } = useAuth();
    if (!serverKey) {
        return <p className="mb-2 text-xs text-slate-400">Connect to a server with its key (from Discord #info).</p>;
    }
    return (
        <p className="mb-2 text-xs text-slate-400">
            Connected to <span className="font-semibold text-indigo-300">{serverName ?? 'this server'}</span>.
            {actor ? ' Already unlocked.' : ' Enter the admin password to unlock.'}
        </p>
    );
}

function ConnectFields({ form }: { form: ConnectForm }) {
    const { serverKey } = useAuth();
    const submitOnEnter = (e: React.KeyboardEvent) => e.key === 'Enter' && form.submit();
    return (
        <>
            <Field label={serverKey ? 'Switch to another server key (optional)' : 'Server key (from Discord #info)'}>
                <input
                    //biome-ignore lint/a11y/noAutofocus: only shown after opening the panel
                    autoFocus={!serverKey}
                    value={form.keyInput}
                    onChange={(e) => form.setKeyInput(e.target.value)}
                    onKeyDown={submitOnEnter}
                    className={inputCls}
                    placeholder={serverKey ? 'paste a different server key' : 'paste server key'}
                />
            </Field>
            <Field label="Admin password (leave empty to just browse)" className="mt-2">
                <input
                    type="password"
                    //biome-ignore lint/a11y/noAutofocus: only shown after opening the panel
                    autoFocus={Boolean(serverKey)}
                    value={form.password}
                    onChange={(e) => form.setPassword(e.target.value)}
                    onKeyDown={submitOnEnter}
                    className={inputCls}
                    placeholder="admin password / token"
                />
            </Field>
            {form.error && <p role="alert" className="mt-1 text-xs text-rose-400">{form.error}</p>}
        </>
    );
}

export function ConnectPanel({
    form,
    onCancel,
    onDisconnect,
}: {
    form: ConnectForm;
    onCancel: () => void;
    onDisconnect: () => void;
}) {
    const { actor, serverName } = useAuth();
    return (
        //Fixed on phones: the header wraps there, so a dropdown anchored to the button can hang off the screen
        <div className="fixed inset-x-3 top-24 z-50 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:z-10 sm:mt-2 sm:w-72">
            <ConnectionStatus />
            <ConnectFields form={form} />
            <div className="mt-2 flex items-center justify-between gap-2">
                {(serverName || actor) && (
                    <button type="button" onClick={onDisconnect} className="text-xs text-rose-400 hover:text-rose-300">
                        Disconnect
                    </button>
                )}
                <div className="ml-auto flex gap-2">
                    <button type="button" onClick={onCancel} className="text-xs text-slate-400 hover:text-white">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={form.submit}
                        disabled={form.busy}
                        className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {form.busy ? 'Checking...' : actor ? 'Switch / reunlock' : 'Connect'}
                    </button>
                </div>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-slate-400">
                Tip: the link in your Discord <span className="font-mono">#info</span> channel scopes the
                site in one click, then you only need the admin password here. Use "View as player" to drop
                admin without leaving the server.
            </p>
        </div>
    );
}
