import { useQuery } from '@tanstack/react-query';
import { getHealth } from '../api/client';
import { useAuth } from '../store/useAuth';

//With no tokens configured, the server lets everyone make changes
export function usePrivileged(): boolean {
    const actor = useAuth((s) => s.actor);
    const { data } = useQuery({ queryKey: ['health'], queryFn: getHealth, staleTime: 30_000 });
    return actor !== null || data?.writeProtection === 'off';
}
