import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { api, type components } from '@application-foundation/app-api-client';

/** UI-owned profile model; the generated DTO appears only as mapper input. */
export interface Profile {
  displayName: string;
}
export function toProfile(dto: components['schemas']['ProfileDto']): Profile {
  return { displayName: dto.name };
}
export function useProfile(): UseQueryResult<Profile> {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/profile');
      if (error || !data) throw Error('Unable to load profile');
      return toProfile(data);
    },
  });
}
