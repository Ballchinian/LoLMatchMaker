import { useState } from 'react';
import { apiErrorMessage, lookupServer, serverLogin, verifyToken } from '../../api/client';
import { useAuth } from '../../store/useAuth';

async function unlockServer(serverKey: string, password: string): Promise<void> {
    const { setServer, setAuth } = useAuth.getState();
    const { token, guildName } = await serverLogin(serverKey, password);
    setServer(serverKey, guildName);
    setAuth(token, 'admin', guildName);
}

async function unlockWithToken(token: string): Promise<void> {
    const { stash, setAuth, clear } = useAuth.getState();
    stash(token);
    try {
        const { actor, guildName } = await verifyToken();
        setAuth(token, actor, guildName ?? null);
    } catch (err) {
        clear();
        throw err;
    }
}

async function browseServer(serverKey: string): Promise<void> {
    const { guildName } = await lookupServer(serverKey);
    useAuth.getState().setServer(serverKey, guildName);
}

export type ConnectForm = ReturnType<typeof useConnectForm>;

export function useConnectForm(currentKey: string | null, onConnected: () => void) {
    const [keyInput, setKeyInput] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const reset = () => {
        setError(null);
        setKeyInput('');
        setPassword('');
    };

    const submit = async () => {
        const key = keyInput.trim() || currentKey;
        const secret = password.trim();
        if (!key && !secret) {
            setError('Enter a server key (and the admin password to unlock).');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            if (key) await (secret ? unlockServer(key, secret) : browseServer(key));
            else await unlockWithToken(secret);
            onConnected();
        } catch (err) {
            setError(apiErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return { keyInput, setKeyInput, password, setPassword, error, busy, reset, submit };
}
