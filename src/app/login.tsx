import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getAuth, GoogleAuthProvider, signInWithCredential, signInWithEmailAndPassword } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { colors, styles } from '../theme';

// Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID from Firebase Project settings before testing Google login.
GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });

let lastLogin: { method: 'google' | 'emailPassword'; email: string | null } | null = null;

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginHint, setLoginHint] = useState('');
  const [lastLoginInfo, setLastLoginInfo] = useState(() => {
    if (lastLogin) return lastLogin;
    const googleUser = GoogleSignin.getCurrentUser();
    return googleUser ? { method: 'google' as const, email: googleUser.user.email } : null;
  });

  function rememberLastLogin(value: { method: 'google' | 'emailPassword'; email: string | null }) {
    lastLogin = value;
    setLastLoginInfo(value);
  }

  async function login() {
    // Tolak form kosong sebelum mengirim permintaan; spasi pada password tetap dipertahankan.
    if (!email.trim() || !password) {
      setLoginError('Email dan password wajib diisi.');
      return;
    }

    // Nonaktifkan tombol selama permintaan berjalan dan bersihkan pesan percobaan sebelumnya.
    setBusy(true);
    setLoginError('');
    setLoginHint('');
    try {
      // Perubahan sesi akan ditangani listener dan membuka halaman beranda.
      const cleanEmail = email.trim();
      await signInWithEmailAndPassword(getAuth(), cleanEmail, password);
      rememberLastLogin({ method: 'emailPassword', email: cleanEmail });
    } catch {
      // Tampilkan pesan umum agar detail internal Firebase tidak muncul ke pengguna.
      setLoginError('Login gagal. Periksa email dan password akun uji, lalu coba lagi.');
    } finally {
      // Aktifkan kembali tombol, termasuk jika permintaan gagal.
      setBusy(false);
    }
  }

  async function loginWithGoogle() {
    setBusy(true);
    setLoginError('');
    setLoginHint('');
    try {
      if (Platform.OS === 'web') {
        throw new Error('Google Sign-In ini dikonfigurasi untuk aplikasi Android/iOS.');
      }
      if (!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) {
        throw new Error('Isi EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID dari Firebase Console terlebih dahulu.');
      }

      // Tombol utama selalu membuka pemilih akun, walau Google menyimpan sesi sebelumnya.
      await GoogleSignin.signOut();
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (response.type === 'cancelled') return;

      await finishGoogleLogin();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login Google gagal. Coba lagi.';
      setLoginError(message);
    } finally {
      setBusy(false);
    }
  }

  async function loginWithLastGoogleAccount() {
    setBusy(true);
    setLoginError('');
    try {
      if (Platform.OS === 'web') {
        throw new Error('Google Sign-In ini dikonfigurasi untuk aplikasi Android/iOS.');
      }
      if (!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) {
        throw new Error('Isi EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID dari Firebase Console terlebih dahulu.');
      }

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signInSilently();
      if (response.type === 'noSavedCredentialFound') {
        throw new Error('Belum ada akun Google terakhir. Pilih “Masuk dengan Google” untuk memilih akun.');
      }

      await finishGoogleLogin();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login dengan akun terakhir gagal. Coba pilih akun Google.';
      setLoginError(message);
    } finally {
      setBusy(false);
    }
  }

  function loginWithLastAccount() {
    setLoginHint('');
    if (lastLoginInfo?.method === 'emailPassword' && lastLoginInfo.email) {
      setEmail(lastLoginInfo.email);
      setLoginHint('Email terakhir sudah diisi. Masukkan password, lalu tekan Login.');
      return;
    }

    if (lastLoginInfo?.method === 'google' || GoogleSignin.hasPreviousSignIn()) {
      void loginWithLastGoogleAccount();
      return;
    }

    setLoginError('Belum ada login terakhir. Pilih Masuk dengan Google atau masukkan email dan password.');
  }

  async function finishGoogleLogin() {
    const { idToken } = await GoogleSignin.getTokens();
    if (!idToken) throw new Error('Google tidak mengembalikan ID token. Periksa konfigurasi OAuth.');
    const credential = await signInWithCredential(getAuth(), GoogleAuthProvider.credential(idToken));
    rememberLastLogin({ method: 'google', email: credential.user.email });
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.background} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.peach} />
        <View style={styles.teal} />
      </View>
      {/* Form dapat digulir di layar kecil; tombol tetap menerima ketukan saat keyboard terbuka. */}
      <ScrollView contentContainerStyle={[styles.content, localStyles.pageContent]} keyboardShouldPersistTaps="handled">
        <View style={styles.shadow}>
          <View style={styles.card}>
            <View style={localStyles.brandMark}><Text style={localStyles.brandMarkText}>R / D</Text></View>
            <Text style={styles.eyebrow}>RUANG DATA / KAMPUS</Text>
            <Text style={styles.title}>Masuk ke{'\n'}direktori.</Text>
            <Text style={styles.muted}>Kelola catatan akademik dalam satu ruang yang tertata.</Text>
            <View style={localStyles.formRule} />
            <Text style={styles.label}>Alamat email</Text>
            <TextInput
              accessibilityLabel="Email"
              placeholderTextColor={colors.muted}
              selectionColor={colors.teal}
              style={styles.input}
              placeholder="nama@kampus.ac.id"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Text style={styles.label}>Kata sandi</Text>
            <TextInput
              accessibilityLabel="Password"
              placeholderTextColor={colors.muted}
              selectionColor={colors.teal}
              style={styles.input}
              placeholder="Masukkan kata sandi"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            {!!loginHint && <Text style={styles.muted} accessibilityRole="text">{loginHint}</Text>}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [styles.button, { opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}
              onPress={login}
              disabled={busy}
            >
              <Text style={styles.buttonLabel}>{busy ? 'Memproses...' : 'Masuk ke akun  →'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [localStyles.googleButton, { opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}
              onPress={loginWithGoogle}
              disabled={busy}
            >
              <Text style={localStyles.googleButtonLabel}>{busy ? 'Memproses...' : 'Masuk dengan Google'}</Text>
            </Pressable>
          </View>
        </View>
        {lastLoginInfo && (
          <View style={localStyles.lastLoginSection}>
            <Text style={localStyles.lastLoginEmailLabel}>Email terakhir</Text>
            <Text style={localStyles.lastLoginEmail} selectable>{lastLoginInfo.email ?? 'Email tidak tersedia'}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [localStyles.accountPickerButton, { opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}
              onPress={loginWithLastAccount}
              disabled={busy}
            >
              <Text style={localStyles.accountPickerButtonLabel}>{busy ? 'Memproses...' : 'Login terakhir'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      {/* Pesan validasi dan kegagalan login dapat ditutup lewat tombol Tutup atau Back Android. */}
      <Modal
        transparent
        animationType="fade"
        visible={!!loginError}
        onRequestClose={() => setLoginError('')}
      >
        <View style={styles.screen}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.shadow}>
              <View style={styles.card}>
                <Text style={styles.subtitle}>Login tidak berhasil</Text>
                <Text style={styles.error} accessibilityRole="alert">{loginError}</Text>
                <Pressable accessibilityRole="button" onPress={() => setLoginError('')} style={({ pressed }) => [styles.button, { opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={styles.buttonLabel}>Tutup</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// Penyesuaian khusus halaman ini ditambahkan di atas style bersama dari theme.js.
const localStyles = StyleSheet.create({
  pageContent: { paddingVertical: 28 },
  brandMark: { width: 50, height: 50, borderRadius: 16, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  brandMarkText: { color: colors.navy, fontSize: 12, fontWeight: '900', letterSpacing: -0.5 },
  formRule: { height: 1, backgroundColor: colors.line, marginVertical: 2 },
  googleButton: { minHeight: 54, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  googleButtonLabel: { color: colors.navy, fontSize: 16, fontWeight: '600' },
  lastLoginSection: { width: '100%', maxWidth: 520, alignSelf: 'center', alignItems: 'center', gap: 8, marginTop: 18 },
  lastLoginEmailLabel: { color: colors.muted, fontSize: 13 },
  lastLoginEmail: { color: colors.navy, fontSize: 15, fontWeight: '600' },
  accountPickerButton: { minHeight: 48, width: '100%', paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(23,50,77,0.2)', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  accountPickerButtonLabel: { color: colors.teal, fontSize: 15, fontWeight: '600' },
});
