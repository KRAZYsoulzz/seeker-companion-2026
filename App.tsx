import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, Text, Platform, ActivityIndicator, Animated } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { GlassPanel, GlassTouchable, useGlassPrefs } from './src/ui/glass';

import TicketScreen from './src/screens/TicketScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import BillablesScreen from './src/screens/BillablesScreen';
import ScopeScreen from './src/screens/ScopeScreen';

const Tab = createBottomTabNavigator();

function CustomTabBar({ state, descriptors, navigation }: any) {
  const focusedRoute = state.routes[state.index];
  const { options } = descriptors[focusedRoute.key];
  const { reduceMotion } = useGlassPrefs();
  const rects = useRef<Record<number, { x: number; w: number }>>({});
  const lensX = useRef(new Animated.Value(0)).current;
  const lensW = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);

  const moveLens = (index: number, instant = false) => {
    const r = rects.current[index];
    if (!r) return;
    if (instant || reduceMotion) {
      lensX.setValue(r.x); lensW.setValue(r.w);
    } else {
      // springy travelling lens (width eases in step so the lens stretches between tabs)
      Animated.parallel([
        Animated.spring(lensX, { toValue: r.x, useNativeDriver: false, speed: 14, bounciness: 8 }),
        Animated.spring(lensW, { toValue: r.w, useNativeDriver: false, speed: 14, bounciness: 6 }),
      ]).start();
    }
  };

  useEffect(() => { if (ready) moveLens(state.index); }, [state.index, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (options.tabBarStyle?.display === 'none') {
    return null;
  }

  return (
    <View style={styles.tabContainer}>
      <GlassPanel variant="bar" style={styles.tabBar}>
        {ready && (
          <Animated.View pointerEvents="none" style={[styles.lens, { left: lensX, width: lensW }]}>
            <GlassPanel variant="lens" style={StyleSheet.absoluteFill as any} />
          </Animated.View>
        )}
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;

          let iconName: any = 'home';
          let label = '';
          if (route.name === 'Ticket') { iconName = 'document-text'; label = 'Ticket'; }
          else if (route.name === 'History') { iconName = 'pie-chart'; label = 'P&L'; }
          else if (route.name === 'Billables') { iconName = 'book'; label = 'Rules'; }
          else if (route.name === 'Scope') { iconName = 'grid'; label = 'Scope'; }

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <GlassTouchable
              key={route.key}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isFocused }}
              pressScale={0.94}
              style={styles.tabItem}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                rects.current[index] = { x: x + 3, w: width - 6 };
                if (Object.keys(rects.current).length === state.routes.length && !ready) {
                  setReady(true);
                  lensX.setValue(rects.current[state.index]!.x); lensW.setValue(rects.current[state.index]!.w);
                }
              }}
            >
              {isFocused ? (
                <View style={styles.activeTab}>
                  <Ionicons name={iconName} size={17} color="#F0D58B" />
                  <Text style={styles.activeText}>{label}</Text>
                </View>
              ) : (
                <View style={styles.inactiveTab}>
                  <Ionicons name={iconName} size={22} color="#A9B3C2" />
                </View>
              )}
            </GlassTouchable>
          );
        })}
      </GlassPanel>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
    'Ionicons': Ionicons.font.ionicons,
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#13151A', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#E2C275" />
      </View>
    );
  }

  return (
    <SafeAreaProvider style={{ backgroundColor: '#13151A' }}>
      <StatusBar style="light" backgroundColor="#13151A" />
      <NavigationContainer theme={{ ...DefaultTheme, dark: true, colors: { ...DefaultTheme.colors, background: '#13151A', card: '#13151A' } }}>
        <Tab.Navigator
          tabBar={(props) => <CustomTabBar {...props} />}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#13151A' } }}
        >
          <Tab.Screen name="Ticket" component={TicketScreen} />
          <Tab.Screen name="History" component={HistoryScreen} />
          <Tab.Screen name="Billables" component={BillablesScreen} />
          <Tab.Screen name="Scope" component={ScopeScreen} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 32 : 24,
    left: 20,
    right: 20,
    height: 70,
  },
  tabBar: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 35,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lens: { position: 'absolute', top: 7, bottom: 7, borderRadius: 28 },
  tabItem: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  activeText: {
    color: '#F0D58B',
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inactiveTab: {
    padding: 12,
  },
});
