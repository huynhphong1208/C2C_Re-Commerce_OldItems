'use client';

import type { KycStatus, Role } from '@reloop/shared';
import useSWR from 'swr';
import { api, ApiRequestError } from '@/lib/api';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  username: string;
  phone: string | null;
  phoneVerified: boolean;
  kycStatus: KycStatus;
  role: Role;
  avatarUrl: string | null;
  bio: string | null;
  province: string | null;
  reputationScore: number;
  riskFlag: boolean;
  referralCode: string;
  greenPoints: number;
  wallet?: {
    available: number;
    pending: number;
  } | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  username: string;
  referralCode?: string;
}

const ME_KEY = '/auth/me';

async function fetchMe(): Promise<AuthUser | null> {
  try {
    return await api.get<AuthUser>(ME_KEY);
  } catch (err) {
    if (err instanceof ApiRequestError && err.statusCode === 401) {
      return null;
    }
    throw err;
  }
}

export function useAuth() {
  const { data, error, isLoading, mutate } = useSWR<AuthUser | null>(
    ME_KEY,
    fetchMe,
    {
      shouldRetryOnError: false,
      revalidateOnFocus: false,
    },
  );

  const login = async (input: LoginInput): Promise<AuthUser> => {
    const res = await api.post<{ user: AuthUser }>('/auth/login', input, {
      skipCsrf: true,
      skipAuthRefresh: true,
    });
    await mutate(res.user, { revalidate: true });
    return res.user;
  };

  const register = async (input: RegisterInput): Promise<AuthUser> => {
    const res = await api.post<{ user: AuthUser }>('/auth/register', input, {
      skipCsrf: true,
      skipAuthRefresh: true,
    });
    await mutate(res.user, { revalidate: true });
    return res.user;
  };

  const logout = async (): Promise<void> => {
    try {
      await api.post('/auth/logout', undefined, {
        skipCsrf: true,
        skipAuthRefresh: true,
      });
    } finally {
      await mutate(null, { revalidate: false });
    }
  };

  const refreshUser = () => mutate();

  return {
    user: data ?? null,
    isLoading,
    isAuthenticated: Boolean(data),
    error,
    login,
    register,
    logout,
    refreshUser,
  };
}

