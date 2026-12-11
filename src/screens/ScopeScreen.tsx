import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, Modal,
  StyleSheet, Platform, KeyboardAvoidingView, Alert, Share, Keyboard,
  AppState, PermissionsAndroid, Linking
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  useAppStore,
  ElevationId,
  ScopeDamageItem,
  ScopeElevations,
  emptyScopeElevations,
} from '../logic/store';
import { parseDamageSpeech, formatDamageUtterance } from '../logic/scopeParser';
import { ScopeOverlay } from '../../modules/scope-overlay';
import { ANDROID_LATEST_APK_URL, ANDROID_LATEST_VERSION } from '../config/release';
import { useAbout } from '../components/AboutSheet';

interface ElevationMeta {
  id: ElevationId;
  title: string;
  accent: string;
  pillBg: string;
  pillBorder: string;
}

const ELEVATIONS: ElevationMeta[] = [
  { id: 'front', title: 'Front', accent: '#E2C275', pillBg: '#2B2312', pillBorder: '#5C4A1E' },
  { id: 'right', title: 'Right', accent: '#60A5FA', pillBg: '#162538', pillBorder: '#28466B' },
  { id: 'back', title: 'Back', accent: '#4ADE80', pillBg: '#132E20', pillBorder: '#21543A' },
  { id: 'left', title: 'Left', accent: '#C084FC', pillBg: '#261838', pillBorder: '#4A2C70' },
];

const QUICK_CHIPS = ['SQFT', 'LF', 'FT', 'SQ', 'x2', 'x3', 'x4'];
const SAF_DIR_STORAGE_KEY = 'seeker-scope-save-dir-uri';

type PhotoSaveResult = 'saved' | 'cancelled' | 'denied';

function promptForPhotoAccess() {
  Alert.alert(
    'Photo Access Needed',
    'Allow Seeker Companion to add images so exported scope diagrams can be saved to your photo library. Existing photos are not read.',
    [
      { text: 'Not Now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } },
    ]
  );
}

async function savePngToDevicePhotos(uri: string): Promise<PhotoSaveResult> {
  // 1. Prefer native ExpoMediaLibrary when compiled into the binary (iOS & future Android builds)
  const mediaLib = requireOptionalNativeModule<{
    requestPermissionsAsync: (writeOnly?: boolean, granular?: string[]) => Promise<{ granted?: boolean }>;
    saveToLibraryAsync: (localUri: string) => Promise<void>;
  }>('ExpoMediaLibrary');
  if (mediaLib?.requestPermissionsAsync && mediaLib?.saveToLibraryAsync) {
    const perm =
      Platform.OS === 'android'
        ? await mediaLib.requestPermissionsAsync(true, ['photo'])
        : await mediaLib.requestPermissionsAsync(true);
    if (!perm?.granted) return 'denied';
    await mediaLib.saveToLibraryAsync(uri);
    return 'saved';
  }

  // 2. Android OTA fallback (works on existing APKs without native MediaLibrary):
  //    Uses StorageAccessFramework so user picks Pictures once, then 1-tap saves forever.
  if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
    const saf = FileSystem.StorageAccessFramework;
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `Seeker_Scope_${stamp}.png`;

    const writeToDir = async (dirUri: string) => {
      const destUri = await saf.createFileAsync(dirUri, fileName, 'image/png');
      await FileSystem.writeAsStringAsync(destUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
    };

    const savedDir = await AsyncStorage.getItem(SAF_DIR_STORAGE_KEY);
    if (savedDir) {
      try {
        await writeToDir(savedDir);
        return 'saved';
      } catch {
        // Saved folder permission revoked/stale; re-prompt below
        await AsyncStorage.removeItem(SAF_DIR_STORAGE_KEY);
      }
    }

    const perm = await saf.requestDirectoryPermissionsAsync();
    if (!perm.granted || !perm.directoryUri) {
      return 'cancelled';
    }
    await AsyncStorage.setItem(SAF_DIR_STORAGE_KEY, perm.directoryUri);
    await writeToDir(perm.directoryUri);
    return 'saved';
  }

  // 3. Fallback if neither native API is available
  await Sharing.shareAsync(uri, {
    UTI: 'public.png',
    mimeType: 'image/png',
    dialogTitle: 'Save Exterior Scope Sheet',
  });
  return 'saved';
}

function confirmClear(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
  } else {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear All', style: 'destructive', onPress: onConfirm },
    ]);
  }
}

function formatElevationText(items: ScopeDamageItem[]): string {
  return items.map((i) => i.text).join('\n');
}

function formatAllElevationsText(elevations: ScopeElevations): string {
  const sections: string[] = [];
  for (const meta of ELEVATIONS) {
    const items = elevations[meta.id] || [];
    let block = `${meta.title}:\n`;
    if (items.length === 0) {
      block += '  (None)';
    } else {
      block += items.map((item) => `  • ${item.text.replace(/\n/g, '\n    ')}`).join('\n');
    }
    sections.push(block);
  }
  return sections.join('\n\n');
}

