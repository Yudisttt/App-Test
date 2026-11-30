import { StyleSheet } from 'react-native';

// Ubah palet di sini agar warna layar, input, dan navigasi tetap konsisten.
export const colors = {
  navy: '#202B24',
  peach: '#E5E9D2',
  teal: '#536B42',
  softTeal: '#DCE4D2',
  background: '#F4F2E9',
  muted: '#73796F',
  error: '#A83F35',
  white: '#FFFFFF',
  paper: '#FBFAF5',
  lime: '#C5D86D',
  line: '#E3E1D6',
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, overflow: 'hidden' },
  background: { ...StyleSheet.absoluteFill },
  peach: { position: 'absolute', width: 340, height: 340, borderRadius: 170, backgroundColor: colors.peach, top: -210, right: -160 },
  teal: { position: 'absolute', width: 300, height: 300, borderRadius: 150, backgroundColor: colors.softTeal, bottom: -220, left: -170 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 22, paddingVertical: 34 },
  shadow: {
    width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: 24,
    boxShadow: '0 10px 30px rgba(32,43,36,0.08)',
  },
  // Efek kaca berasal dari warna transparan dan border tipis, tanpa modul blur.
  card: {
    padding: 22, gap: 16, borderRadius: 24, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: colors.paper,
  },
  button: { minHeight: 54, padding: 16, borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { color: colors.white, fontSize: 16, fontWeight: '600' },
  eyebrow: { color: colors.teal, fontSize: 11, fontWeight: '800', letterSpacing: 1.8 },
  title: { color: colors.navy, fontSize: 32, fontWeight: '800', letterSpacing: -1.1 },
  subtitle: { color: colors.navy, fontSize: 21, fontWeight: '750' },
  text: { color: colors.navy, fontSize: 16, lineHeight: 24 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  label: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  input: {
    color: colors.navy, backgroundColor: colors.white,
    borderWidth: 1, borderColor: colors.line, borderRadius: 13,
    padding: 15, fontSize: 16, minHeight: 54,
  },
  error: { color: colors.error, fontSize: 14, lineHeight: 22 },
});
