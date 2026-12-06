import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Switch,
  Alert,
  SafeAreaView,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { useAuth } from '../context/AuthContextV2';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../context/ThemeContext';

interface SettingsState {
  notificationsEnabled: boolean;
  newMessagesEnabled: boolean;
}

const SettingsScreen = ({ navigation }: { navigation?: any }) => {
  const { logout, user } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const palette = dark
    ? { bg: '#07131d', surface: '#10202d', text: '#f8f9fc', muted: '#b4bdc8', line: '#223342' }
    : { bg: '#f5f6fa', surface: '#ffffff', text: '#17182a', muted: '#6d7287', line: '#e7e8ef' };
  const [settings, setSettings] = useState<SettingsState>({
    notificationsEnabled: true,
    newMessagesEnabled: true,
  });

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const notifications = await AsyncStorage.getItem('notificationsEnabled');
        const newMessages = await AsyncStorage.getItem('newMessagesEnabled');

        if (notifications !== null) {
          setSettings(prev => ({
            ...prev,
            notificationsEnabled: JSON.parse(notifications),
          }));
        }

        if (newMessages !== null) {
          setSettings(prev => ({
            ...prev,
            newMessagesEnabled: JSON.parse(newMessages),
          }));
        }
      } catch (error) {
        console.log('Error loading settings:', error);
      }
    };

    loadSettings();
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('amorviSettings').then(value => {
      if (!value) return;
      try {
        const saved = JSON.parse(value) as Partial<SettingsState>;
        setSettings(current => ({ ...current, ...saved }));
      } catch {}
    });
  }, []);

  const saveSettings = (next: SettingsState) => {
    setSettings(next);
    AsyncStorage.setItem('amorviSettings', JSON.stringify(next)).catch(() => {});
  };

  const handleToggleNotifications = () => {
    const next = { ...settings, notificationsEnabled: !settings.notificationsEnabled };
    saveSettings(next);
  };

  const handleToggleMessages = () => {
    const next = { ...settings, newMessagesEnabled: !settings.newMessagesEnabled };
    saveSettings(next);
  };

  const handleLogOut = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', onPress: () => {}, style: 'cancel' },
        {
          text: 'Log Out',
          onPress: logout,
          style: 'destructive',
        },
      ],
    );
  };

  const handleSettingPress = (title: string) => {
    Alert.alert(title, 'Preferences can be managed from the Amorvi settings options below.');
  };

  return (
    <SafeAreaView style={[settingsUi.screen, { backgroundColor: palette.bg }]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={palette.bg} />

      <LinearGradient
        colors={dark ? ['#7A2A78', '#381F69', '#07131d'] : ['#F56FB3', '#A56ADF', '#EEEAFB']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={settingsUi.header}
      >
        <View style={settingsUi.headerTop}>
          <TouchableOpacity
            style={settingsUi.headerIconButton}
            onPress={() => navigation?.goBack?.()}
            accessibilityLabel="Go back"
          >
            <Icon name="chevron-back" size={24} color="#FFF" />
          </TouchableOpacity>

          <View style={settingsUi.headerTitleWrap}>
            <Text style={settingsUi.headerTitle}>Settings</Text>
            <Text style={settingsUi.headerSubtitle}>Personalize your Amorvi</Text>
          </View>

          <TouchableOpacity
            style={[settingsUi.headerIconButton, settingsUi.themeButton]}
            onPress={toggleTheme}
            accessibilityLabel="Toggle theme"
          >
            <Icon name={dark ? 'sunny-outline' : 'moon-outline'} size={22} color="#FFF" />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <View style={[settingsUi.profileCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
        <View style={settingsUi.profileInfo}>
          <Icon name="person-circle" size={60} color={palette.muted} style={settingsUi.profileIcon} />
          <View style={settingsUi.profileText}>
            <Text style={[settingsUi.profileName, { color: palette.text }]}>Hello, {user?.name || 'User'}</Text>
            <Text style={[settingsUi.profileEmail, { color: palette.muted }]}>{user?.email}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={settingsUi.editProfileButton}
          onPress={() => navigation?.navigate('EditProfile')}
          activeOpacity={0.8}
        >
          <Icon name="create-outline" size={16} color="#C43B8C" />
          <Text style={settingsUi.editProfileText}>Edit Profile</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={settingsUi.scroll}
        contentContainerStyle={settingsUi.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>PREFERENCES</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <View style={settingsUi.settingRow}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#FFF0F7' }]}>
              <Icon name="notifications" size={21} color="#EF3E93" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Notifications</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>Matches and activity alerts</Text>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: '#D8DAE5', true: '#F06DA8' }}
              thumbColor="#FFF"
            />
          </View>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <View style={settingsUi.settingRow}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#EEF2FF' }]}>
              <Icon name="chatbubble" size={20} color="#7B73D9" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>New messages</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>Chat notification sounds</Text>
            </View>
            <Switch
              value={settings.newMessagesEnabled}
              onValueChange={handleToggleMessages}
              trackColor={{ false: '#D8DAE5', true: '#F06DA8' }}
              thumbColor="#FFF"
            />
          </View>
        </View>

        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>ACCOUNT & PRIVACY</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <TouchableOpacity style={settingsUi.settingRow} onPress={() => navigation?.navigate('Account')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#F4EDFF' }]}>
              <Icon name="person-circle" size={21} color="#8E63D8" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Account</Text>
              <Text numberOfLines={1} style={[settingsUi.settingDescription, { color: palette.muted }]}>{user?.email || 'Manage account'}</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Privacy & Safety')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#EAF8F4' }]}>
              <Icon name="shield-checkmark" size={21} color="#43A88B" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Privacy & Safety</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>Control your profile visibility</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Language')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#FFF4E8' }]}>
              <Icon name="globe" size={21} color="#D89447" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Language</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>App language</Text>
            </View>
            <Text style={[settingsUi.valuePill, { color: palette.text, borderColor: palette.line }]}>English</Text>
          </TouchableOpacity>
        </View>

        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>SUPPORT</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Help & Support')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#EAF4FF' }]}>
              <Icon name="help-circle" size={21} color="#4D91D8" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Help & Support</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Terms & Policies')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#F1F1F6' }]}>
              <Icon name="document-text" size={21} color="#777A91" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>Terms & Policies</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={settingsUi.logoutButton} onPress={handleLogOut} activeOpacity={0.85}>
          <LinearGradient
            colors={['#F052A1', '#A858E8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={settingsUi.logoutGradient}
          >
            <Icon name="log-out-outline" size={21} color="#FFF" />
            <Text style={settingsUi.logoutText}>Log Out</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const settingsUi = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    height: 118,
    paddingTop: 12,
    paddingHorizontal: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 3,
  },
  headerTop: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeButton: {
    marginRight: 28,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    color: '#FFF',
  },
  headerSubtitle: {
    marginTop: 1,
    fontSize: 12,
    color: 'rgba(255,255,255,0.82)',
  },
  profileCard: {
    borderRadius: 18,
    overflow: 'hidden',
    marginTop: 14,
    marginBottom: 18,
    marginHorizontal: 16,
    borderWidth: 1,
    elevation: 2,
  },
  profileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  profileIcon: {
    marginRight: 14,
  },
  profileText: {
    flex: 1,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
  },
  profileEmail: {
    fontSize: 13,
    marginTop: 3,
  },
  editProfileButton: {
    backgroundColor: '#FFF0F7',
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 17,
    alignSelf: 'flex-start',
    marginLeft: 90,
    marginBottom: 14,
  },
  editProfileText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#C43B8C',
  },
  scroll: {
    flex: 1,
    paddingTop: 10,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 110,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  settingCopy: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  settingDescription: {
    fontSize: 13,
    color: '#A0A0A0',
  },
  divider: {
    height: 1,
    backgroundColor: '#E8E8E8',
    marginHorizontal: 16,
  },
  valuePill: {
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    fontSize: 13,
    fontWeight: '500',
    alignSelf: 'flex-start',
  },
  logoutButton: {
    marginTop: 12,
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'visible',
  },
  logoutGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    paddingHorizontal: 20,
    borderRadius: 16,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    color: '#FFF',
    marginLeft: 8,
  },
});

export default SettingsScreen;