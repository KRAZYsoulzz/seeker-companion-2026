import React from 'react';
import { StyleSheet, View, TouchableOpacity, Text, Platform, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts } from 'expo-font';

import TicketScreen from './src/screens/TicketScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import BillablesScreen from './src/screens/BillablesScreen';
import ScopeScreen from './src/screens/ScopeScreen';

const Tab = createBottomTabNavigator();

function CustomTabBar({ state, descriptors, navigation }: any) {
  const focusedRoute = state.routes[state.index];
  const { options } = descriptors[focusedRoute.key];

  if (options.tabBarStyle?.display === 'none') {
    return null;
  }

  return (
    <View style={styles.tabContainer}>
      <LinearGradient 
        colors={['#2B2F38', '#1D2027']} 
        style={styles.tabBar}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      >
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
            <TouchableOpacity 
              key={route.key} 
              onPress={onPress} 
              activeOpacity={0.8}
              style={styles.tabItem}
            >
              {isFocused ? (
                 <LinearGradient
                   colors={['#17191E', '#22262D']}
                   style={styles.activeTab}
                   start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                 >
                   <Ionicons name={iconName} size={16} color="#E2C275" />
                   <Text style={styles.activeText}>{label}</Text>
                 </LinearGradient>
              ) : (
                <View style={styles.inactiveTab}>
                  <Ionicons name={iconName} size={22} color="#555D6A" />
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
      <NavigationContainer>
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
    borderTopWidth: 1,
    borderTopColor: '#3A404D',
    borderBottomWidth: 1,
    borderBottomColor: '#0E1013',
    paddingHorizontal: 12,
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
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inactiveTab: {
    padding: 12,
  },
});
