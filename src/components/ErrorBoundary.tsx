import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  private reset = () => {
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <View style={styles.wrap} accessibilityRole="alert">
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.6}>
          Something went wrong
        </Text>
        <Text style={styles.body} maxFontSizeMultiplier={1.8}>
          Seeker Companion hit an unexpected error. Tickets and scope notes already saved on this device are still stored locally.
        </Text>
        <TouchableOpacity onPress={this.reset} accessibilityRole="button" accessibilityLabel="Try again">
          <LinearGradient colors={['#E5C87E', '#C4A836']} style={styles.button} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.4}>Try again</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#13151A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginBottom: 12, textAlign: 'center' },
  body: { color: '#A0ADC0', fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 24 },
  button: { paddingVertical: 14, paddingHorizontal: 28, borderRadius: 24 },
  buttonText: { color: '#2A240A', fontSize: 16, fontWeight: '800' },
});
