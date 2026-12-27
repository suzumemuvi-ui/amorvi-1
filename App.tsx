/**
 * Love Alarm Dating App
 * Combining elements of TikTok, Snapchat, Tinder and Love Alarm
 *
 * @format
 */

import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import TabNavigator from './src/navigation/TabNavigator';
import AuthScreen from './src/screens/AuthScreen';
import {
  AuthProvider,
  useAuth,
} from './src/context/AuthContextV2';
import { PostProvider } from './src/context/PostContextV2';
import { ThemeProvider } from './src/context/ThemeContext';
import { LanguageProvider } from './src/context/LanguageContext';

function AppContent() {
  const { user, token, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#f20b5f" />
        <Text style={styles.loadingText}>Loading Amorvi…</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user && token ? <TabNavigator /> : <AuthScreen />}
    </NavigationContainer>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <LanguageProvider>
          <PostProvider>
            <GestureHandlerRootView style={styles.container}>
              <SafeAreaProvider>
                <SafeAreaView style={styles.safeArea} edges={['top']}>
                  <AppContent />
                </SafeAreaView>
              </SafeAreaProvider>
            </GestureHandlerRootView>
          </PostProvider>
        </LanguageProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: '#07131d',
  },
  loadingText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
});

export default App;
