import { Stack } from 'expo-router';
import { createContext, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { getAuth, onAuthStateChanged, type User } from '@react-native-firebase/auth';
import { doc, getFirestore, onSnapshot } from '@react-native-firebase/firestore';

// Bagikan pengguna aktif ke halaman lain tanpa membuat listener Firebase tambahan.
export const AuthContext = createContext<User | null>(null);
export type AppRole = 'superAdmin' | 'user';
export const RoleContext = createContext<{ role: AppRole | null; loading: boolean; error: boolean }>({
  role: null,
  loading: true,
  error: false,
});

export default function RootLayout() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [roleState, setRoleState] = useState<{ uid: string | null; role: AppRole; error: boolean }>({
    uid: null,
    role: 'user',
    error: false,
  });

  // Pantau sesi di satu tempat; fungsi yang dikembalikan melepas listener saat layout ditutup.
  useEffect(() => onAuthStateChanged(getAuth(), (currentUser) => {
    setUser(currentUser);
    setAuthReady(true);
  }), []);

  // Role hanya dibaca dari dokumen milik UID aktif; jika gagal, akses tetap read-only.
  useEffect(() => {
    if (!user) return;

    return onSnapshot(
      doc(getFirestore(), 'UserRoles', user.uid),
      (snapshot) => {
        const storedRole = snapshot.data()?.role;
        setRoleState({
          uid: user.uid,
          role: storedRole === 'superAdmin' ? 'superAdmin' : 'user',
          error: false,
        });
      },
      () => setRoleState({ uid: user.uid, role: 'user', error: true }),
    );
  }, [user]);

  const roleLoading = !!user && roleState.uid !== user.uid;
  const roleValue = {
    role: roleLoading || !user ? null : roleState.role,
    loading: roleLoading,
    error: !roleLoading && !!user && roleState.error,
  };

  // Tunggu Firebase memulihkan sesi tersimpan sebelum menentukan halaman yang boleh dibuka.
  if (!authReady || roleLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Memeriksa sesi...</Text>
      </View>
    );
  }

  return (
    <AuthContext.Provider value={user}>
      <RoleContext.Provider value={roleValue}>
        <Stack>
          {/* Proteksi rute mengganti halaman mengikuti sesi, tanpa redirect dari tiap layar. */}
          <Stack.Protected guard={!user}>
            <Stack.Screen name="login" options={{ headerShown: false }} />
          </Stack.Protected>
          {/* Seluruh tab hanya tersedia selama pengguna sudah login. */}
          <Stack.Protected guard={!!user}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack.Protected>
          {/* Form tambah mahasiswa hanya tersedia untuk Super Admin. */}
          <Stack.Protected guard={!!user && roleValue.role === 'superAdmin'}>
            <Stack.Screen name="input-mahasiswa" options={{ title: 'Tambah Mahasiswa' }} />
            <Stack.Screen name="edit-mahasiswa" options={{ title: 'Edit Mahasiswa' }} />
          </Stack.Protected>
          <Stack.Screen name="+not-found" options={{ title: 'Halaman tidak ditemukan' }} />
        </Stack>
      </RoleContext.Provider>
    </AuthContext.Provider>
  );
}
