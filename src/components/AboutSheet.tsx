import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Updates from 'expo-updates';
import { APP_VERSION, PRIVACY_POLICY_URL, SUPPORT_URL } from '../config/links';
import { useAppStore } from '../logic/store';

const AboutContext = createContext<() => void>(() => {});

export function useAbout(): () => void {
  return useContext(AboutContext);
}

export function AboutProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => setVisible(true), []);
  return (
    <AboutContext.Provider value={open}>
      {children}
      <AboutSheet visible={visible} onClose={() => setVisible(false)} />
    </AboutContext.Provider>
  );
}

export function PrivacyDataButton() {
  const openAbout = useAbout();
  return (
    <TouchableOpacity
      onPress={openAbout}
      accessibilityRole="button"
      accessibilityLabel="Privacy, support, and erase local data"
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      activeOpacity={0.7}
    >
      <LinearGradient colors={['#2B2F38', '#1D2027']} style={styles.iconBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
        <Ionicons name="information-circle-outline" size={20} color="#E2C275" />
      </LinearGradient>
    </TouchableOpacity>
  );
}

async function openExternal(url: string, label: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Link Unavailable', `Unable to open the ${label}. You can visit ${url} in a browser.`);
  }
}

function confirmErase(onConfirm: () => void) {
  const title = 'Erase all local data?';
  const message =
    'This deletes tickets, expenses, mileage, favorites, custom services, add-ons, and the scope sheet stored on this device. It cannot be undone.';
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Erase Everything', style: 'destructive', onPress: onConfirm },
  ]);
}

function AboutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const clearAllLocalData = useAppStore((s) => s.clearAllLocalData);
  const [checking, setChecking] = useState(false);

  const checkForUpdates = async () => {
    if (checking) return;
    if (Platform.OS === 'web' || !Updates.isEnabled) {
      Alert.alert('Updates Unavailable', 'Update checks run in production iOS and Android builds.');
      return;
    }
    setChecking(true);
    try {
      const update = await Updates.checkForUpdateAsync();
      if (!update.isAvailable) {
        Alert.alert('Up to Date', `Seeker Companion ${APP_VERSION} is the latest version.`);
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert('Update Ready', 'The update is downloaded. Seeker Companion will restart to apply it.', [
        { text: 'Later', style: 'cancel' },
        { text: 'Restart', onPress: () => { void Updates.reloadAsync(); } },
      ]);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to check for updates.';
      Alert.alert('Update Check Failed', message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} accessibilityViewIsModal>
      <View style={styles.backdrop}>
        <LinearGradient colors={['#2A2D35', '#181A1F']} style={styles.card} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.eyebrow} maxFontSizeMultiplier={1.4}>SEEKER COMPANION</Text>
            <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.6}>Privacy & data</Text>
            <Text style={styles.version} maxFontSizeMultiplier={1.4}>Version {APP_VERSION}</Text>
            <Text style={styles.body} maxFontSizeMultiplier={1.8}>
              Tickets, mileage, notes, and scope sheets stay on this device. Seeker Companion does not require an account, and it does not sell or share your records.
            </Text>

            <TouchableOpacity
              onPress={() => { void openExternal(PRIVACY_POLICY_URL, 'privacy policy'); }}
              accessibilityRole="link"
              accessibilityLabel="Open privacy policy"
              style={styles.row}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color="#E2C275" />
              <Text style={styles.rowText} maxFontSizeMultiplier={1.5}>Privacy Policy</Text>
              <Ionicons name="open-outline" size={16} color="#A0ADC0" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => { void openExternal(SUPPORT_URL, 'support page'); }}
              accessibilityRole="link"
              accessibilityLabel="Open support page"
              style={styles.row}
            >
              <Ionicons name="help-circle-outline" size={18} color="#E2C275" />
              <Text style={styles.rowText} maxFontSizeMultiplier={1.5}>Support</Text>
              <Ionicons name="open-outline" size={16} color="#A0ADC0" />
            </TouchableOpacity>

            {Platform.OS !== 'web' && (
              <TouchableOpacity
                onPress={() => { void checkForUpdates(); }}
                accessibilityRole="button"
                accessibilityLabel="Check for updates"
                accessibilityState={{ busy: checking, disabled: checking }}
                style={styles.row}
                disabled={checking}
              >
                {checking ? (
                  <ActivityIndicator color="#E2C275" size="small" />
                ) : (
                  <Ionicons name="cloud-download-outline" size={18} color="#E2C275" />
                )}
                <Text style={styles.rowText} maxFontSizeMultiplier={1.5}>
                  {checking ? 'Checking for updates…' : 'Check for Updates'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => confirmErase(() => { clearAllLocalData(); onClose(); })}
              accessibilityRole="button"
              accessibilityLabel="Erase all local data"
              style={styles.erase}
            >
              <Text style={styles.eraseText} maxFontSizeMultiplier={1.4}>Erase All Local Data</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close privacy and data" style={styles.close}>
              <Text style={styles.closeText} maxFontSizeMultiplier={1.4}>Close</Text>
            </TouchableOpacity>
          </ScrollView>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,11,14,0.85)',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  card: {
    borderRadius: 28,
    padding: 24,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderTopColor: '#454C59',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  eyebrow: { color: '#E2C275', fontSize: 11, fontWeight: '800', letterSpacing: 1.6, textAlign: 'center' },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  version: { color: '#A0ADC0', fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 4, marginBottom: 14 },
  body: { color: '#E2E8F0', fontSize: 15, lineHeight: 22, marginBottom: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#17191E',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#2A2E35',
  },
  rowText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', flex: 1 },
  erase: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: '#2D1518',
    borderWidth: 1,
    borderColor: '#572228',
  },
  eraseText: { color: '#F87171', fontSize: 15, fontWeight: '800' },
  close: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: '#2A2E35',
  },
  closeText: { color: '#A0ADC0', fontSize: 15, fontWeight: '700' },
});
