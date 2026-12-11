import React, { useEffect, useState } from 'react';
import { StyleSheet, View, TouchableOpacity, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts } from 'expo-font';

import TicketScreen from './src/screens/TicketScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import BillablesScreen from './src/screens/BillablesScreen';
import ScopeScreen from './src/screens/ScopeScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import { AboutProvider } from './src/components/AboutSheet';
import { useAppStore } from './src/logic/store';

const Tab = createBottomTabNavigator();

const TAB_META: Record<string, { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  Ticket: { label: 'Ticket', icon: 'document-text' },
  History: { label: 'P&L', icon: 'pie-chart' },
  Billables: { label: 'Rules', icon: 'book' },
  Scope: { label: 'Scope', icon: 'grid' },
};

function BootScreen({ label }: { label: string }) {
  return (
    <View
      style={styles.boot}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator size="large" color="#E2C275" />
    </View>
  );
}

function HydrationGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(useAppStore.persist.hasHydrated());

  useEffect(() => {
    const unsub = useAppStore.persist.onFinishHydration(() => setReady(true));
    if (useAppStore.persist.hasHydrated()) setReady(true);
    const timer = setTimeout(() => setReady(true), 5000);
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);

  if (!ready) return <BootScreen label="Loading saved tickets" />;
  return children;
}

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const focusedRoute = state.routes[state.index];
  const { options } = descriptors[focusedRoute.key];
  const tabBarStyle = options.tabBarStyle;
  const hidden =
    !!tabBarStyle &&
    !Array.isArray(tabBarStyle) &&
    typeof tabBarStyle === 'object' &&
    'display' in tabBarStyle &&
    tabBarStyle.display === 'none';
  if (hidden) return null;

  return (
    <View style={[styles.tabContainer, { bottom: Math.max(insets.bottom, 10) + 8 }]} accessibilityRole="tablist">
      <LinearGradient
        colors={['#2B2F38', '#1D2027']}
        style={styles.tabBar}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      >
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const meta = TAB_META[route.name] ?? { label: route.name, icon: 'ellipse' as const };
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              activeOpacity={0.8}
              style={styles.tabItem}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              accessibilityState={{ selected: isFocused }}
            >
              {isFocused ? (
                <LinearGradient
                  colors={['#17191E', '#22262D']}
                  style={styles.activeTab}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                >
                  <Ionicons name={meta.icon} size={16} color="#E2C275" />
                  <Text style={styles.activeText} maxFontSizeMultiplier={1.35} numberOfLines={1}>
                    {meta.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={styles.inactiveTab}>
                  <Ionicons name={meta.icon} size={22} color="#8E9BAE" />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </LinearGradient>
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    Ionicons: Ionicons.font.ionicons,
  });
  const [fontWaitExpired, setFontWaitExpired] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setFontWaitExpired(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  const fontsReady = fontsLoaded || !!fontError || fontWaitExpired;
  if (!fontsReady) return <BootScreen label="Loading Seeker Companion" />;

  return (
    <ErrorBoundary>
      <SafeAreaProvider style={{ backgroundColor: '#13151A' }}>
        <StatusBar style="light" backgroundColor="#13151A" />
        <HydrationGate>
          <AboutProvider>
            <NavigationContainer>
              <Tab.Navigator
                tabBar={(props) => <CustomTabBar {...props} />}
                screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#13151A' } }}
              >
                <Tab.Screen name="Ticket" component={TicketScreen} options={{ tabBarAccessibilityLabel: 'Ticket' }} />
                <Tab.Screen name="History" component={HistoryScreen} options={{ tabBarAccessibilityLabel: 'Profit and loss' }} />
                <Tab.Screen name="Billables" component={BillablesScreen} options={{ tabBarAccessibilityLabel: 'Carrier rules' }} />
                <Tab.Screen name="Scope" component={ScopeScreen} options={{ tabBarAccessibilityLabel: 'Scope sheet' }} />
              </Tab.Navigator>
            </NavigationContainer>
          </AboutProvider>
        </HydrationGate>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: '#13151A', justifyContent: 'center', alignItems: 'center' },
  tabContainer: {
    position: 'absolute',
    left: 20,
    right: 20,
    minHeight: 64,
  },
  tabBar: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 35,
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  activeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 24,
    borderTopWidth: 1,
    borderTopColor: '#0E1013',
    borderBottomWidth: 1,
    borderBottomColor: '#303540',
  },
  activeText: {
    color: '#E2C275',
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  inactiveTab: {
    padding: 12,
  },
});
