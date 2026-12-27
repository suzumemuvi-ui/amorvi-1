import React, {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  ReactNode,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { API_BASE_URL } from '../config/api';
import { userService } from '../services/userService';
import { realtimeService } from '../services/realtimeService';
import { getDeviceLocation } from '../services/deviceLocation';

type User = {
  id: string;
  email: string;
  name: string;
  age: number;
  bio: string;
  interests: string[];
  goals: string[];
  location: {
    latitude: number;
    longitude: number;
  } | null;
  images: string[];
  city?: string;
  jobTitle?: string;
  education?: string;
  dailyRoutine?: string;
  additionalInfo?: string;
  createdAt?: string;
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  proximityEnabled: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    name: string,
    age: number,
    profile?: {
      bio?: string;
      interests?: string[];
      goals?: string[];
      city?: string;
      jobTitle?: string;
      education?: string;
      dailyRoutine?: string;
      additionalInfo?: string;
    }
  ) => Promise<void>;
  logout: () => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  updateLocation: (
    latitude: number,
    longitude: number,
    accuracy?: number,
  ) => Promise<void>;
  setProximityEnabled: (enabled: boolean) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  changeEmail: (currentPassword: string, newEmail: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateProfile: (data: {
    name?: string;
    age?: number;
    bio?: string;
    interests?: string[];
    goals?: string[];
    images?: string[];
    city?: string;
    jobTitle?: string;
    education?: string;
    dailyRoutine?: string;
    additionalInfo?: string;
  }) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);

const API_URL = API_BASE_URL;

const getApiError = async (res: Response): Promise<string> => {
  try {
    const data: unknown = await res.json();

    if (
      typeof data === 'object' &&
      data !== null &&
      'error' in data
    ) {
      const error = (data as { error?: unknown }).error;

      if (typeof error === 'string') {
        return error;
      }
    }
  } catch {
    // Response is not JSON
  }

  return `Request failed with status ${res.status}`;
};

export const AuthProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [proximityEnabled, setProximityEnabledState] = useState(false);

  useEffect(() => {
    const restoreToken = async () => {
      try {
        const savedToken = await AsyncStorage.getItem('authToken');

        if (savedToken) {
          setToken(savedToken);
          (global as any).userToken = savedToken;

          try {
            let timeout: ReturnType<typeof setTimeout> | undefined;
            let res: Response;
            try {
              res = await Promise.race([
                fetch(`${API_URL}/me`, {
                  headers: { Authorization: `Bearer ${savedToken}` },
                }),
                new Promise<never>((_, reject) => {
                  timeout = setTimeout(() => reject(new Error('Session restore timed out')), 12000);
                }),
              ]);
            } finally {
              if (timeout) clearTimeout(timeout);
            }

            if (res.ok) {
              const data = (await res.json()) as { user: User };
              setUser(data.user);
            } else {
              await AsyncStorage.removeItem('authToken');
              setToken(null);
              (global as any).userToken = null;
            }
          } catch (error) {
            console.warn('Token restore failed, clearing session:', error);
            await AsyncStorage.removeItem('authToken');
            setToken(null);
            setUser(null);
            (global as any).userToken = null;
          }
        }
      } catch (error) {
        console.error('Failed to restore token:', error);
      } finally {
        setIsLoading(false);
      }
    };

    restoreToken();
  }, []);

  useEffect(() => {
    if (token) {
      realtimeService.connect(token);
    } else {
      realtimeService.disconnect();
    }

    return () => {
      if (token) {
        realtimeService.disconnect();
      }
    };
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setProximityEnabledState(false);
      return;
    }
    fetch(`${API_URL}/safety`, {headers:{Authorization:`Bearer ${token}`}})
      .then(async response => response.ok ? response.json() : null)
      .then((settings: any) => { if (!cancelled && settings) setProximityEnabledState(Boolean(settings.presenceEnabled)); })
      .catch(error => console.warn('Could not load proximity settings:', error?.message));
    return () => { cancelled = true; };
  }, [token]);

  const login = async (
    email: string,
    password: string
  ) => {
    try {
      setIsLoading(true);

      console.log('Login attempt:', { email: email.trim(), password: password?.length });

      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
        }),
      });

      if (!res.ok) {
        throw new Error(await getApiError(res));
      }

      const data = (await res.json()) as {
        token: string;
        user: User;
      };

      await AsyncStorage.setItem(
        'authToken',
        data.token
      );

      setToken(data.token);
      setUser(data.user);
      (global as any).userToken = data.token;
    } catch (error) {
      // Invalid credentials are an expected user-facing outcome. Logging them
      // with console.error makes React Native show a development error overlay.
      // The sign-in screen catches this error and presents a normal alert.
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (
    email: string,
    password: string,
    name: string,
    age: number,
    profile?: {
      bio?: string;
      interests?: string[];
      goals?: string[];
      city?: string;
      jobTitle?: string;
      education?: string;
      dailyRoutine?: string;
      additionalInfo?: string;
    }
  ) => {
    try {
      setIsLoading(true);

      if (password.length < 8) {
        throw new Error('Password must be at least 8 characters long');
      }

      console.log('Register attempt:', { email: email.trim(), name: name.trim(), age });

      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
          name: name.trim(),
          age,
          ...profile,
        }),
      });

      if (!res.ok) {
        throw new Error(await getApiError(res));
      }

      const data = (await res.json()) as {
        token: string;
        user: User;
      };

      await AsyncStorage.setItem(
        'authToken',
        data.token
      );

      setToken(data.token);
      setUser(data.user);
      (global as any).userToken = data.token;
    } catch (error) {
      console.error('Register error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (idToken: string) => {
    try {
      setIsLoading(true);

      const res = await fetch(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          idToken,
        }),
      });

      if (!res.ok) {
        throw new Error(await getApiError(res));
      }

      const data = (await res.json()) as {
        token: string;
        user: User;
      };

      await AsyncStorage.setItem(
        'authToken',
        data.token
      );

      setToken(data.token);
      setUser(data.user);
      (global as any).userToken = data.token;
    } catch (error) {
      console.error('Google login error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      if (token) {
        await fetch(`${API_URL}/safety/presence`, {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
          body: JSON.stringify({enabled: false}),
        }).catch(() => undefined);
      }
      if (Platform.OS === 'android') await NativeModules.ProximityLocation?.stop?.();
      await AsyncStorage.removeItem('authToken');

      setToken(null);
      setUser(null);
      setProximityEnabledState(false);
      (global as any).userToken = null;
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const updateLocation = useCallback(async (
    latitude: number,
    longitude: number,
    accuracy?: number,
  ) => {
    if (!token) {
      throw new Error('Not authenticated');
    }

    try {
      const res = await fetch(`${API_URL}/me/location`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          latitude,
          longitude,
          ...(accuracy !== undefined ? {accuracy} : {}),
        }),
      });

      if (!res.ok) {
        throw new Error(await getApiError(res));
      }

      const data = (await res.json()) as {
        user: User;
        notifications?: Array<{id?: string; type?: string; title?: string; body?: string}>;
      };

      setUser({...data.user, location: {latitude, longitude}});
      if (Platform.OS === 'ios') {
        data.notifications?.forEach(notification => {
          if (notification.type === 'proximity' || notification.type === 'match') {
            NativeModules.ChatNotificationSound?.showProximity?.(
              notification.id ?? `amorvi-${Date.now()}`,
              notification.title ?? 'Amorvi alarm',
              notification.body ?? 'Someone who likes you is nearby.',
            );
          }
        });
      }
    } catch (error) {
      console.error('Location update error:', error);
      throw error;
    }
  }, [token]);

  const setProximityEnabled = useCallback(async (enabled: boolean) => {
    if (!token) throw new Error('Not authenticated');
    if (enabled && Platform.OS === 'ios') {
      await NativeModules.ChatNotificationSound?.requestProximityPermission?.();
    }
    const firstLocation = enabled ? await getDeviceLocation(true) : null;
    const response = await fetch(`${API_URL}/safety/presence`, {
      method:'PATCH',
      headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},
      body:JSON.stringify({enabled}),
    });
    if (!response.ok) throw new Error(await getApiError(response));
    setProximityEnabledState(enabled);
    if (firstLocation) await updateLocation(firstLocation.latitude, firstLocation.longitude, firstLocation.accuracy);
  }, [token, updateLocation]);

  useEffect(() => {
    if (!token || !proximityEnabled) return;
    if (Platform.OS === 'android') {
      let cancelled = false;
      const disableServerPresence = async () => {
        try {
          await fetch(`${API_URL}/safety/presence`, {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
            body: JSON.stringify({enabled: false}),
          });
        } catch (error) {
          console.warn('Could not clear saved presence:', error);
        }
      };
      const startAndroidService = async () => {
        const hasFineLocation = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        const hasCoarseLocation = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
        const hasBackgroundLocation = Number(Platform.Version) < 29 || await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION);
        if (!hasFineLocation && !hasCoarseLocation || !hasBackgroundLocation) {
          await disableServerPresence();
          if (!cancelled) setProximityEnabledState(false);
          return;
        }
        try {
          await NativeModules.ProximityLocation?.start?.(API_URL, token);
        } catch (error) {
          console.warn('Could not start Android proximity service:', error);
          await disableServerPresence();
          if (!cancelled) setProximityEnabledState(false);
        }
      };
      void startAndroidService();
      return () => { cancelled = true; void NativeModules.ProximityLocation?.stop?.(); };
    }
    const watchId = Geolocation.watchPosition(
      position => {
        void updateLocation(position.coords.latitude, position.coords.longitude, position.coords.accuracy)
          .catch(error => console.warn('Could not update proximity:', error?.message));
      },
      error => console.warn('Proximity location error:', error.message),
      {enableHighAccuracy:true,distanceFilter:3,interval:30_000,fastestInterval:15_000,showsBackgroundLocationIndicator:true},
    );
    return () => Geolocation.clearWatch(watchId);
  }, [token, proximityEnabled, updateLocation]);

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${API_URL}/me/password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!res.ok) throw new Error(await getApiError(res));
  };

  const changeEmail = async (currentPassword: string, newEmail: string) => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${API_URL}/me/email`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newEmail: newEmail.trim() }),
    });
    if (!res.ok) throw new Error(await getApiError(res));
    const data = (await res.json()) as { user: User };
    setUser(data.user);
  };

  const deleteAccount = async () => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${API_URL}/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(await getApiError(res));
    await AsyncStorage.removeItem('authToken');
    setToken(null);
    setUser(null);
    (global as any).userToken = null;
  };

  const updateProfile = async (data: {
    name?: string;
    age?: number;
    bio?: string;
    interests?: string[];
    goals?: string[];
    images?: string[];
    city?: string;
    jobTitle?: string;
    education?: string;
    dailyRoutine?: string;
    additionalInfo?: string;
  }) => {
    if (!token) {
      throw new Error('Not authenticated');
    }

    try {
      const result = await userService.updateProfile(token, data);
      setUser(result.user);
    } catch (error) {
      console.error('Profile update error:', error);
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    token,
    isLoading,
    proximityEnabled,
    login,
    register,
    logout,
    loginWithGoogle,
    updateLocation,
    setProximityEnabled,
    changePassword,
    changeEmail,
    deleteAccount,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error(
      'useAuth must be used within an AuthProvider'
    );
  }

  return context;
};
