import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { addDoc, collection, getDocs, getFirestore, limit, query, serverTimestamp, where } from '@react-native-firebase/firestore';
import { getAuth } from '@react-native-firebase/auth';
import { colors, styles } from '../theme';

export default function InputMahasiswaScreen() {
  const [nama, setNama] = useState('');
  const [nim, setNim] = useState('');
  const [prodi, setProdi] = useState('');
  const [angkatan, setAngkatan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [activityWarning, setActivityWarning] = useState('');
  const [saved, setSaved] = useState(false);

  async function saveStudent() {
    const cleanNama = nama.trim();
    const cleanNim = nim.trim();
    const cleanProdi = prodi.trim();
    const cleanAngkatan = Number(angkatan.trim());

    if (!cleanNama || !cleanNim || !cleanProdi || !angkatan.trim()) {
      setError('Semua field wajib diisi.');
      return;
    }
    if (!Number.isInteger(cleanAngkatan) || cleanAngkatan < 1900 || cleanAngkatan > 2100) {
      setError('Angkatan harus berupa tahun, misalnya 2023.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const duplicates = await getDocs(query(collection(getFirestore(), 'Mahasiswa'), where('nim', '==', cleanNim), limit(1)));
      if (!duplicates.empty) {
        setError('NIM ini sudah terdaftar. Periksa kembali nomor induk mahasiswa.');
        return;
      }
      const newStudent = {
        nama: cleanNama,
        nim: cleanNim,
        prodi: cleanProdi,
        angkatan: cleanAngkatan,
      };
      const created = await addDoc(collection(getFirestore(), 'Mahasiswa'), newStudent);
      try {
        await addDoc(collection(getFirestore(), 'AktivitasMahasiswa'), {
          tipe: 'tambah',
          studentId: created.id,
          nama: cleanNama,
          actor: getAuth().currentUser?.email ?? getAuth().currentUser?.uid ?? 'Admin',
          sesudah: newStudent,
          createdAt: serverTimestamp(),
        });
      } catch {
        setActivityWarning('Data tersimpan, tetapi aktivitasnya belum masuk ke riwayat.');
      }
      setSaved(true);
    } catch {
      setError('Data belum tersimpan. Pastikan sudah login dan Firestore Rules mengizinkan penambahan data.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.background} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.peach} />
        <View style={styles.teal} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.shadow, localStyles.formShell]}>
          <View style={styles.card}>
            <View style={localStyles.formTopline}>
              <Text style={styles.eyebrow}>DIREKTORI / ENTRI BARU</Text>
              <Text style={localStyles.entryNumber}>01 — 04</Text>
            </View>
            <Text style={styles.title}>Satu nama baru.</Text>
            <Text style={styles.muted}>Lengkapi profil mahasiswa. Data akan langsung masuk ke direktori.</Text>
            <View style={localStyles.formRule} />

            <Text style={styles.label}>Nama</Text>
            <TextInput
              accessibilityLabel="Nama mahasiswa"
              style={styles.input}
              placeholder="Nama lengkap"
              placeholderTextColor={colors.muted}
              value={nama}
              onChangeText={setNama}
              autoCapitalize="words"
              editable={!busy && !saved}
            />

            <Text style={styles.label}>NIM</Text>
            <TextInput
              accessibilityLabel="NIM mahasiswa"
              style={styles.input}
              placeholder="Nomor induk mahasiswa"
              placeholderTextColor={colors.muted}
              value={nim}
              onChangeText={setNim}
              keyboardType="number-pad"
              editable={!busy && !saved}
            />

            <Text style={styles.label}>Program studi</Text>
            <TextInput
              accessibilityLabel="Program studi mahasiswa"
              style={styles.input}
              placeholder="Contoh: Informatika"
              placeholderTextColor={colors.muted}
              value={prodi}
              onChangeText={setProdi}
              editable={!busy && !saved}
            />

            <Text style={styles.label}>Angkatan</Text>
            <TextInput
              accessibilityLabel="Angkatan mahasiswa"
              style={styles.input}
              placeholder="Contoh: 2023"
              placeholderTextColor={colors.muted}
              value={angkatan}
              onChangeText={setAngkatan}
              keyboardType="number-pad"
              editable={!busy && !saved}
            />

            {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
            {saved ? (
              <>
                <Text style={localStyles.success} accessibilityRole="alert">Data mahasiswa berhasil disimpan.</Text>
                {!!activityWarning && <Text style={styles.error} accessibilityRole="alert">{activityWarning}</Text>}
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => [styles.button, { opacity: pressed ? 0.8 : 1 }]}>
                  <Text style={styles.buttonLabel}>Kembali ke daftar</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                onPress={saveStudent}
                disabled={busy}
                style={({ pressed }) => [styles.button, { opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}
              >
                <Text style={styles.buttonLabel}>{busy ? 'Menyimpan...' : 'Simpan Data'}</Text>
              </Pressable>
            )}
            {!saved && (
              <Pressable accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => [localStyles.cancelButton, { opacity: pressed ? 0.7 : 1 }]}>
                <Text style={localStyles.cancelLabel}>Batal</Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const localStyles = StyleSheet.create({
  formShell: { maxWidth: 560 },
  formTopline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  entryNumber: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  formRule: { height: 1, backgroundColor: colors.line, marginVertical: 2 },
  success: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  cancelButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelLabel: { color: colors.muted, fontSize: 15, fontWeight: '600' },
});
