import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

interface NativeScopeOverlayModule {
  hasOverlayPermission(): boolean;
  requestOverlayPermission(): void;
  hasMicPermission(): boolean;
  isRunning(): boolean;
  startOverlay(): boolean;
  stopOverlay(): void;
  getItemsJson(): string;
  setItemsJson(json: string): void;
  addListener?(eventName: string, listener: (event: any) => void): { remove: () => void };
}

const nativeMod: NativeScopeOverlayModule | null =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<NativeScopeOverlayModule>('ScopeOverlay')
    : null;

export const ScopeOverlay = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && nativeMod !== null;
  },
  hasOverlayPermission(): boolean {
    return nativeMod ? nativeMod.hasOverlayPermission() : false;
  },
  requestOverlayPermission(): void {
    nativeMod?.requestOverlayPermission();
  },
  hasMicPermission(): boolean {
    return nativeMod ? nativeMod.hasMicPermission() : false;
  },
  isRunning(): boolean {
    return nativeMod ? nativeMod.isRunning() : false;
  },
  startOverlay(): boolean {
    return nativeMod ? nativeMod.startOverlay() : false;
  },
  stopOverlay(): void {
    nativeMod?.stopOverlay();
  },
  getItemsJson(): string | null {
    return nativeMod ? nativeMod.getItemsJson() : null;
  },
  setItemsJson(json: string): void {
    nativeMod?.setItemsJson(json);
  },
  subscribeScopeUpdated(listener: (json: string) => void): () => void {
    if (!nativeMod || typeof (nativeMod as any).addListener !== 'function') {
      return () => {};
    }
    const sub = (nativeMod as any).addListener('onScopeUpdated', (event: { json?: string }) => {
      if (event?.json) listener(event.json);
    });
    return () => sub?.remove?.();
  },
  subscribeStateChanged(listener: (running: boolean) => void): () => void {
    if (!nativeMod || typeof (nativeMod as any).addListener !== 'function') {
      return () => {};
    }
    const sub = (nativeMod as any).addListener('onServiceStateChanged', (event: { running?: boolean }) => {
      listener(!!event?.running);
    });
    return () => sub?.remove?.();
  },
};
