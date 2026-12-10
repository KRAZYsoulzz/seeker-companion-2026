/**
 * Seeker "Liquid Glass" kit (React Native + react-native-web).
 *
 * Look and feel inspired by Liquid Glass UI (https://liquidglass.onemorethink.dev/, MIT,
 * (c) its authors): frosted body, a bright specular glint on the top rim, a soft lower
 * rim, a lens that travels between tabs, springy presses. The original is a DOM + WebGL2 +
 * Tailwind engine, which cannot run inside React Native views, so this is a native-friendly
 * re-creation (blur + tint + rim + glint) rather than a port of its shader.
 *
 * Safety rails (field use, in the sun):
 *  - fills stay dark and fairly opaque so white text keeps strong contrast
 *  - reduce-transparency / no-blur  -> solid panels
 *  - reduce-motion                  -> no springs
 *  - <GlassSolid> forces opaque panels (used inside exported/shared screenshots)
 *  - expo-blur is loaded defensively: on a binary built before it was added, panels simply
 *    fall back to the tint (no crash), so an OTA is safe either way.
 */
import React, {
  createContext, useContext, useEffect, useRef, useSyncExternalStore,
} from 'react';
import {
  AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View,
  type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// ---------- optional native blur ----------
let NativeBlur: any = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    NativeBlur = require('expo-blur').BlurView;
  } catch {
    NativeBlur = null;
  }
}

// ---------- accessibility preferences (shared store) ----------
type Prefs = { reduceMotion: boolean; reduceTransparency: boolean };
let prefs: Prefs = { reduceMotion: false, reduceTransparency: false };
const listeners = new Set<() => void>();
const setPrefs = (p: Partial<Prefs>) => {
  const next = { ...prefs, ...p };
  if (next.reduceMotion === prefs.reduceMotion && next.reduceTransparency === prefs.reduceTransparency) return;
  prefs = next;
  listeners.forEach((l) => l());
};
let prefsStarted = false;
function startPrefs() {
  if (prefsStarted) return;
  prefsStarted = true;
  try {
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setPrefs({ reduceMotion: !!v })).catch(() => {});
    AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setPrefs({ reduceMotion: !!v }));
    if (Platform.OS === 'ios') {
      AccessibilityInfo.isReduceTransparencyEnabled?.().then((v) => setPrefs({ reduceTransparency: !!v })).catch(() => {});
      AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (v: boolean) => setPrefs({ reduceTransparency: !!v }));
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const t = window.matchMedia('(prefers-reduced-transparency: reduce)');
      setPrefs({ reduceTransparency: t.matches });
      t.addEventListener?.('change', (e) => setPrefs({ reduceTransparency: e.matches }));
    }
  } catch {
    /* preferences are best-effort */
  }
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function useGlassPrefs(): Prefs {
  startPrefs();
  return useSyncExternalStore(subscribe, () => prefs, () => prefs);
}

// ---------- solid mode (for screenshots that get shared/exported) ----------
const SolidCtx = createContext(false);
export function GlassSolid({ on = true, children }: { on?: boolean; children: React.ReactNode }) {
  return <SolidCtx.Provider value={on}>{children}</SolidCtx.Provider>;
}

// ---------- panel ----------
// On web, absolutely positioned layers paint above non-positioned siblings (e.g. <input>), so the
// glass chrome is pushed behind the content inside its own stacking context. Native needs nothing.
const WEB_STACK_OUTER: ViewStyle | null = Platform.OS === 'web' ? { zIndex: 0 } : null;
const WEB_STACK_CHROME: ViewStyle | null = Platform.OS === 'web' ? { zIndex: -1 } : null;

export type GlassVariant = 'card' | 'sheet' | 'button' | 'bar' | 'lens' | 'accent';

