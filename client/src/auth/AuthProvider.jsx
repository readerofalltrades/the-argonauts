import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { AuthContext } from './authContext';

async function fetchMe() {
  try {
    return (await api.get('/auth/me')).user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null; // logged out is not an error
    throw err;
  }
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();

  const { data: user, isPending, isError } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    staleTime: Infinity,
    retry: false,
  });

  async function loginWithGoogle(credential) {
    const { user } = await api.post('/auth/google', { credential });
    queryClient.setQueryData(['me'], user);
    return user;
  }

  async function logout() {
    await api.post('/auth/logout');
    queryClient.setQueryData(['me'], null);
    // Drop any cached private data from the previous user.
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  }

  const value = {
    user: user ?? null,
    isLoading: isPending,
    isError,
    loginWithGoogle,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
