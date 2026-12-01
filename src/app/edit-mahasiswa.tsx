import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getAuth } from '@react-native-firebase/auth';
import { collection, doc, getDocs, getFirestore, limit, query, serverTimestamp, updateDoc, where, addDoc } from '@react-native-firebase/firestore';
import { colors, styles } from '../theme';

export default function EditMahasiswaScreen() {
  const { id, nama: initialNama, nim: initialNim, prodi: initialProdi, angkatan: initialAngkatan } =
    useLocalSearchParams<{ id: string; nama: string; nim: string; prodi: string; angkatan: string }>();
  const [nama, setNama] = useState(initialNama ?? '');
  const [nim, setNim] = useState(initialNim ?? '');
  const [prodi, setProdi] = useState(initialProdi ?? '');
  const [angkatan, setAngkatan] = useState(initialAngkatan ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [activityWarning, setActivityWarning] = useState('');
  const [saved, setSaved] = useState(false);

  async function saveChanges() {
    const cleanNama = nama.trim();
    const cleanNim = nim.trim();
    const cleanProdi = prodi.trim();
    const year = Number(angkatan.trim());
    if (!cleanNama || !cleanNim || !cleanProdi || !angkatan.trim()) {
      setError('Lengkapi semua data sebelum menyimpan.');
      return;
    }
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      setError('Masukkan tahun angkatan yang valid, misalnya 2023.');
      return;
    }
    if (!id) {
      setError('Data mahasiswa tidak ditemukan.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const matches = await getDocs(query(collection(getFirestore(), 'Mahasiswa'), where('nim', '==', cleanNim), limit(2)));
      if (matches.docs.some((student) => student.id !== id)) {
        setError('NIM ini sudah digunakan mahasiswa lain.');
        return;
      }
      const before = { nama: initialNama ?? '', nim: initialNim ?? '', prodi: initialProdi ?? '', angkatan: initialAngkatan ?? '' };
      const after = { nama: cleanNama, nim: cleanNim, prodi: cleanProdi, angkatan: year };
      await updateDoc(doc(getFirestore(), 'Mahasiswa', id), after);
      try {
        await addDoc(collection(getFirestore(), 'AktivitasMahasiswa'), {
          tipe: 'edit',
          studentId: id,
          nama: cleanNama,
          actor: getAuth().currentUser?.email ?? getAuth().currentUser?.uid ?? 'Admin',
          sebelum: before,
          sesudah: after,
          createdAt: serverTimestamp(),
        });
      } catch {
        setActivityWarning('Perubahan tersimpan, tetapi aktivitasnya belum masuk ke riwayat.');
      }
      setSaved(true);
    } catch {
      setError('Perubahan belum tersimpan. Periksa koneksi dan Firestore Rules.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.background} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.peach} /><View style={styles.teal} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.shadow, localStyles.formShell]}>
          <View style={styles.card}>
            <Text style={styles.eyebrow}>DIREKTORI / PERBARUI PROFIL</Text>
            <Text style={styles.title}>Perbarui data.</Text>
            <Text style={styles.muted}>Periksa kembali informasi sebelum menyimpan perubahan.</Text>
            <View style={localStyles.rule} />
            <Text style={styles.label}>Nama lengkap</Text>
            <TextInput accessibilityLabel="Nama mahasiswa" style={styles.input} value={nama} onChangeText={setNama} autoCapitalize="words" editable={!busy && !saved} returnKeyType="next" />
            <Text style={styles.label}>NIM</Text>
            <TextInput accessibilityLabel="NIM mahasiswa" style={styles.input} value={nim} onChangeText={setNim} keyboardType="number-pad" editable={!busy && !saved} returnKeyType="next" />
            <Text style={styles.label}>Program studi</Text>
            <TextInput accessibilityLabel="Program studi mahasiswa" style={styles.input} value={prodi} onChangeText={setProdi} editable={!busy && !saved} returnKeyType="next" />
            <Text style={styles.label}>Angkatan</Text>
            <TextInput accessibilityLabel="Angkatan mahasiswa" style={styles.input} value={angkatan} onChangeText={setAngkatan} keyboardType="number-pad" editable={!busy && !saved} returnKeyType="done" />
            {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
            {saved ? (
              <>
                <Text style={localStyles.success} accessibilityRole="alert">Perubahan data berhasil disimpan.</Text>
                {!!activityWarning && <Text style={styles.error} accessibilityRole="alert">{activityWarning}</Text>}
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}><Text style={styles.buttonLabel}>Kembali ke direktori</Text></Pressable>
              </>
            ) : (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} onPress={saveChanges} disabled={busy} style={({ pressed }) => [styles.button, { opacity: busy ? 0.55 : pressed ? 0.82 : 1 }]}><Text style={styles.buttonLabel}>{busy ? 'Menyimpan…' : 'Simpan perubahan'}</Text></Pressable>
            )}
            {!saved && <Pressable accessibilityRole="button" onPress={() => router.back()} style={localStyles.cancel}><Text style={localStyles.cancelText}>Batal</Text></Pressable>}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const localStyles = StyleSheet.create({
  formShell: { maxWidth: 560 },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 5 },
  success: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
});
