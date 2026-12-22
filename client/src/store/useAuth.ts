import { create } from 'zustand';
import { SERVER_KEY, TOKEN_KEY } from '../api/client';
import type { Actor } from '../api/types';

interface AuthState {
    token: string | null;
    actor: Actor | null;
    //Decides which server's data is shown; null when not connected
    serverKey: string | null;
    serverName: string | null;
    setAuth: (token: string, actor: Actor, serverName?: string | null) => void;
    //Lets requests carry a token that has not been checked yet
    stash: (token: string) => void;
    setServer: (serverKey: string | null, serverName?: string | null) => void;
    clear: () => void;
}

export const useAuth = create<AuthState>((set) => ({
    token: localStorage.getItem(TOKEN_KEY),
    actor: null,
    serverKey: localStorage.getItem(SERVER_KEY),
    serverName: null,

    setAuth: (token, actor, serverName) => {
        localStorage.setItem(TOKEN_KEY, token);
        set((s) => ({ token, actor, serverName: serverName ?? s.serverName }));
    },

    stash: (token) => {
        localStorage.setItem(TOKEN_KEY, token);
        set({ token });
    },

    setServer: (serverKey, serverName) =>
        set((s) => {
            //The admin token belongs to the old server, and would keep showing its data
            const switching = Boolean(serverKey) && Boolean(s.serverKey) && serverKey !== s.serverKey;
            if (switching) localStorage.removeItem(TOKEN_KEY);
            if (serverKey) localStorage.setItem(SERVER_KEY, serverKey);
            else localStorage.removeItem(SERVER_KEY);
            return {
                serverKey,
                serverName: serverName ?? null,
                ...(switching ? { token: null, actor: null } : null),
            };
        }),

    //Keeps the server key, so browsing continues
    clear: () => {
        localStorage.removeItem(TOKEN_KEY);
        set({ token: null, actor: null });
    },
}));