type Spec = {
  fill: string;       // translucent tint over the blur
  solid: string;      // opaque fallback colour
  blur: number;       // native blur intensity (0-100)
  webBlur: number;    // px
  rim: string;        // outline
  glint: number;      // top glint alpha
  sheen: number;      // top-half light gradient alpha
  shadow: number;
};
const SPECS: Record<Exclude<GlassVariant, 'accent'>, Spec> = {
  card:   { fill: 'rgba(34,38,47,0.62)',  solid: '#23272F', blur: 30, webBlur: 18, rim: 'rgba(255,255,255,0.14)', glint: 0.55, sheen: 0.07, shadow: 0.28 },
  sheet:  { fill: 'rgba(28,31,39,0.84)',  solid: '#1E2128', blur: 45, webBlur: 26, rim: 'rgba(255,255,255,0.16)', glint: 0.6,  sheen: 0.06, shadow: 0.45 },
  button: { fill: 'rgba(255,255,255,0.10)', solid: '#2B2F38', blur: 22, webBlur: 14, rim: 'rgba(255,255,255,0.22)', glint: 0.7,  sheen: 0.10, shadow: 0.25 },
  bar:    { fill: 'rgba(30,33,41,0.64)',  solid: '#1F2229', blur: 40, webBlur: 24, rim: 'rgba(255,255,255,0.18)', glint: 0.65, sheen: 0.08, shadow: 0.4 },
  lens:   { fill: 'rgba(226,194,117,0.26)', solid: '#3A3322', blur: 12, webBlur: 8,  rim: 'rgba(240,212,140,0.6)', glint: 0.9, sheen: 0.2, shadow: 0.0 },
};

type PanelProps = {
  variant?: GlassVariant;
  /** For `accent`: the gradient colours (kept from the original button). For others: optional tint colour (first colour). */
  colors?: readonly string[];
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  pointerEvents?: ViewStyle['pointerEvents'];
  // accepted & ignored so existing <LinearGradient start end> call sites convert cleanly
  start?: unknown; end?: unknown;
};

const STRIP_BORDERS = [
  'borderTopWidth', 'borderTopColor', 'borderBottomWidth', 'borderBottomColor',
] as const;

