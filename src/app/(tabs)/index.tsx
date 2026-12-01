import { useContext, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { AuthContext, RoleContext } from '../_layout';
import { EmailAuthProvider, getAuth, linkWithCredential, signOut } from '@react-native-firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDocs, getFirestore, limit, onSnapshot, orderBy, query, serverTimestamp } from '@react-native-firebase/firestore';
import { colors, styles } from '../../theme';

const PAGE_SIZE = 3;
const TAB_BAR_BASE_STYLE = { backgroundColor: colors.background, borderTopColor: colors.peach };

type Mahasiswa = {
  nama?: string;
  nim?: string;
  prodi?: string;
  angkatan?: string | number;
};
type Aktivitas = { id: string; tipe?: string; nama?: string; actor?: string; createdAt?: { toDate?: () => Date } };

export default function HomeScreen() {
  // Gunakan sesi milik layout utama agar data akun dan proteksi rute tetap selaras.
  const user = useContext(AuthContext);
  const roleState = useContext(RoleContext);
  const [busy, setBusy] = useState(false);
  const [linkPasswordOpen, setLinkPasswordOpen] = useState(false);
  const [linkPassword, setLinkPassword] = useState('');
  const [confirmLinkPassword, setConfirmLinkPassword] = useState('');
  const [linkPasswordBusy, setLinkPasswordBusy] = useState(false);
  const [passwordLinked, setPasswordLinked] = useState(false);
  const [linkPasswordError, setLinkPasswordError] = useState('');
  const [studentToDelete, setStudentToDelete] = useState<(Mahasiswa & { id: string }) | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [message, setMessage] = useState('');
  const [mahasiswa, setMahasiswa] = useState<(Mahasiswa & { id: string })[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [selectedProdi, setSelectedProdi] = useState('');
  const [selectedAngkatan, setSelectedAngkatan] = useState('');
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [activities, setActivities] = useState<Aktivitas[]>([]);
  const [exportBusy, setExportBusy] = useState(false);
  const [directoryMessage, setDirectoryMessage] = useState('');
  const [page, setPage] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);
  const navigation = useNavigation();
  const lastScrollY = useRef(0);
  const tabBarVisible = useRef(true);

  useEffect(() => {
    navigation.setOptions({ tabBarStyle: TAB_BAR_BASE_STYLE });
    return () => navigation.setOptions({ tabBarStyle: TAB_BAR_BASE_STYLE });
  }, [navigation]);

  function setTabBarVisible(visible: boolean) {
    if (tabBarVisible.current === visible) return;
    tabBarVisible.current = visible;
    navigation.setOptions({
      tabBarStyle: visible ? TAB_BAR_BASE_STYLE : { ...TAB_BAR_BASE_STYLE, display: 'none' },
    });
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const currentY = Math.max(0, event.nativeEvent.contentOffset.y);
    const delta = currentY - lastScrollY.current;

    if (currentY <= 8 || delta < -8) setTabBarVisible(true);
    else if (delta > 8) setTabBarVisible(false);

    lastScrollY.current = currentY;
  }

  useEffect(() => {
    return onSnapshot(
      query(collection(getFirestore(), 'Mahasiswa'), orderBy('nama', 'asc')),
      (snapshot) => {
        const allDocs = snapshot.docs;
        setMahasiswa(allDocs.map((studentDoc) => ({
          id: studentDoc.id,
          ...(studentDoc.data() as Mahasiswa),
        })));
        setTotalStudents(allDocs.length);
        setStudentsLoading(false);
        setStudentsError('');
      },
      () => {
        setStudentsError('Data mahasiswa belum dapat dimuat. Periksa koneksi dan Firestore Rules.');
        setStudentsLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    if (!activitiesOpen) return;
    return onSnapshot(
      query(collection(getFirestore(), 'AktivitasMahasiswa'), orderBy('createdAt', 'desc'), limit(20)),
      (snapshot) => setActivities(snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<Aktivitas, 'id'>) }))),
      () => setDirectoryMessage('Riwayat aktivitas tidak dapat dimuat.'),
    );
  }, [activitiesOpen]);

  async function logout() {
    if (!user) return;
    setBusy(true);
    setMessage('');
    try {
      // Hentikan sesi Firebase; listener akan mengarahkan pengguna kembali ke halaman login.
      await signOut(getAuth());
    } catch {
      // Jika logout gagal, pengguna bisa mencoba lagi dan pesan kesalahan tetap terlihat.
      setMessage('Logout gagal. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function linkEmailPassword() {
    if (!user?.email) {
      setLinkPasswordError('Akun ini belum memiliki email yang bisa ditautkan.');
      return;
    }
    if (linkPassword.length < 6) {
      setLinkPasswordError('Password minimal 6 karakter.');
      return;
    }
    if (linkPassword !== confirmLinkPassword) {
      setLinkPasswordError('Konfirmasi password belum sama.');
      return;
    }

    setLinkPasswordBusy(true);
    setLinkPasswordError('');
    setMessage('');
    try {
      // Tautkan kredensial ke user yang sedang aktif agar UID akun tidak berubah.
      await linkWithCredential(user, EmailAuthProvider.credential(user.email, linkPassword));
      setPasswordLinked(true);
      setLinkPasswordOpen(false);
      setLinkPassword('');
      setConfirmLinkPassword('');
      setMessage('Metode Email/Password berhasil ditautkan ke akun ini.');
    } catch {
      setLinkPasswordError('Metode Email/Password gagal ditautkan. Pastikan email belum dipakai oleh akun Firebase lain.');
    } finally {
      setLinkPasswordBusy(false);
    }
  }

  const prodiOptions = [...new Set(mahasiswa.map((student) => student.prodi?.trim()).filter((value): value is string => !!value))].sort();
  const angkatanOptions = [...new Set(mahasiswa.map((student) => String(student.angkatan ?? '')).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
  const normalizedSearch = searchText.trim().toLocaleLowerCase('id');
  const filteredStudents = mahasiswa.filter((student) => {
    const matchesSearch = !normalizedSearch || [student.nama, student.nim, student.prodi]
      .some((value) => value?.toLocaleLowerCase('id').includes(normalizedSearch));
    return matchesSearch
      && (!selectedProdi || student.prodi?.trim() === selectedProdi)
      && (!selectedAngkatan || String(student.angkatan ?? '') === selectedAngkatan);
  });
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const pageStudents = filteredStudents.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  async function exportStudents() {
    setExportBusy(true);
    setDirectoryMessage('');
    try {
      const snapshot = await getDocs(query(collection(getFirestore(), 'Mahasiswa'), orderBy('nama', 'asc')));
      const escapeCsv = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [
        ['Nama', 'NIM', 'Program Studi', 'Angkatan'].map(escapeCsv).join(','),
        ...snapshot.docs.map((entry) => {
          const student = entry.data() as Mahasiswa;
          return [student.nama, student.nim, student.prodi, student.angkatan].map(escapeCsv).join(',');
        }),
      ].join('\r\n');
      const filename = `direktori-mahasiswa-${new Date().toISOString().slice(0, 10)}.csv`;
      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        // Load native modules only when export is requested. Older development builds
        // may not include them, but should still be able to open the directory screen.
        const [{ File, Paths }, Sharing] = await Promise.all([
          import('expo-file-system'),
          import('expo-sharing'),
        ]);
        const file = new File(Paths.cache, filename);
        await file.write(csv);
        if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing unavailable');
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Ekspor direktori mahasiswa' });
      }
      setDirectoryMessage(`${snapshot.size} data berhasil disiapkan sebagai CSV.`);
    } catch (error) {
      const missingNativeModule = error instanceof Error && /native module|ExpoSharing/i.test(error.message);
      setDirectoryMessage(missingNativeModule
        ? 'Ekspor di aplikasi ini memerlukan development build terbaru. Buat build ulang, lalu coba lagi.'
        : 'Ekspor gagal. Periksa koneksi dan ketersediaan fitur berbagi, lalu coba lagi.');
    } finally {
      setExportBusy(false);
    }
  }

  async function deleteStudent() {
    if (!studentToDelete || roleState.role !== 'superAdmin') return;

    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteDoc(doc(getFirestore(), 'Mahasiswa', studentToDelete.id));
      try {
        await addDoc(collection(getFirestore(), 'AktivitasMahasiswa'), {
          tipe: 'hapus',
          studentId: studentToDelete.id,
          nama: studentToDelete.nama ?? '',
          actor: user?.email ?? user?.uid ?? 'Admin',
          sebelum: { nama: studentToDelete.nama ?? '', nim: studentToDelete.nim ?? '', prodi: studentToDelete.prodi ?? '', angkatan: studentToDelete.angkatan ?? '' },
          createdAt: serverTimestamp(),
        });
      } catch {
        setDirectoryMessage('Data terhapus, tetapi aktivitasnya belum masuk ke riwayat.');
      }
      setStudentToDelete(null);
    } catch {
      setDeleteError('Data mahasiswa belum dapat dihapus. Periksa koneksi dan Firestore Rules.');
    } finally {
      setDeleteBusy(false);
    }
  }

  // Hindari menampilkan data akun saat sesi sudah berakhir dan navigasi sedang berganti.
  if (!user) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.background} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.peach} />
        <View style={styles.teal} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, localStyles.pageContent]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <View style={localStyles.page}>
          <View style={localStyles.masthead}>
            <View>
              <Text style={styles.eyebrow}>RUANG DATA / KAMPUS</Text>
              <Text style={localStyles.greeting}>Selamat datang,</Text>
              <Text style={[styles.title, localStyles.userName]} numberOfLines={1}>{user.displayName?.split(' ')[0] || 'Pengelola'}.</Text>
            </View>
            <View style={localStyles.rolePill}>
              <View style={localStyles.roleDot} />
              <Text style={localStyles.roleText}>{roleState.role === 'superAdmin' ? 'ADMIN' : 'ANGGOTA'}</Text>
            </View>
          </View>

          <View style={localStyles.overview}>
            <View style={localStyles.overviewTop}>
              <Text style={localStyles.overviewLabel}>CATATAN TERHIMPUN</Text>
              <Text style={localStyles.overviewMark}>01 — 24</Text>
            </View>
            <View style={localStyles.overviewBottom}>
              <Text style={localStyles.totalNumber}>{studentsLoading ? '—' : String(totalStudents).padStart(2, '0')}</Text>
              <Text style={localStyles.totalCaption}>mahasiswa terdaftar</Text>
            </View>
            <View style={localStyles.overviewRule} />
            <Text style={localStyles.overviewNote}>Direktori akademik · diperbarui langsung</Text>
          </View>

          {roleState.error && <Text style={styles.error} accessibilityRole="alert">Role belum dapat dimuat. Akses pengelolaan data dinonaktifkan.</Text>}

          <View style={localStyles.sectionHeading}>
            <View>
              <Text style={styles.eyebrow}>DIREKTORI</Text>
              <Text style={styles.subtitle}>Mahasiswa</Text>
            </View>
            <Text style={localStyles.pageIndex}>{filteredStudents.length} hasil</Text>
          </View>
          <View style={localStyles.searchBox}>
            <Text style={localStyles.searchIcon}>⌕</Text>
            <TextInput
              accessibilityLabel="Cari nama, NIM, atau program studi"
              placeholder="Cari nama, NIM, atau prodi"
              placeholderTextColor={colors.muted}
              value={searchText}
              onChangeText={(value) => { setSearchText(value); setPage(0); }}
              style={localStyles.searchInput}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {!!searchText && <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => setSearchText('')}><Text style={localStyles.clearSearch}>×</Text></Pressable>}
          </View>
          {prodiOptions.length > 0 && (
            <View style={localStyles.filterGroup}>
              <Text style={localStyles.filterLabel}>PROGRAM STUDI</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.filterRow}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: !selectedProdi }} onPress={() => { setSelectedProdi(''); setPage(0); }} style={[localStyles.filterChip, !selectedProdi && localStyles.filterChipActive]}><Text style={[localStyles.filterChipText, !selectedProdi && localStyles.filterChipTextActive]}>Semua</Text></Pressable>
                {prodiOptions.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: selectedProdi === option }} onPress={() => { setSelectedProdi(selectedProdi === option ? '' : option); setPage(0); }} style={[localStyles.filterChip, selectedProdi === option && localStyles.filterChipActive]}><Text style={[localStyles.filterChipText, selectedProdi === option && localStyles.filterChipTextActive]}>{option}</Text></Pressable>)}
              </ScrollView>
            </View>
          )}
          {angkatanOptions.length > 0 && (
            <View style={localStyles.filterGroup}>
              <Text style={localStyles.filterLabel}>ANGKATAN</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={localStyles.filterRow}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: !selectedAngkatan }} onPress={() => { setSelectedAngkatan(''); setPage(0); }} style={[localStyles.filterChip, !selectedAngkatan && localStyles.filterChipActive]}><Text style={[localStyles.filterChipText, !selectedAngkatan && localStyles.filterChipTextActive]}>Semua</Text></Pressable>
                {angkatanOptions.map((option) => <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: selectedAngkatan === option }} onPress={() => { setSelectedAngkatan(selectedAngkatan === option ? '' : option); setPage(0); }} style={[localStyles.filterChip, selectedAngkatan === option && localStyles.filterChipActive]}><Text style={[localStyles.filterChipText, selectedAngkatan === option && localStyles.filterChipTextActive]}>{option}</Text></Pressable>)}
              </ScrollView>
            </View>
          )}
          {roleState.role === 'superAdmin' && (
            <View style={localStyles.utilityRow}>
              <Pressable accessibilityRole="button" onPress={() => setActivitiesOpen(true)} style={({ pressed }) => [localStyles.utilityButton, { opacity: pressed ? 0.7 : 1 }]}><Text style={localStyles.utilityLabel}>◷  Riwayat</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: exportBusy }} disabled={exportBusy} onPress={exportStudents} style={({ pressed }) => [localStyles.utilityButton, { opacity: exportBusy ? 0.5 : pressed ? 0.7 : 1 }]}><Text style={localStyles.utilityLabel}>{exportBusy ? 'Menyiapkan…' : '↓  Ekspor semua CSV'}</Text></Pressable>
            </View>
          )}
          {!!directoryMessage && <Text style={localStyles.statusNote} accessibilityRole="alert">{directoryMessage}</Text>}
          {(selectedProdi || selectedAngkatan) && (
            <Pressable accessibilityRole="button" onPress={() => { setSelectedProdi(''); setSelectedAngkatan(''); setPage(0); }} style={localStyles.resetFilters}>
              <Text style={localStyles.resetFiltersText}>Hapus filter aktif ×</Text>
            </Pressable>
          )}
            {studentsLoading && <Text style={styles.muted}>Memuat data mahasiswa...</Text>}
            {!!studentsError && <Text style={styles.error} accessibilityRole="alert">{studentsError}</Text>}
            {!studentsLoading && !studentsError && filteredStudents.length === 0 && (
              <View style={localStyles.emptyState}>
                <Text style={localStyles.emptyMark}>∅</Text>
                <Text style={localStyles.emptyTitle}>{mahasiswa.length === 0 ? 'Belum ada catatan' : 'Tidak ada hasil yang cocok'}</Text>
                <Text style={styles.muted}>{mahasiswa.length === 0 ? 'Direktori masih kosong. Data baru akan muncul di sini.' : 'Coba kata kunci atau filter yang berbeda.'}</Text>
              </View>
            )}
            {pageStudents.map((student) => (
              <View key={student.id} style={localStyles.studentCard}>
                <View style={localStyles.studentTopline}>
                  <Text style={localStyles.studentInitial}>{(student.nama || '?').trim().charAt(0).toUpperCase()}</Text>
                  <View style={localStyles.studentIdentity}>
                    <Text style={localStyles.studentName} numberOfLines={1}>{student.nama || 'Nama belum diisi'}</Text>
                    <Text style={localStyles.studentNim}>{student.nim || 'NIM belum tersedia'}</Text>
                  </View>
                  <Text style={localStyles.studentYear}>{student.angkatan ?? '—'}</Text>
                </View>
                <View style={localStyles.studentFooter}>
                  <Text style={localStyles.studentProgram}>{student.prodi || 'Program studi belum diisi'}</Text>
                 {roleState.role === 'superAdmin' && (
                   <View style={localStyles.cardActions}>
                   <Pressable
                     accessibilityRole="button"
                     accessibilityLabel={`Edit data ${student.nama || 'mahasiswa'}`}
                     onPress={() => router.push({ pathname: '/edit-mahasiswa', params: { id: student.id, nama: student.nama ?? '', nim: student.nim ?? '', prodi: student.prodi ?? '', angkatan: String(student.angkatan ?? '') } } as never)}
                     style={({ pressed }) => [localStyles.editButton, { opacity: pressed ? 0.65 : 1 }]}
                   >
                     <Text style={localStyles.editButtonLabel}>Edit</Text>
                   </Pressable>
                   <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus data ${student.nama || 'mahasiswa'}`}
                    onPress={() => {
                      setDeleteError('');
                      setStudentToDelete(student);
                    }}
                    style={({ pressed }) => [localStyles.deleteButton, { opacity: pressed ? 0.65 : 1 }]}
                  >
                    <Text style={localStyles.deleteButtonLabel}>Hapus ↗</Text>
                  </Pressable>
                   </View>
                )}
                </View>
              </View>
            ))}
            {!studentsLoading && !studentsError && filteredStudents.length > PAGE_SIZE && (
              <View style={localStyles.pagination}>
                <View style={localStyles.paginationButtons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: currentPage === 0 }}
                    disabled={currentPage === 0}
                    onPress={() => setPage(Math.max(0, currentPage - 1))}
                    style={({ pressed }) => [localStyles.pageButton, { opacity: currentPage === 0 ? 0.45 : pressed ? 0.7 : 1 }]}
                  >
                    <Text style={localStyles.pageButtonLabel}>← Sebelumnya</Text>
                  </Pressable>
                  <Text style={localStyles.pageIndex}>{currentPage + 1} / {totalPages}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: currentPage + 1 >= totalPages }}
                    disabled={currentPage + 1 >= totalPages}
                    onPress={() => setPage(Math.min(totalPages - 1, currentPage + 1))}
                    style={({ pressed }) => [localStyles.pageButton, { opacity: currentPage + 1 >= totalPages ? 0.45 : pressed ? 0.7 : 1 }]}
                  >
                    <Text style={localStyles.pageButtonLabel}>Berikutnya →</Text>
                  </Pressable>
                </View>
              </View>
            )}
          {roleState.role === 'superAdmin' && (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [localStyles.addButton, { opacity: pressed ? 0.82 : 1 }]}
                onPress={() => {
                  setTabBarVisible(true);
                  router.push('/input-mahasiswa');
                }}
              >
                <Text style={localStyles.addButtonLabel}>+  Catat mahasiswa baru</Text>
              </Pressable>
            )}
          <View style={localStyles.accountStrip}>
            <View style={localStyles.accountAvatar}><Text style={localStyles.accountAvatarText}>{(user.email || 'U').charAt(0).toUpperCase()}</Text></View>
            <View style={localStyles.accountCopy}>
              <Text style={localStyles.accountEmail} numberOfLines={1}>{user.email ?? 'Akun aktif'}</Text>
              <Text style={localStyles.accountCaption} selectable>ID · {user.uid.slice(0, 12)}…</Text>
            </View>
            {!passwordLinked && !user.providerData.some((provider) => provider.providerId === 'password') && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMessage('');
                  setLinkPasswordError('');
                  setLinkPasswordOpen(true);
                }}
                style={({ pressed }) => [localStyles.linkPasswordButton, { opacity: pressed ? 0.65 : 1 }]}
              >
                <Text style={localStyles.linkPasswordButtonLabel}>Atur akses</Text>
              </Pressable>
            )}
          </View>
            {/* Tombol dinonaktifkan selama logout diproses untuk menghindari permintaan berulang. */}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [localStyles.logoutButton, { opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}
              onPress={logout}
              disabled={busy}
            >
              <Text style={localStyles.logoutLabel}>{busy ? 'Memproses...' : 'Keluar dari akun'}</Text>
            </Pressable>
            {!!message && <Text style={styles.error} accessibilityRole="alert">{message}</Text>}
        </View>
      </ScrollView>
      <Modal
        transparent
        animationType="fade"
        visible={linkPasswordOpen}
        onRequestClose={() => {
          if (!linkPasswordBusy) setLinkPasswordOpen(false);
        }}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.confirmCard}>
            <Text style={styles.subtitle}>Tambahkan login Email/Password</Text>
            <Text style={styles.muted}>Password akan ditautkan ke akun yang sedang login ({user.email}). UID akun tetap sama.</Text>
            <Text style={styles.label}>Password baru</Text>
            <TextInput
              accessibilityLabel="Password baru"
              style={styles.input}
              value={linkPassword}
              onChangeText={setLinkPassword}
              secureTextEntry
              editable={!linkPasswordBusy}
              autoCapitalize="none"
            />
            <Text style={styles.label}>Konfirmasi password</Text>
            <TextInput
              accessibilityLabel="Konfirmasi password"
              style={styles.input}
              value={confirmLinkPassword}
              onChangeText={setConfirmLinkPassword}
              secureTextEntry
              editable={!linkPasswordBusy}
              autoCapitalize="none"
            />
            {!!linkPasswordError && <Text style={styles.error} accessibilityRole="alert">{linkPasswordError}</Text>}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: linkPasswordBusy }}
              onPress={linkEmailPassword}
              disabled={linkPasswordBusy}
              style={({ pressed }) => [styles.button, { opacity: linkPasswordBusy ? 0.5 : pressed ? 0.75 : 1 }]}
            >
              <Text style={styles.buttonLabel}>{linkPasswordBusy ? 'Menautkan...' : 'Simpan password'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: linkPasswordBusy }}
              onPress={() => setLinkPasswordOpen(false)}
              disabled={linkPasswordBusy}
              style={({ pressed }) => [localStyles.cancelDeleteButton, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={localStyles.cancelDeleteLabel}>Batal</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        transparent
        animationType="slide"
        visible={activitiesOpen}
        onRequestClose={() => setActivitiesOpen(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.historyCard}>
            <View style={localStyles.historyHeading}>
              <View>
                <Text style={styles.eyebrow}>AKTIVITAS ADMIN</Text>
                <Text style={styles.subtitle}>Riwayat terbaru</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Tutup riwayat" onPress={() => setActivitiesOpen(false)} style={localStyles.closeHistory}><Text style={localStyles.closeHistoryLabel}>×</Text></Pressable>
            </View>
            <Text style={styles.muted}>20 perubahan terakhir pada direktori.</Text>
            <ScrollView style={localStyles.historyList}>
              {activities.length === 0 ? (
                <Text style={styles.muted}>Belum ada aktivitas tercatat.</Text>
              ) : activities.map((activity) => (
                <View key={activity.id} style={localStyles.activityRow}>
                  <View style={localStyles.activityDot} />
                  <View style={localStyles.activityCopy}>
                    <Text style={localStyles.activityTitle}>{activity.tipe === 'hapus' ? 'Data dihapus' : activity.tipe === 'edit' ? 'Data diperbarui' : 'Mahasiswa ditambahkan'}</Text>
                    <Text style={styles.muted}>{activity.nama || 'Mahasiswa'}{activity.actor ? ` · ${activity.actor}` : ''}{activity.createdAt?.toDate ? ` · ${activity.createdAt.toDate().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={() => setActivitiesOpen(false)} style={localStyles.historyDone}><Text style={localStyles.historyDoneLabel}>Selesai</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        transparent
        animationType="fade"
        visible={!!studentToDelete}
        onRequestClose={() => {
          if (!deleteBusy) setStudentToDelete(null);
        }}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.confirmCard}>
            <Text style={styles.subtitle}>Hapus data mahasiswa?</Text>
            <Text style={styles.text}>{studentToDelete?.nama || 'Data mahasiswa ini'} akan dihapus permanen.</Text>
            {!!deleteError && <Text style={styles.error} accessibilityRole="alert">{deleteError}</Text>}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: deleteBusy }}
              onPress={deleteStudent}
              disabled={deleteBusy}
              style={({ pressed }) => [localStyles.deleteConfirmButton, { opacity: deleteBusy ? 0.5 : pressed ? 0.75 : 1 }]}
            >
              <Text style={localStyles.deleteButtonLabel}>{deleteBusy ? 'Menghapus...' : 'Ya, hapus'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: deleteBusy }}
              onPress={() => setStudentToDelete(null)}
              disabled={deleteBusy}
              style={({ pressed }) => [localStyles.cancelDeleteButton, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={localStyles.cancelDeleteLabel}>Batal</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Rata tengah hanya diterapkan pada judul halaman ini.
const localStyles = StyleSheet.create({
  pageContent: { justifyContent: 'flex-start', paddingTop: 24, paddingBottom: 40 },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 18 },
  masthead: { minHeight: 88, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  greeting: { color: colors.muted, fontSize: 15, marginTop: 12 },
  userName: { marginTop: 1, fontSize: 34 },
  rolePill: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.white, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 20, borderWidth: 1, borderColor: colors.line },
  roleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.teal },
  roleText: { color: colors.teal, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  overview: { backgroundColor: colors.navy, padding: 20, borderRadius: 20, overflow: 'hidden' },
  overviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overviewLabel: { color: '#C8D1C2', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  overviewMark: { color: '#AAB4A7', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  overviewBottom: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 14 },
  totalNumber: { color: colors.paper, fontSize: 48, lineHeight: 54, fontWeight: '800', letterSpacing: -2 },
  totalCaption: { color: '#E1E7D9', fontSize: 14 },
  overviewRule: { height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 14, marginBottom: 10 },
  overviewNote: { color: '#C8D1C2', fontSize: 12 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 5 },
  pageIndex: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, paddingBottom: 4 },
  emptyState: { padding: 22, gap: 8, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, alignItems: 'flex-start' },
  emptyMark: { color: colors.teal, fontSize: 24, fontWeight: '700' },
  emptyTitle: { color: colors.navy, fontSize: 17, fontWeight: '700' },
  studentCard: { gap: 14, padding: 15, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  studentTopline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  studentInitial: { width: 42, height: 42, borderRadius: 14, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', backgroundColor: colors.peach, color: colors.navy, fontSize: 17, fontWeight: '800' },
  studentIdentity: { flex: 1, gap: 3 },
  studentName: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  studentNim: { color: colors.muted, fontSize: 12, letterSpacing: 0.3 },
  studentYear: { backgroundColor: colors.softTeal, color: colors.navy, fontSize: 11, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, overflow: 'hidden' },
  studentFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  studentProgram: { color: colors.muted, fontSize: 12, flex: 1 },
  searchBox: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  searchIcon: { color: colors.teal, fontSize: 24, lineHeight: 28 },
  searchInput: { flex: 1, minHeight: 48, color: colors.navy, fontSize: 14 },
  clearSearch: { color: colors.muted, fontSize: 25, paddingHorizontal: 4 },
  filterGroup: { gap: 8 },
  filterLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  filterRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  filterChip: { minHeight: 34, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  filterChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  filterChipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  filterChipTextActive: { color: colors.paper },
  utilityRow: { flexDirection: 'row', gap: 9 },
  utilityButton: { minHeight: 40, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  utilityLabel: { color: colors.navy, fontSize: 12, fontWeight: '700' },
  statusNote: { color: colors.teal, fontSize: 12, lineHeight: 18 },
  resetFilters: { alignSelf: 'flex-start', paddingVertical: 4 },
  resetFiltersText: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  editButton: { minHeight: 32, paddingHorizontal: 11, borderRadius: 9, backgroundColor: colors.softTeal, alignItems: 'center', justifyContent: 'center' },
  editButtonLabel: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  historyCard: { maxHeight: '82%', gap: 14, padding: 22, borderRadius: 18, backgroundColor: colors.white },
  historyHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeHistory: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  closeHistoryLabel: { color: colors.navy, fontSize: 25 },
  historyList: { minHeight: 80 },
  activityRow: { flexDirection: 'row', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  activityDot: { width: 9, height: 9, marginTop: 5, borderRadius: 5, backgroundColor: colors.teal },
  activityCopy: { flex: 1, gap: 4 },
  activityTitle: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  historyDone: { minHeight: 46, borderRadius: 12, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  historyDoneLabel: { color: colors.paper, fontSize: 14, fontWeight: '700' },
  pagination: { gap: 10, marginTop: 4 },
  pageLabel: { textAlign: 'center' },
  paginationButtons: { flexDirection: 'row', gap: 10 },
  deleteButton: { minHeight: 32, paddingHorizontal: 10, borderRadius: 9, backgroundColor: '#F6E7E2', alignItems: 'center', justifyContent: 'center' },
  deleteConfirmButton: { minHeight: 48, borderRadius: 12, backgroundColor: '#A83232', alignItems: 'center', justifyContent: 'center' },
  deleteButtonLabel: { color: colors.error, fontSize: 12, fontWeight: '700' },
  linkPasswordButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  linkPasswordButtonLabel: { color: colors.navy, fontSize: 11, fontWeight: '700' },
  modalBackdrop: { flex: 1, padding: 24, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  confirmCard: { gap: 14, padding: 22, borderRadius: 18, backgroundColor: colors.white },
  cancelDeleteButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelDeleteLabel: { color: colors.navy, fontSize: 15, fontWeight: '600' },
  pageButton: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  pageButtonLabel: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  addButton: { minHeight: 54, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  addButtonLabel: { color: colors.navy, fontSize: 15, fontWeight: '800' },
  accountStrip: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, backgroundColor: '#EAE9DF', borderRadius: 15, marginTop: 7 },
  accountAvatar: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  accountAvatarText: { color: colors.teal, fontWeight: '800' },
  accountCopy: { flex: 1, gap: 3 },
  accountEmail: { color: colors.navy, fontSize: 12, fontWeight: '700' },
  accountCaption: { color: colors.muted, fontSize: 10 },
  logoutButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  logoutLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
});
