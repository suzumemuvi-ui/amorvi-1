import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Switch,
  Alert,
  SafeAreaView,
  Modal,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { useAuth } from '../context/AuthContextV2';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../context/ThemeContext';
import { useLanguage, type AppLanguage } from '../context/LanguageContext';

interface SettingsState {
  notificationsEnabled: boolean;
  newMessagesEnabled: boolean;
}

const SettingsScreen = ({ navigation }: { navigation?: any }) => {
  const { logout, user } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [profileImageFailed, setProfileImageFailed] = useState(false);
  const profileImage = user?.images?.find(image => typeof image === 'string' && image.trim().length > 0);
  useEffect(() => setProfileImageFailed(false), [profileImage]);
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
    Promise.all([
      AsyncStorage.setItem('notificationsEnabled', JSON.stringify(next.notificationsEnabled)),
      AsyncStorage.setItem('newMessagesEnabled', JSON.stringify(next.newMessagesEnabled)),
    ]).catch(() => {});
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
      t('Log Out'),
      'Are you sure you want to log out?',
      [
        { text: t('Cancel'), onPress: () => {}, style: 'cancel' },
        {
          text: t('Log Out'),
          onPress: logout,
          style: 'destructive',
        },
      ],
    );
  };

  const handleSettingPress = (title: string) => {
    Alert.alert(title, 'Preferences can be managed from the Amorvi settings options below.');
  };

  const chooseLanguage = async (nextLanguage: AppLanguage) => {
    try {
      await setLanguage(nextLanguage);
      setShowLanguagePicker(false);
    } catch {
      Alert.alert(t('Language'), 'Could not save your language preference. Please try again.');
    }
  };

  return (
    <SafeAreaView style={[settingsUi.screen, { backgroundColor: palette.bg }]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={palette.bg} />

      <LinearGradient
        colors={dark ? ['#762333', '#4b202d', '#07131d'] : ['#bd2638', '#762333', '#eeeafb']}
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
            <Text style={settingsUi.headerTitle}>{t('Settings')}</Text>
            <Text style={settingsUi.headerSubtitle}>{t('Personalize your Amorvi')}</Text>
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
          {profileImage && !profileImageFailed ? (
            <Image
              source={{ uri: profileImage }}
              style={settingsUi.profileAvatar}
              onError={() => setProfileImageFailed(true)}
            />
          ) : (
            <Icon name="person-circle" size={60} color={palette.muted} style={settingsUi.profileIcon} />
          )}
          <View style={settingsUi.profileText}>
            <Text style={[settingsUi.profileName, { color: palette.text }]}>{t('Hello, {name}', { name: user?.name || 'User' })}</Text>
            <Text style={[settingsUi.profileEmail, { color: palette.muted }]}>{user?.email}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={settingsUi.editProfileButton}
          onPress={() => navigation?.navigate('EditProfile')}
          activeOpacity={0.8}
        >
          <Icon name="create-outline" size={16} color="#9f2035" />
          <Text style={settingsUi.editProfileText}>{t('Edit Profile')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={settingsUi.scroll}
        contentContainerStyle={settingsUi.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>{t('PREFERENCES')}</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <View style={settingsUi.settingRow}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#f7e6e4' }]}>
              <Icon name="notifications" size={21} color="#bd2638" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Notifications')}</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>{t('Matches and activity alerts')}</Text>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: '#D8DAE5', true: '#bd2638' }}
              thumbColor="#FFF"
            />
          </View>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <View style={settingsUi.settingRow}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#f7e6e4' }]}>
              <Icon name="chatbubble" size={20} color="#762333" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('New messages')}</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>{t('Chat notification sounds')}</Text>
            </View>
            <Switch
              value={settings.newMessagesEnabled}
              onValueChange={handleToggleMessages}
              trackColor={{ false: '#D8DAE5', true: '#bd2638' }}
              thumbColor="#FFF"
            />
          </View>
        </View>

        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>{t('ACCOUNT & PRIVACY')}</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <TouchableOpacity style={settingsUi.settingRow} onPress={() => navigation?.navigate('Account')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#f7e6e4' }]}>
              <Icon name="person-circle" size={21} color="#762333" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Account')}</Text>
              <Text numberOfLines={1} style={[settingsUi.settingDescription, { color: palette.muted }]}>{user?.email || t('Manage account')}</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Privacy & Safety')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#EAF8F4' }]}>
              <Icon name="shield-checkmark" size={21} color="#43A88B" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Privacy & Safety')}</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>{t('Control your profile visibility')}</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => setShowLanguagePicker(true)}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#FFF4E8' }]}>
              <Icon name="globe" size={21} color="#D89447" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Language')}</Text>
              <Text style={[settingsUi.settingDescription, { color: palette.muted }]}>{t('App language')}</Text>
            </View>
            <Text style={[settingsUi.valuePill, { color: palette.text, borderColor: palette.line }]}>{t(language === 'en' ? 'English' : 'Macedonian')}</Text>
          </TouchableOpacity>
        </View>

        <Text style={[settingsUi.sectionTitle, { color: palette.muted }]}>{t('SUPPORT')}</Text>
        <View style={[settingsUi.card, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Help & Support')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#f0e6e3' }]}>
              <Icon name="help-circle" size={21} color="#9f2035" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Help & Support')}</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>

          <View style={[settingsUi.divider, { backgroundColor: palette.line }]} />

          <TouchableOpacity style={settingsUi.settingRow} onPress={() => handleSettingPress('Terms & Policies')}>
            <View style={[settingsUi.iconBubble, { backgroundColor: '#F1F1F6' }]}>
              <Icon name="document-text" size={21} color="#777A91" />
            </View>
            <View style={settingsUi.settingCopy}>
              <Text style={[settingsUi.settingTitle, { color: palette.text }]}>{t('Terms & Policies')}</Text>
            </View>
            <Icon name="chevron-forward" size={19} color={palette.muted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={settingsUi.logoutButton} onPress={handleLogOut} activeOpacity={0.85}>
          <LinearGradient
            colors={['#bd2638', '#762333']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={settingsUi.logoutGradient}
          >
            <Icon name="log-out-outline" size={21} color="#FFF" />
            <Text style={settingsUi.logoutText}>{t('Log Out')}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={showLanguagePicker} transparent animationType="fade" onRequestClose={() => setShowLanguagePicker(false)}>
        <View style={settingsUi.languageBackdrop}>
          <View style={[settingsUi.languageCard, { backgroundColor: palette.surface, borderColor: palette.line }]}>
            <Text style={[settingsUi.languageTitle, { color: palette.text }]}>{t('Choose language')}</Text>
            {([{ code: 'en', label: 'English' }, { code: 'mk', label: 'Macedonian' }] as const).map(option => (
              <TouchableOpacity key={option.code} style={[settingsUi.languageOption, { borderColor: palette.line }]} onPress={() => chooseLanguage(option.code)}>
                <Text style={[settingsUi.languageOptionText, { color: palette.text }]}>{t(option.label)}</Text>
                {language === option.code && <Icon name="checkmark-circle" size={22} color="#bd2638" />}
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setShowLanguagePicker(false)} style={settingsUi.languageCancel}>
              <Text style={settingsUi.languageCancelText}>{t('Cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 14,
    backgroundColor: '#f7e6e4',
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
    backgroundColor: '#f7e6e4',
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
    color: '#9f2035',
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
  languageBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(8, 5, 20, 0.68)' },
  languageCard: { borderRadius: 22, borderWidth: 1, padding: 20, elevation: 12 },
  languageTitle: { fontSize: 19, fontWeight: '800', marginBottom: 12 },
  languageOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  languageOptionText: { fontSize: 16, fontWeight: '600' },
  languageCancel: { alignSelf: 'flex-end', marginTop: 16, paddingHorizontal: 8, paddingVertical: 6 },
  languageCancelText: { color: '#bd2638', fontWeight: '800', fontSize: 15 },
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
