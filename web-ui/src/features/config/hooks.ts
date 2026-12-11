import { useQuery } from '@tanstack/react-query';
import { fetchConfig, fetchConfigDefaults } from '@/features/config/api';
import { queryKeys } from '@/lib/queryKeys';

/** Account currency from the active config; the backend default (EUR) until it loads. */
export function useAccountCurrency(): string {
  const { data } = useQuery({
    queryKey: queryKeys.config(),
    queryFn: fetchConfig,
    staleTime: 5 * 60 * 1000,
  });
  return data?.risk.accountCurrency ?? 'EUR';
}

export function useConfigDefaultsQuery() {
  return useQuery({
    queryKey: queryKeys.configDefaults(),
    queryFn: fetchConfigDefaults,
    staleTime: 5 * 60 * 1000,
  });
}
