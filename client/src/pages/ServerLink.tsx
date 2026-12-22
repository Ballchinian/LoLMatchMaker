import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { lookupServer } from '../api/client';
import { useAuth } from '../store/useAuth';

export default function ServerLink() {
    const { key } = useParams<{ key: string }>();
    const setServer = useAuth((s) => s.setServer);
    const qc = useQueryClient();
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (!key) {
            setDone(true);
            return;
        }
        //Set before the name is known, so the first requests already carry the key
        setServer(key, null);
        qc.invalidateQueries();
        lookupServer(key)
            .then((r) => setServer(key, r.guildName))
            .catch(() => undefined)
            .finally(() => setDone(true));
    }, [key, qc, setServer]);

    //Replaced, so the address with the key does not stay in the browser history
    if (done) return <Navigate to="/players" replace />;
    return <p className="py-16 text-center text-sm text-slate-400">Connecting to your server...</p>;
}
