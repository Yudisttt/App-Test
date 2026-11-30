import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { AuthContext, RoleContext } from '../_layout';
import { EmailAuthProvider, getAuth, linkWithCredential, signOut } from '@react-native-firebase/auth';
import { collection, deleteDoc, doc, getCountFromServer, getFirestore, limit, onSnapshot, orderBy, query, startAfter, type QueryConstraint, type QueryDocumentSnapshot } from '@react-native-firebase/firestore';
import { colors, styles } from '../../theme';

const PAGE_SIZE = 3;
const TAB_BAR_BASE_STYLE = { backgroundColor: colors.background, borderTopColor: colors.peach };

type Mahasiswa = {
  nama?: string;
  nim?: string;
  prodi?: string;
  angkatan?: string | number;
};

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
  const [page, setPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalStudents, setTotalStudents] = useState(0);
  const navigation = useNavigation();
  const lastScrollY = useRef(0);
  const tabBarVisible = useRef(true);
  // Store the last visible document for each next page so Firestore can resume with a cursor.
  const pageCursors = useRef<(QueryDocumentSnapshot | null)[]>([]);

  // Refresh the total whenever Home is focused, including after returning from the input form.
  useFocusEffect(useCallback(() => {
    let active = true;
    getCountFromServer(collection(getFirestore(), 'Mahasiswa'))
      .then((snapshot) => {
        if (active) setTotalStudents(snapshot.data().count);
      })
      .catch(() => {
        if (active) setTotalStudents(0);
      });
    return () => { active = false; };
  }, []));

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
    const constraints: QueryConstraint[] = [orderBy('nama', 'asc')];
    const cursor = pageCursors.current[page];
    if (cursor) constraints.push(startAfter(cursor));
    // Fetch one extra document to know whether the Berikutnya button should be enabled.
    constraints.push(limit(PAGE_SIZE + 1));

    return onSnapshot(
      query(collection(getFirestore(), 'Mahasiswa'), ...constraints),
      (snapshot) => {
        const visibleDocs = snapshot.docs.slice(0, PAGE_SIZE);
        const hasMore = snapshot.docs.length > PAGE_SIZE;
        pageCursors.current[page + 1] = hasMore ? visibleDocs[visibleDocs.length - 1] ?? null : null;
        setMahasiswa(visibleDocs.map((studentDoc) => ({
          id: studentDoc.id,
          ...(studentDoc.data() as Mahasiswa),
        })));
        setHasNextPage(hasMore);
        setStudentsLoading(false);
        setStudentsError('');
      },
      () => {
        setStudentsError('Data mahasiswa belum dapat dimuat. Periksa koneksi dan Firestore Rules.');
        setStudentsLoading(false);
      },
    );
  }, [page]);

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

  function changePage(nextPage: number) {
    setStudentsLoading(true);
    setStudentsError('');
    setPage(nextPage);
  }

  async function deleteStudent() {
    if (!studentToDelete || roleState.role !== 'superAdmin') return;

    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteDoc(doc(getFirestore(), 'Mahasiswa', studentToDelete.id));
      setTotalStudents((currentTotal) => Math.max(0, currentTotal - 1));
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

          {roleState.error && <Text style={styles.error} accessibilityRole="alert">Role belum dapat dimuat. Akses tambah dan hapus dinonaktifkan.</Text>}

          <View style={localStyles.sectionHeading}>
            <View>
              <Text style={styles.eyebrow}>DIREKTORI</Text>
              <Text style={styles.subtitle}>Mahasiswa</Text>
            </View>
            <Text style={localStyles.pageIndex}>{String(page + 1).padStart(2, '0')} / {String(Math.max(1, Math.ceil(totalStudents / PAGE_SIZE))).padStart(2, '0')}</Text>
          </View>
            {studentsLoading && <Text style={styles.muted}>Memuat data mahasiswa...</Text>}
            {!!studentsError && <Text style={styles.error} accessibilityRole="alert">{studentsError}</Text>}
            {!studentsLoading && !studentsError && mahasiswa.length === 0 && (
              <View style={localStyles.emptyState}>
                <Text style={localStyles.emptyMark}>∅</Text>
                <Text style={localStyles.emptyTitle}>Belum ada catatan</Text>
                <Text style={styles.muted}>Direktori masih kosong. Data baru akan muncul di sini.</Text>
              </View>
            )}
            {mahasiswa.map((student) => (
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
                )}
                </View>
              </View>
            ))}
            {!studentsLoading && !studentsError && mahasiswa.length > 0 && (
              <View style={localStyles.pagination}>
                <View style={localStyles.paginationButtons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: page === 0 }}
                    disabled={page === 0}
                    onPress={() => changePage(Math.max(0, page - 1))}
                    style={({ pressed }) => [localStyles.pageButton, { opacity: page === 0 ? 0.45 : pressed ? 0.7 : 1 }]}
                  >
                    <Text style={localStyles.pageButtonLabel}>← Sebelumnya</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !hasNextPage }}
                    disabled={!hasNextPage}
                    onPress={() => changePage(page + 1)}
                    style={({ pressed }) => [localStyles.pageButton, { opacity: !hasNextPage ? 0.45 : pressed ? 0.7 : 1 }]}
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
