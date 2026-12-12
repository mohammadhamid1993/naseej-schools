import React, { useState } from 'react';
import {
  I18nManager,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ROLE_LABELS } from '../shared/i18n';
import { hasPermission } from '../shared/permissions';
import type { Announcement, AppNotification, AuthUser, Homework, Student } from '../shared/types';

// Configure your deployed Cloudflare Worker URL in EXPO_PUBLIC_API_URL
const API_BASE = process.env.EXPO_PUBLIC_API_URL || 'https://naseej-schools.mohamadha644.workers.dev';

I18nManager.allowRTL(true);

export default function App() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'home' | 'homework' | 'announcements' | 'notifications'>('home');
  const [students, setStudents] = useState<Student[]>([]);
  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  async function apiGet<T>(path: string, bearer: string): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    if (!res.ok) throw new Error('Request failed');
    return res.json();
  }

  async function handleLogin() {
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'فشل تسجيل الدخول');
        return;
      }
      setToken(data.token);
      setUser(data.user);

      const [stuRes, hwRes, annRes, notifRes] = await Promise.all([
        apiGet<{ students: Student[] }>('/api/students', data.token),
        apiGet<{ homeworks: Homework[] }>('/api/homeworks', data.token),
        apiGet<{ announcements: Announcement[] }>('/api/announcements', data.token),
        apiGet<{ notifications: AppNotification[] }>('/api/notifications', data.token),
      ]);
      setStudents(stuRes.students);
      setHomeworks(hwRes.homeworks);
      setAnnouncements(annRes.announcements);
      setNotifications(notifRes.notifications);
    } catch {
      setError('تعذر الاتصال بخادم المدرسة');
    }
  }

  if (!user || !token) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>نسيج مدارس · مدرسة المتميزين</Text>
          <Text style={styles.subtitle}>تطبيق الهاتف الرسمي (Android & iOS)</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
          <TextInput
            style={styles.input}
            placeholder="رقم الهاتف"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <TextInput
            style={styles.input}
            placeholder="كلمة المرور"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity style={styles.button} onPress={handleLogin}>
            <Text style={styles.buttonText}>تسجيل الدخول</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{user.fullName}</Text>
          <Text style={styles.headerSub}>{ROLE_LABELS[user.role].ar}</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            setToken(null);
            setUser(null);
          }}
        >
          <Text style={styles.logoutText}>خروج</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabBar}>
        {(
          [
            ['home', 'الرئيسية'],
            ['homework', 'الواجبات'],
            ['announcements', 'الإعلانات'],
            ['notifications', 'الإشعارات'],
          ] as const
        ).map(([k, label]) => (
          <TouchableOpacity
            key={k}
            style={[styles.tabBtn, tab === k && styles.tabBtnActive]}
            onPress={() => setTab(k)}
          >
            <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {tab === 'home' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {user.role === 'parent' ? 'الأبناء المرتبطون بالحساب' : 'ملخص الحساب المدرسي'}
            </Text>
            {students.map((st) => (
              <View key={st.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{st.fullName}</Text>
                <Text style={styles.itemMeta}>
                  {st.schoolCode} · {st.gradeNameAr} - شعبة {st.sectionName}
                </Text>
              </View>
            ))}
            {hasPermission(user.role, 'dashboard.view_executive') && (
              <Text style={styles.itemMeta}>صلاحية الإدارة الكاملة مفعلة على هذا الحساب.</Text>
            )}
          </View>
        )}

        {tab === 'homework' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>الواجبات المدرسية</Text>
            {homeworks.map((hw) => (
              <View key={hw.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{hw.title}</Text>
                <Text style={styles.itemMeta}>
                  {hw.subjectNameAr} · التسليم: {hw.dueDate}
                </Text>
                <Text style={styles.itemBody}>{hw.details}</Text>
              </View>
            ))}
          </View>
        )}

        {tab === 'announcements' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>الإعلانات المدرسية</Text>
            {announcements.map((a) => (
              <View key={a.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{a.title}</Text>
                <Text style={styles.itemBody}>{a.body}</Text>
              </View>
            ))}
          </View>
        )}

        {tab === 'notifications' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>مركز الإشعارات</Text>
            {notifications.map((n) => (
              <View key={n.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{n.title}</Text>
                <Text style={styles.itemBody}>{n.body}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', padding: 16 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, marginTop: 48, borderWidth: 1, borderColor: '#e2e8f0' },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a', textAlign: 'right' },
  subtitle: { fontSize: 13, color: '#64748b', marginTop: 4, marginBottom: 20, textAlign: 'right' },
  error: { color: '#be123c', fontSize: 12, marginBottom: 12, textAlign: 'right' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, marginBottom: 12, textAlign: 'right' },
  button: { backgroundColor: '#115e59', borderRadius: 10, padding: 14, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  headerSub: { fontSize: 12, color: '#64748b' },
  logoutText: { color: '#be123c', fontWeight: '600', fontSize: 13 },
  tabBar: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e2e8f0', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#115e59' },
  tabText: { fontSize: 12, color: '#334155', fontWeight: '600' },
  tabTextActive: { color: '#ffffff' },
  scroll: { paddingBottom: 32 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', textAlign: 'right' },
  itemCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#e2e8f0' },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', textAlign: 'right' },
  itemMeta: { fontSize: 12, color: '#64748b', marginTop: 4, textAlign: 'right' },
  itemBody: { fontSize: 13, color: '#334155', marginTop: 6, textAlign: 'right' },
});