function hexToRgba(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function GlassPanel({ variant = 'card', colors, style, children, pointerEvents }: PanelProps) {
  const { reduceTransparency } = useGlassPrefs();
  const forcedSolid = useContext(SolidCtx);
  const flat = (StyleSheet.flatten(style) || {}) as ViewStyle & Record<string, any>;
  const radius = (flat.borderRadius as number | undefined) ?? 16;
  const outer: any = { ...flat };
  for (const k of STRIP_BORDERS) delete outer[k]; // old fake "bevel" borders; glass draws its own rim
  const isAccent = variant === 'accent';
  const solid = forcedSolid || reduceTransparency;
  const spec = isAccent ? null : SPECS[variant];
  const canBlur = !solid && !isAccent && (Platform.OS === 'web' || !!NativeBlur);

  // tint: first colour of a converted gradient, lifted so tinted buttons (green/red/blue) stay visibly tinted
  const tintHue = !isAccent && colors?.[0] && /^#[0-9a-f]{6}$/i.test(colors[0]) &&
    !['#2A2E35', '#2B2F38', '#17191E', '#2A2D35', '#242830', '#252930', '#1D2027'].includes(colors[0].toUpperCase())
    ? colors[0] : null;

  const shadowStyle: any =
    Platform.OS === 'web'
      ? { boxShadow: isAccent ? `0 6px 18px ${hexToRgba(colors?.[1] ?? '#000000', 0.35)}` : `0 8px 24px rgba(0,0,0,${spec!.shadow})` }
      : Platform.OS === 'ios'
        ? { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowRadius: 16, shadowOpacity: isAccent ? 0.35 : spec!.shadow }
        : isAccent || solid ? { elevation: 4 } : {};

  return (
    <View style={[outer, shadowStyle, WEB_STACK_OUTER && outer.zIndex === undefined ? WEB_STACK_OUTER : null]} pointerEvents={pointerEvents}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }, WEB_STACK_CHROME]}>
        {isAccent ? (
          <>
            <LinearGradient colors={(colors as any) ?? ['#E5C87E', '#C4A836']} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} />
            <LinearGradient colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0.0)']} style={[StyleSheet.absoluteFill, { height: '55%' }]} />
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.16)']} style={[StyleSheet.absoluteFill, { top: '60%' }]} />
          </>
        ) : solid ? (
          <LinearGradient colors={[spec!.solid, '#181A1F']} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} />
        ) : (
          <>
            {canBlur && Platform.OS === 'web' && (
              <View style={[StyleSheet.absoluteFill, { backdropFilter: `blur(${spec!.webBlur}px) saturate(1.6)`, WebkitBackdropFilter: `blur(${spec!.webBlur}px) saturate(1.6)` } as any]} />
            )}
            {canBlur && Platform.OS !== 'web' && (
              <NativeBlur tint="dark" intensity={spec!.blur} experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
            )}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: canBlur ? spec!.fill : hexToRgba(spec!.solid, 0.96) }]} />
            {tintHue && <View style={[StyleSheet.absoluteFill, { backgroundColor: hexToRgba(tintHue, 0.55) }]} />}
            <LinearGradient colors={[`rgba(255,255,255,${spec!.sheen})`, 'rgba(255,255,255,0)']} style={[StyleSheet.absoluteFill, { height: '60%' }]} />
          </>
        )}
        {/* specular glint on the top rim + soft lower rim */}
        <LinearGradient
          colors={['rgba(255,255,255,0)', `rgba(255,255,255,${isAccent ? 0.7 : spec ? spec.glint : 0.5})`, 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', top: 0, left: radius * 0.6, right: radius * 0.6, height: 1 }}
        />
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: isAccent ? 'rgba(255,255,255,0.35)' : spec!.rim, borderBottomColor: 'rgba(0,0,0,0.18)' }]} />
      </View>
      {children}
    </View>
  );
}

// ---------- springy press (replacement for TouchableOpacity) ----------
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type TouchProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  activeOpacity?: number;
  /** scale while pressed; 1 disables the spring */
  pressScale?: number;
};
export function GlassTouchable({ style, activeOpacity = 0.85, pressScale = 0.965, onPressIn, onPressOut, children, ...rest }: TouchProps) {
  const { reduceMotion } = useGlassPrefs();
  const v = useRef(new Animated.Value(0)).current; // 0 rest, 1 pressed
  const native = Platform.OS !== 'web';
  const to = (toValue: number) => {
    if (reduceMotion) { v.setValue(toValue); return; }
    Animated.spring(v, { toValue, useNativeDriver: native, speed: toValue ? 40 : 18, bounciness: toValue ? 0 : 9 }).start();
  };
  const flat = (StyleSheet.flatten(style) || {}) as ViewStyle;
  const inert = activeOpacity >= 1; // overlays / backdrops: no feedback at all
  const scale = reduceMotion || inert ? 1 : v.interpolate({ inputRange: [0, 1], outputRange: [1, pressScale] });
  const animated: any[] = [{ transform: [{ scale }] }];
  if (!inert && flat.opacity === undefined) animated.push({ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, activeOpacity] }) });
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { to(1); onPressIn?.(e); }}
      onPressOut={(e) => { to(0); onPressOut?.(e); }}
      style={[style, ...animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

// ---------- ambient backdrop so glass has something to bend ----------
export function GlassBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(226,194,117,0.16)', 'rgba(226,194,117,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 0.45 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(80,140,230,0.14)', 'rgba(80,140,230,0)']} start={{ x: 0, y: 1 }} end={{ x: 0.8, y: 0.55 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

// small helper for an animated travelling lens
export function useSpringValue(initial: number) {
  const v = useRef(new Animated.Value(initial)).current;
  useEffect(() => () => v.stopAnimation(), [v]);
  return v;
}