// Crisp white 4-quadrant printable inspection sheet matching DiagramExporter.kt
function PrintableDiagram({
  elevations,
  compact = false,
}: {
  elevations: ScopeElevations;
  compact?: boolean;
}) {
  const dividerW = compact ? 3 : 10;
  const pillFont = compact ? 13 : 36;
  const pillPadH = compact ? 14 : 38;
  const pillPadV = compact ? 5 : 14;
  const pillRadius = compact ? 8 : 16;

  const renderQuad = (meta: ElevationMeta) => {
    const items = elevations[meta.id] || [];
    const totalLines = items.reduce((acc, it) => acc + it.text.split('\n').length, 0);
    const baseSize = compact
      ? totalLines > 10 ? 9 : totalLines > 6 ? 10.5 : 12
      : totalLines > 10 ? 20 : totalLines > 6 ? 24 : 28;

    return (
      <View style={[dStyles.quad, { padding: compact ? 8 : 26 }]}>
        <View
          style={[
            dStyles.pill,
            {
              paddingHorizontal: pillPadH,
              paddingVertical: pillPadV,
              borderRadius: pillRadius,
              marginBottom: compact ? 8 : 24,
            },
          ]}
        >
          <Text style={[dStyles.pillText, { fontSize: pillFont }]}>{meta.title}</Text>
        </View>
        <View style={dStyles.itemsCol}>
          {items.map((item) => (
            <Text
              key={item.id}
              style={[
                dStyles.damageText,
                {
                  fontSize: baseSize,
                  lineHeight: baseSize * 1.28,
                  marginBottom: compact ? 4 : 10,
                },
              ]}
            >
              {item.text}
            </Text>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={dStyles.sheet}>
      <View style={dStyles.row}>
        {renderQuad(ELEVATIONS[0])}
        <View style={[dStyles.vDivider, { width: dividerW }]} />
        {renderQuad(ELEVATIONS[1])}
      </View>
      <View style={[dStyles.hDivider, { height: dividerW }]} />
      <View style={dStyles.row}>
        {renderQuad(ELEVATIONS[2])}
        <View style={[dStyles.vDivider, { width: dividerW }]} />
        {renderQuad(ELEVATIONS[3])}
      </View>
    </View>
  );
}

// High-res HTML5 Canvas PNG export for Web (2000x2400 matching DiagramExporter.kt)
function downloadWebDiagramPng(elevations: ScopeElevations): boolean {
  if (typeof document === 'undefined') return false;
  const W = 2000;
  const H = 2400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Cross dividers
  ctx.strokeStyle = '#1A1A1A';
  ctx.lineWidth = 36;
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();

  const quads: { meta: ElevationMeta; x: number; y: number }[] = [
    { meta: ELEVATIONS[0], x: 0, y: 0 },
    { meta: ELEVATIONS[1], x: W / 2, y: 0 },
    { meta: ELEVATIONS[2], x: 0, y: H / 2 },
    { meta: ELEVATIONS[3], x: W / 2, y: H / 2 },
  ];

  const halfW = W / 2;
  const halfH = H / 2;

  for (const { meta, x, y } of quads) {
    const cx = x + halfW / 2;
    const topY = y + 60;
    const pillW = 420;
    const pillH = 156;
    const r = 32;

    // Rounded pill
    ctx.fillStyle = '#5A5E66';
    ctx.beginPath();
    ctx.roundRect(cx - pillW / 2, topY, pillW, pillH, r);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 84px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.title, cx, topY + pillH / 2 + 2);

    const items = (elevations[meta.id] || []).map((i) => i.text);
    if (items.length === 0) continue;

    const maxWidth = halfW - 110;
    let fontSize = 64;
    let lineGap = 82;
    let itemGap = 16;

    const wrap = (txt: string, fSize: number): string[] => {
      ctx.font = `600 ${fSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      const words = txt.trim().split(/\s+/);
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        const cand = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(cand).width <= maxWidth) {
          cur = cand;
        } else {
          if (cur) lines.push(cur);
          cur = word;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    };

    const drawn: { text: string; isNew: boolean }[] = [];
    items.forEach((item, idx) => {
      let isNew = idx > 0;
      for (const sub of item.split('\n')) {
        for (const w of wrap(sub, fontSize)) {
          drawn.push({ text: w, isNew });
          isNew = false;
        }
      }
    });

    const startY = topY + pillH + 88;
    const availH = y + halfH - startY - 40;
    const gaps = drawn.filter((d) => d.isNew).length;
    const neededH = drawn.length * lineGap + gaps * itemGap;
    if (neededH > availH && drawn.length > 0) {
      const scale = Math.max(0.55, Math.min(1, availH / neededH));
      fontSize *= scale;
      lineGap *= scale;
      itemGap *= scale;
    }

    ctx.fillStyle = '#C82333';
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    let curY = startY;
    for (const line of drawn) {
      if (line.isNew) curY += itemGap;
      if (curY > y + halfH - 20) break;
      ctx.fillText(line.text, cx, curY);
      curY += lineGap;
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `Seeker_Scope_Sheet_${stamp}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}

export default function ScopeScreen() {
  const rawElevations = useAppStore((s) => s.scopeElevations);
  const addScopeItems = useAppStore((s) => s.addScopeItems);
  const updateScopeItem = useAppStore((s) => s.updateScopeItem);
  const removeScopeItem = useAppStore((s) => s.removeScopeItem);
  const clearAllScope = useAppStore((s) => s.clearAllScope);
  const replaceScopeElevations = useAppStore((s) => s.replaceScopeElevations);

  const openAbout = useAbout();
  const elevations = rawElevations || emptyScopeElevations();
  const overlaySupported = ScopeOverlay.isAvailable();

  const [hudRunning, setHudRunning] = useState(() => (overlaySupported ? ScopeOverlay.isRunning() : false));
  const [hasOverlayPerm, setHasOverlayPerm] = useState(() => (overlaySupported ? ScopeOverlay.hasOverlayPermission() : false));
  const [hasMicPerm, setHasMicPerm] = useState(() => (overlaySupported ? ScopeOverlay.hasMicPermission() : false));
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeElevation, setActiveElevation] = useState<ElevationId>('front');
  const [editingItem, setEditingItem] = useState<ScopeDamageItem | null>(null);
  const [draftText, setDraftText] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savingDiagram, setSavingDiagram] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const diagramShotRef = useRef<ViewShot>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextNativePush = useRef(false);
  const hasHydratedNative = useRef(false);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  // Sync from Android native Floating HUD into Zustand on mount, live events, and resume
  useEffect(() => {
    if (!overlaySupported) return;

    const refreshStatus = () => {
      setHudRunning(ScopeOverlay.isRunning());
      setHasOverlayPerm(ScopeOverlay.hasOverlayPermission());
      setHasMicPerm(ScopeOverlay.hasMicPermission());
    };

    const pullFromNative = () => {
      const json = ScopeOverlay.getItemsJson();
      if (!json) return;
      try {
        const parsed = JSON.parse(json) as ScopeElevations;
        const nativeCount =
          (parsed.front?.length || 0) +
          (parsed.right?.length || 0) +
          (parsed.back?.length || 0) +
          (parsed.left?.length || 0);
        const cur = useAppStore.getState().scopeElevations || emptyScopeElevations();
        const curStr = JSON.stringify(cur);
        const nextStr = JSON.stringify({
          front: parsed.front || [],
          right: parsed.right || [],
          back: parsed.back || [],
          left: parsed.left || [],
        });
        // On very first launch of new APK, seed native from JS if native is empty
        if (!hasHydratedNative.current && nativeCount === 0 && curStr !== nextStr) {
          hasHydratedNative.current = true;
          ScopeOverlay.setItemsJson(curStr);
          return;
        }
        hasHydratedNative.current = true;
        if (nextStr !== curStr) {
          skipNextNativePush.current = true;
          replaceScopeElevations(parsed);
        }
      } catch {}
    };

    refreshStatus();
    pullFromNative();

    const unsubScope = ScopeOverlay.subscribeScopeUpdated((json) => {
      try {
        const parsed = JSON.parse(json) as ScopeElevations;
        skipNextNativePush.current = true;
        replaceScopeElevations(parsed);
      } catch {}
    });
    const unsubState = ScopeOverlay.subscribeStateChanged((running) => {
      setHudRunning(running);
    });
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshStatus();
        pullFromNative();
      }
    });

    return () => {
      unsubScope();
      unsubState();
      appSub.remove();
    };
  }, [overlaySupported, replaceScopeElevations]);

  // Push JS edits into native Floating HUD repository
  useEffect(() => {
    if (!overlaySupported || !hasHydratedNative.current) return;
    if (skipNextNativePush.current) {
      skipNextNativePush.current = false;
      return;
    }
    ScopeOverlay.setItemsJson(JSON.stringify(elevations));
  }, [overlaySupported, elevations]);

  const handleToggleHud = async () => {
    if (!overlaySupported) return;
    if (hudRunning) {
      ScopeOverlay.stopOverlay();
      setHudRunning(false);
      showToast('Floating HUD stopped');
      return;
    }

    if (!ScopeOverlay.hasOverlayPermission()) {
      Alert.alert(
        'Overlay Permission Needed',
        'Allow Seeker Companion to display over other apps so the floating bar can sit over your camera or CRM.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => ScopeOverlay.requestOverlayPermission() },
        ]
      );
      return;
    }

    if (!ScopeOverlay.hasMicPermission()) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message: 'Needed for Hold-to-Talk damage dictation on the floating Scope HUD.',
          buttonPositive: 'Allow',
        }
      );
      const ok = granted === PermissionsAndroid.RESULTS.GRANTED;
      setHasMicPerm(ok);
      if (!ok) {
        Alert.alert('Microphone Required', 'Enable microphone permission to use Push-to-Talk dictation.');
        return;
      }
    }

    // Request notification permission on Android 13+ (best-effort)
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      try {
        await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);
      } catch {}
    }

    ScopeOverlay.setItemsJson(JSON.stringify(elevations));
    const started = ScopeOverlay.startOverlay();
    setHudRunning(started);
    if (started) {
      showToast('Floating HUD active');
    }
  };

  const totalCount =
    (elevations.front?.length || 0) +
    (elevations.right?.length || 0) +
    (elevations.back?.length || 0) +
    (elevations.left?.length || 0);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setStatusToast(null), 2200);
  };

  const activeMeta = ELEVATIONS.find((e) => e.id === activeElevation) || ELEVATIONS[0];

  const openAdd = (id: ElevationId) => {
    setActiveElevation(id);
    setEditingItem(null);
    setDraftText('');
    setEditorOpen(true);
  };

  const openEdit = (id: ElevationId, item: ScopeDamageItem) => {
    setActiveElevation(id);
    setEditingItem(item);
    setDraftText(item.text);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    Keyboard.dismiss();
    setEditorOpen(false);
  };

  const parsedPreview = useMemo(() => {
    const trimmed = draftText.trim();
    if (!trimmed) return null;
    if (editingItem) {
      const formatted = formatDamageUtterance(trimmed);
      return formatted && formatted !== trimmed ? [formatted] : null;
    }
    const items = parseDamageSpeech(trimmed);
    if (items.length === 0) return null;
    if (items.length === 1 && items[0] === trimmed) return null;
    return items;
  }, [draftText, editingItem]);

  const handleChipInsert = (token: string) => {
    setDraftText((prev) => {
      const needsSpace = prev.length > 0 && !/\s$/.test(prev);
      const trailing = token.startsWith('x') ? '' : ' ';
      return `${prev}${needsSpace ? ' ' : ''}${token}${trailing}`;
    });
  };

  const handleSave = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      Alert.alert('Missing Damage', 'Enter or dictate a damage note first.');
      return;
    }
    if (editingItem) {
      const formatted = formatDamageUtterance(trimmed) || trimmed;
      updateScopeItem(activeElevation, editingItem.id, formatted);
    } else {
      const parsed = parseDamageSpeech(trimmed);
      addScopeItems(activeElevation, parsed.length > 0 ? parsed : [trimmed]);
    }
    closeEditor();
  };

  const handleShareText = async (label: string, text: string) => {
    if (!text.trim()) {
      showToast(`${label} is empty`);
      return;
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`✓ ${label} copied to clipboard`);
        return;
      } catch {}
    }
    try {
      await Share.share({ message: text, title: label });
    } catch (e: any) {
      Alert.alert('Share Error', e?.message || 'Unable to share text.');
    }
  };

  const handleSaveDiagram = async () => {
    if (savingDiagram) return;
    setSavingDiagram(true);
    try {
      if (Platform.OS === 'web') {
        if (!downloadWebDiagramPng(elevations)) {
          Alert.alert('Save Error', 'Could not create the diagram image in this browser.');
          return;
        }
        showToast('Diagram PNG saved');
        return;
      }
      const uri = await diagramShotRef.current?.capture?.();
      if (!uri) {
        Alert.alert('Save Error', 'Could not create the diagram image. Try again.');
        return;
      }
      const result = await savePngToDevicePhotos(uri);
      if (result === 'saved') showToast('Diagram saved to Photos');
      else if (result === 'denied') promptForPhotoAccess();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to save diagram.';
      Alert.alert('Save Error', message);
    } finally {
      setSavingDiagram(false);
    }
  };

  const handleExportDiagram = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      if (Platform.OS === 'web') {
        if (!downloadWebDiagramPng(elevations)) {
          Alert.alert('Share Error', 'Could not create the diagram image in this browser.');
          return;
        }
        showToast('Diagram PNG downloaded');
        return;
      }
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing Unavailable', 'Sharing is not available on this device.');
        return;
      }
      const uri = await diagramShotRef.current?.capture?.();
      if (!uri) {
        Alert.alert('Share Error', 'Could not create the diagram image. Try again.');
        return;
      }
      await Sharing.shareAsync(uri, {
        UTI: 'public.png',
        mimeType: 'image/png',
        dialogTitle: 'Share Exterior Scope Sheet',
      });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Failed to share diagram.';
      Alert.alert('Share Error', message);
    } finally {
      setExporting(false);
    }
  };

  const renderQuadrant = (meta: ElevationMeta) => {
    const items = elevations[meta.id] || [];
    return (
      <View key={meta.id} style={s.quadWrap}>
        <LinearGradient colors={['#242830', '#1A1D24']} style={s.quadCard} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
          {/* Quadrant Top Bar */}
          <View style={s.quadHeader}>
            <View style={[s.elevPill, { backgroundColor: meta.pillBg, borderColor: meta.pillBorder }]}>
              <Text style={[s.elevPillText, { color: meta.accent }]} numberOfLines={1}>
                {meta.title}{items.length > 0 ? ` · ${items.length}` : ''}
              </Text>
            </View>
            <View style={s.quadHeaderBtns}>
              {items.length > 0 && (
                <TouchableOpacity
                  onPress={() => handleShareText(`${meta.title} Elevation`, formatElevationText(items))}
                  style={s.miniIconBtn}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Copy ${meta.title} elevation`}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="copy-outline" size={14} color="#8E9BAE" />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => openAdd(meta.id)}
                style={[s.miniAddBtn, { borderColor: meta.pillBorder, backgroundColor: meta.pillBg }]}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Add damage to ${meta.title}`}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="add" size={16} color={meta.accent} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Items or Empty Tap Target */}
          {items.length === 0 ? (
            <TouchableOpacity
              style={s.quadEmpty}
              onPress={() => openAdd(meta.id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Add damage to ${meta.title}. Nothing recorded yet.`}
            >
              <Ionicons name="add-circle-outline" size={20} color="#8E9BAE" />
              <Text style={s.quadEmptyText} maxFontSizeMultiplier={1.4}>Tap to add</Text>
            </TouchableOpacity>
          ) : (
            <View style={s.quadList}>
              {items.map((item) => (
                <View key={item.id} style={s.damageRow}>
                  <TouchableOpacity style={{ flex: 1 }} onPress={() => openEdit(meta.id, item)} activeOpacity={0.7}>
                    <Text style={s.damageText}>{item.text}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removeScopeItem(meta.id, item.id)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={{ marginLeft: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.text}`}
                  >
                    <Ionicons name="close-circle" size={16} color="#8E9BAE" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </LinearGradient>
      </View>
    );
  };

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => setPreviewOpen(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Preview diagram">
          <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.headerBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
            <Ionicons name="image-outline" size={19} color="#E2C275" />
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.headerLabel}>EXTERIOR · {totalCount} {totalCount === 1 ? 'ITEM' : 'ITEMS'}</Text>
          <Text style={s.headerTitle} accessibilityRole="header">Scope Sheet</Text>
          <TouchableOpacity
            onPress={openAbout}
            accessibilityRole="button"
            accessibilityLabel="Privacy, support, and erase local data"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ marginTop: 2 }}
          >
            <Text style={s.privacyLink} maxFontSizeMultiplier={1.4}>Privacy & data</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => {
            if (totalCount === 0) {
              showToast('Scope sheet is already empty');
              return;
            }
            confirmClear(
              'Clear Scope Sheet',
              `Remove all ${totalCount} recorded damage ${totalCount === 1 ? 'item' : 'items'} across Front, Right, Back, and Left?`,
              () => {
                clearAllScope();
                showToast('Scope sheet cleared');
              }
            );
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Clear scope sheet"
        >
          <LinearGradient colors={['#2A1A1A', '#1D2027']} style={s.headerBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
            <Ionicons name="trash-outline" size={18} color={totalCount > 0 ? '#F87171' : '#8E9BAE'} />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {statusToast && (
        <View style={s.toastBar} accessibilityLiveRegion="polite">
          <Text style={s.toastText}>{statusToast}</Text>
        </View>
      )}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scrollContent}>
        {/* Android-only Floating HUD Control Card (hidden on iOS & Web) */}
        {overlaySupported && (
          <View style={s.hudCardWrap}>
            <LinearGradient colors={['#242830', '#1A1D24']} style={s.hudCard} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
              <View style={s.hudTopRow}>
                <View style={{ flex: 1 }}>
                  <View style={s.hudTitleRow}>
                    <Ionicons name="mic-outline" size={16} color="#E2C275" />
                    <Text style={s.hudTitle}>Floating Scope HUD</Text>
                    <View style={[s.hudStatusPill, hudRunning && s.hudStatusPillActive]}>
                      <View style={[s.hudDot, hudRunning && s.hudDotActive]} />
                      <Text style={[s.hudStatusText, hudRunning && s.hudStatusTextActive]}>
                        {hudRunning ? 'ACTIVE' : 'OFF'}
                      </Text>
                    </View>
                  </View>
                  <Text style={s.hudSub}>
                    {hudRunning
                      ? 'Overlay is running over your other apps. Hold F / R / B / L to dictate.'
                      : 'Launch the floating Hold-to-Talk bar over your camera or CRM app.'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity onPress={handleToggleHud} activeOpacity={0.85} style={{ marginTop: 10 }}>
                <LinearGradient
                  colors={hudRunning ? ['#3A1E20', '#261416'] : ['#E5C87E', '#C4A836']}
                  style={[s.hudBtn, hudRunning && s.hudBtnStop]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                >
                  <Ionicons
                    name={hudRunning ? 'stop-circle-outline' : 'radio-button-on'}
                    size={17}
                    color={hudRunning ? '#F87171' : '#2A240A'}
                    style={{ marginRight: 7 }}
                  />
                  <Text style={[s.hudBtnText, hudRunning && { color: '#F87171' }]}>
                    {hudRunning
                      ? 'Stop Floating HUD'
                      : !hasOverlayPerm
                        ? 'Enable Overlay & Launch HUD'
                        : !hasMicPerm
                          ? 'Allow Mic & Launch HUD'
                          : 'Launch Floating HUD'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        )}

        {/* Android-only APK Upgrade Banner (shown ONLY on older Android APKs without Floating HUD) */}
        {Platform.OS === 'android' && !overlaySupported && !!ANDROID_LATEST_APK_URL && (
          <View style={s.hudCardWrap}>
            <LinearGradient colors={['#292313', '#1B1D24']} style={[s.hudCard, { borderColor: '#5C4A1E' }]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
              <View style={s.hudTitleRow}>
                <Ionicons name="sparkles" size={15} color="#E2C275" />
                <Text style={[s.hudTitle, { color: '#E2C275' }]}>New APK Available ({ANDROID_LATEST_VERSION})</Text>
              </View>
              <Text style={s.hudSub}>
                Install the updated Android APK to unlock the Floating Scope HUD & Push-to-Talk voice dictation over other apps.
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(ANDROID_LATEST_APK_URL)}
                activeOpacity={0.85}
                style={{ marginTop: 10 }}
              >
                <LinearGradient colors={['#FFEEB5', '#C4A836']} style={s.hudBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                  <Ionicons name="download-outline" size={17} color="#2A240A" style={{ marginRight: 7 }} />
                  <Text style={s.hudBtnText}>Download Updated APK</Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        )}

        {/* 2x2 Quadrant Board */}
        <View style={s.gridRow}>
          {renderQuadrant(ELEVATIONS[0])}
          {renderQuadrant(ELEVATIONS[1])}
        </View>
        <View style={s.gridRow}>
          {renderQuadrant(ELEVATIONS[2])}
          {renderQuadrant(ELEVATIONS[3])}
        </View>

        {/* Action Buttons */}
        <View style={s.actionsWrap}>
          <View style={s.actionRow}>
            <TouchableOpacity
              onPress={() => { void handleSaveDiagram(); }}
              activeOpacity={0.85}
              disabled={savingDiagram}
              style={{ flex: 1.25 }}
              accessibilityRole="button"
              accessibilityLabel="Save diagram to photos"
              accessibilityState={{ busy: savingDiagram, disabled: savingDiagram }}
            >
              <LinearGradient colors={['#FFEEB5', '#C4A836']} style={s.primaryBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                <Ionicons name="download-outline" size={19} color="#2A240A" style={{ marginRight: 7 }} />
                <Text style={s.primaryBtnText}>
                  {savingDiagram ? 'Saving...' : 'Save Diagram'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => { void handleExportDiagram(); }}
              activeOpacity={0.8}
              disabled={exporting}
              style={{ flex: 0.85 }}
              accessibilityRole="button"
              accessibilityLabel="Share diagram"
              accessibilityState={{ busy: exporting, disabled: exporting }}
            >
              <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.secondaryBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                <Ionicons name="share-outline" size={18} color="#E2C275" style={{ marginRight: 6 }} />
                <Text style={s.secondaryBtnText}>
                  {exporting ? '...' : 'Share'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => handleShareText('Exterior Scope Summary', totalCount > 0 ? formatAllElevationsText(elevations) : '')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Share all elevation text"
          >
            <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.secondaryBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
              <Ionicons name="copy-outline" size={17} color="#E2C275" style={{ marginRight: 8 }} />
              <Text style={s.secondaryBtnText}>
                {Platform.OS === 'web' ? 'Copy All Elevations Text' : 'Share / Copy All Text'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Off-screen high-res ViewShot for white 4-quadrant printable PNG */}
      {Platform.OS !== 'web' && (
        <View style={s.offscreenWrap} pointerEvents="none" collapsable={false}>
          <ViewShot
            ref={diagramShotRef}
            options={{ format: 'png', quality: 1, width: 2000, height: 2400 }}
            style={{ width: 1000, height: 1200, backgroundColor: '#FFFFFF' }}
          >
            <PrintableDiagram elevations={elevations} />
          </ViewShot>
        </View>
      )}

      {/* Add / Edit Damage Modal */}
      <Modal visible={editorOpen} transparent animationType="fade" onRequestClose={closeEditor}>
        <View style={s.modalBg}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flexShrink: 1, maxHeight: '100%' }}>
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
              <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.modalCard} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                <View style={s.modalHeader}>
                  <View style={[s.elevPill, { backgroundColor: activeMeta.pillBg, borderColor: activeMeta.pillBorder }]}>
                    <Text style={[s.elevPillText, { color: activeMeta.accent }]}>{activeMeta.title}</Text>
                  </View>
                  <Text style={s.modalTitle}>{editingItem ? 'Edit Damage' : 'Add Damage'}</Text>
                </View>

                <Text style={s.modalHint}>
                  {editingItem
                    ? 'Edit text or use quick unit chips below'
                    : 'Type or use keyboard mic — e.g. "3 downspouts and 50 sqft vinyl siding"'}
                </Text>

                <TextInput
                  style={s.damageInput}
                  multiline
                  autoFocus
                  placeholder="e.g. 36 by 72 window screen times 2"
                  placeholderTextColor="#8E9BAE"
                  accessibilityLabel="Damage note"
                  value={draftText}
                  onChangeText={setDraftText}
                />

                {/* Quick-insert unit & multiplier chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow} keyboardShouldPersistTaps="always">
                  {QUICK_CHIPS.map((chip) => (
                    <TouchableOpacity key={chip} onPress={() => handleChipInsert(chip)} style={s.chipBtn} activeOpacity={0.75}>
                      <Text style={s.chipText}>{chip}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Live parser preview */}
                {parsedPreview && (
                  <View style={s.previewBox}>
                    <Text style={s.previewLabel}>FORMATS AS:</Text>
                    {parsedPreview.map((line, i) => (
                      <Text key={i} style={s.previewValue}>
                        {parsedPreview.length > 1 ? `• ${line}` : line}
                      </Text>
                    ))}
                  </View>
                )}

                <TouchableOpacity onPress={handleSave} activeOpacity={0.85}>
                  <LinearGradient colors={['#E5C87E', '#C4A836']} style={s.saveBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                    <Text style={s.saveBtnText}>{editingItem ? 'Save Changes' : 'Add to ' + activeMeta.title}</Text>
                  </LinearGradient>
                </TouchableOpacity>

                {editingItem && (
                  <TouchableOpacity
                    onPress={() => {
                      removeScopeItem(activeElevation, editingItem.id);
                      closeEditor();
                    }}
                    style={s.deleteBtn}
                    activeOpacity={0.75}
                  >
                    <Text style={s.deleteBtnText}>Delete Item</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity onPress={closeEditor} style={s.cancelBtn} activeOpacity={0.75}>
                  <Text style={s.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </LinearGradient>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Printable Diagram Preview Modal */}
      <Modal visible={previewOpen} transparent animationType="fade" onRequestClose={() => setPreviewOpen(false)}>
        <View style={s.modalBg}>
          <LinearGradient colors={['#2A2D35', '#181A1F']} style={s.previewModalCard} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
            <Text style={s.previewModalTitle}>Diagram Preview</Text>
            <View style={s.diagramFrame}>
              <PrintableDiagram elevations={elevations} compact />
            </View>
            <View style={[s.actionRow, { marginTop: 16 }]}>
              <TouchableOpacity
                onPress={() => {
                  setPreviewOpen(false);
                  handleSaveDiagram();
                }}
                activeOpacity={0.85}
                style={{ flex: 1.25 }}
              >
                <LinearGradient colors={['#FFEEB5', '#C4A836']} style={s.saveBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                  <Text style={s.saveBtnText}>Save Diagram</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setPreviewOpen(false);
                  handleExportDiagram();
                }}
                activeOpacity={0.8}
                style={{ flex: 0.85 }}
              >
                <LinearGradient colors={['#2A2E35', '#1D2027']} style={s.secondaryBtn} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
                  <Text style={s.secondaryBtnText}>Share</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setPreviewOpen(false)} style={s.cancelBtn} activeOpacity={0.75}>
              <Text style={s.cancelBtnText}>Close</Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const dStyles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#FFFFFF', width: '100%', height: '100%' },
  row: { flex: 1, flexDirection: 'row' },
  quad: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  vDivider: { backgroundColor: '#1A1A1A', height: '100%' },
  hDivider: { backgroundColor: '#1A1A1A', width: '100%' },
  pill: { backgroundColor: '#5A5E66', alignItems: 'center', justifyContent: 'center' },
  pillText: { color: '#FFFFFF', fontWeight: '800', letterSpacing: 0.3 },
  itemsCol: { width: '100%', alignItems: 'center', paddingHorizontal: 4 },
  damageText: { color: '#C82333', fontWeight: '700', textAlign: 'center' },
});

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#13151A' },

  header: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  headerLabel: { color: '#8E9BAE', fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 2 },
  headerTitle: { color: '#FFFFFF', fontSize: 23, fontWeight: '800', letterSpacing: -0.4 },
  privacyLink: { color: '#E2C275', fontSize: 12, fontWeight: '700', marginTop: 2 },

  toastBar: {
    marginHorizontal: 18,
    marginBottom: 10,
    backgroundColor: '#1B3A2A',
    borderWidth: 1,
    borderColor: '#2A5A3A',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  toastText: { color: '#4ADE80', fontSize: 12.5, fontWeight: '700' },

  scrollContent: { paddingHorizontal: 14, paddingBottom: 140 },

  hudCardWrap: { marginBottom: 10 },
  hudCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2E3440',
  },
  hudTopRow: { flexDirection: 'row', alignItems: 'center' },
  hudTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  hudTitle: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  hudSub: { color: '#8E9BAE', fontSize: 12, fontWeight: '500', lineHeight: 17 },
  hudStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#161920',
    borderWidth: 1,
    borderColor: '#2C323E',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 'auto',
  },
  hudStatusPillActive: { backgroundColor: '#132E20', borderColor: '#21543A' },
  hudDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#555D6A' },
  hudDotActive: { backgroundColor: '#4ADE80' },
  hudStatusText: { color: '#8E9BAE', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  hudStatusTextActive: { color: '#4ADE80' },
  hudBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 14,
    borderTopWidth: 1,
    borderTopColor: '#FFEEB5',
    borderBottomWidth: 1,
    borderBottomColor: '#8C741D',
  },
  hudBtnStop: {
    borderTopColor: '#572228',
    borderBottomColor: '#1B0D0E',
    borderWidth: 1,
    borderColor: '#572228',
  },
  hudBtnText: { color: '#2A240A', fontSize: 13.5, fontWeight: '800' },

  gridRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  quadWrap: { flex: 1 },
  quadCard: {
    flex: 1,
    minHeight: 190,
    borderRadius: 18,
    padding: 11,
    borderWidth: 1,
    borderColor: '#2A2F3A',
  },
  quadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 6,
  },
  elevPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
    borderWidth: 1,
    flexShrink: 1,
  },
  elevPillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  quadHeaderBtns: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  miniIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#161920',
    borderWidth: 1,
    borderColor: '#2C323E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAddBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quadEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 6,
  },
  quadEmptyText: { color: '#A0ADC0', fontSize: 13, fontWeight: '600' },

  quadList: { gap: 6 },
  damageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#15181E',
    borderWidth: 1,
    borderColor: '#262B35',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  damageText: { color: '#F1F5F9', fontSize: 12.5, fontWeight: '600', lineHeight: 17 },

  actionsWrap: { marginTop: 8, gap: 10, paddingHorizontal: 4 },
  actionRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flexDirection: 'row',
    paddingVertical: 15,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#FFEEB5',
    borderBottomWidth: 1,
    borderBottomColor: '#8C741D',
  },
  primaryBtnText: { color: '#2A240A', fontSize: 15.5, fontWeight: '800' },
  secondaryBtn: {
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  secondaryBtnText: { color: '#E2E8F0', fontSize: 14.5, fontWeight: '700' },

  offscreenWrap: {
    position: 'absolute',
    left: -5000,
    top: 0,
    width: 1000,
    height: 1200,
    overflow: 'hidden',
  },

  // Modals
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(10,11,14,0.85)',
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  modalCard: {
    borderRadius: 26,
    padding: 22,
    borderTopWidth: 1,
    borderTopColor: '#454C59',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  modalTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  modalHint: { color: '#8E9BAE', fontSize: 12, fontWeight: '500', marginBottom: 14, lineHeight: 17 },

  damageInput: {
    backgroundColor: '#15181E',
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2E3440',
    minHeight: 88,
    textAlignVertical: 'top',
    marginBottom: 12,
  },

  chipsRow: { gap: 8, paddingBottom: 14 },
  chipBtn: {
    backgroundColor: '#1E222B',
    borderWidth: 1,
    borderColor: '#3A404D',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  chipText: { color: '#E2C275', fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },

  previewBox: {
    backgroundColor: '#1B1F27',
    borderLeftWidth: 3,
    borderLeftColor: '#E2C275',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 16,
  },
  previewLabel: { color: '#8E9BAE', fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  previewValue: { color: '#E2C275', fontSize: 13.5, fontWeight: '700', lineHeight: 19 },

  saveBtn: {
    paddingVertical: 14,
    borderRadius: 22,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#FFEEB5',
    borderBottomWidth: 1,
    borderBottomColor: '#8C741D',
  },
  saveBtnText: { color: '#2A240A', fontSize: 15.5, fontWeight: '800' },
  deleteBtn: {
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: 'center',
    backgroundColor: '#2D1518',
    borderWidth: 1,
    borderColor: '#572228',
    marginTop: 8,
  },
  deleteBtnText: { color: '#F87171', fontSize: 14.5, fontWeight: '700' },
  cancelBtn: {
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: 'center',
    backgroundColor: '#2A2E35',
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  cancelBtnText: { color: '#8E9BAE', fontSize: 14.5, fontWeight: '700' },

  previewModalCard: {
    borderRadius: 26,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#454C59',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
  },
  previewModalTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 14 },
  diagramFrame: {
    width: '100%',
    aspectRatio: 5 / 6,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#3A404D',
  },
});
