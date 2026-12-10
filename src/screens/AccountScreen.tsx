import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Alert,
  SafeAreaView,
  TextInput,
  Modal,
  Platform,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { useAuth } from '../context/AuthContextV2';

interface AccountInfo {
  email: string;
  phone: string;
  userId: string;
  joinDate: string;
}

const AccountScreen = ({ navigation }: { navigation?: any }) => {
  const { user, changePassword, changeEmail, deleteAccount } = useAuth();

  const [accountInfo] = useState<AccountInfo>({
    email: user?.email || '',
    phone: 'Not provided',
    userId: user?.id || '',
    joinDate: user?.createdAt
      ? new Date(user.createdAt).toLocaleDateString()
      : 'Recently joined',
  });

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all password fields');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Error', 'New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Error', 'New password must be at least 8 characters');
      return;
    }
    try {
      await changePassword(currentPassword, newPassword);
      Alert.alert('Success', 'Password changed successfully!');
      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Could not change password');
    }
  };

  const handleChangeEmail = async () => {
    const email = newEmail.trim().toLowerCase();
    if (!emailCurrentPassword || !email) {
      Alert.alert('Error', 'Enter your new email and current password.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    try {
      await changeEmail(emailCurrentPassword, email);
      setShowEmailModal(false);
      setNewEmail('');
      setEmailCurrentPassword('');
      Alert.alert('Email updated', 'Your account email has been changed.');
    } catch (error: any) {
      Alert.alert('Could not change email', error?.message || 'Please try again.');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to permanently delete your account? This action cannot be undone.',
      [
        { text: 'Cancel', onPress: () => {}, style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount();
            } catch (error: any) {
              Alert.alert('Error', error?.message || 'Could not delete account');
            }
          },
        },
      ],
    );
  };

  return (
    <LinearGradient
      colors={['#2E103C', '#180B28', '#220E36']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradientBackground}
    >
      {/* Ambient Dreamy Glow Orbs */}
      <View style={styles.topLeftGlow} pointerEvents="none" />
      <View style={styles.midRightGlow} pointerEvents="none" />
      <View style={styles.bottomLeftGlow} pointerEvents="none" />

      {/* Subtle Floating Decorative Hearts */}
      <Icon
        name="heart"
        size={38}
        color="rgba(255, 62, 157, 0.12)"
        style={styles.bgHeartTop}
      />
      <Icon
        name="heart"
        size={56}
        color="rgba(168, 85, 247, 0.1)"
        style={styles.bgHeartMid}
      />
      <Icon
        name="heart"
        size={44}
        color="rgba(255, 62, 157, 0.1)"
        style={styles.bgHeartBottom}
      />

      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle="light-content"
          translucent
          backgroundColor="transparent"
        />

        {/* Glass Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.glassIconButton}
            onPress={() => navigation?.goBack()}
            activeOpacity={0.75}
          >
            <Icon name="chevron-back" size={22} color="#FFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Account</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Account Info Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Account Information</Text>
              <View style={styles.sectionAccentLine} />
            </View>

            <View style={styles.glassCard}>
              <TouchableOpacity
                style={styles.infoItem}
                activeOpacity={0.7}
                onPress={() => { setNewEmail(user?.email || ''); setShowEmailModal(true); }}
              >
                <View style={styles.infoLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="mail" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.infoTextContainer}>
                    <Text style={styles.infoLabel}>Email</Text>
                    <Text style={styles.infoValue} numberOfLines={1}>
                      {user?.email || accountInfo.email}
                    </Text>
                  </View>
                </View>
                <Icon
                  name="chevron-forward"
                  size={18}
                  color="rgba(255, 255, 255, 0.45)"
                />
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.infoItem}
                activeOpacity={0.7}
                onPress={() =>
                  Alert.alert('Change Phone', 'Phone change feature coming soon')
                }
              >
                <View style={styles.infoLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="call" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.infoTextContainer}>
                    <Text style={styles.infoLabel}>Phone Number</Text>
                    <Text style={styles.infoValue}>{accountInfo.phone}</Text>
                  </View>
                </View>
                <Icon
                  name="chevron-forward"
                  size={18}
                  color="rgba(255, 255, 255, 0.45)"
                />
              </TouchableOpacity>

              <View style={styles.divider} />

              <View style={styles.infoItem}>
                <View style={styles.infoLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="person" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.infoTextContainer}>
                    <Text style={styles.infoLabel}>User ID</Text>
                    <Text style={styles.infoValue} numberOfLines={1}>
                      {accountInfo.userId}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoItem}>
                <View style={styles.infoLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="calendar" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.infoTextContainer}>
                    <Text style={styles.infoLabel}>Member Since</Text>
                    <Text style={styles.infoValue}>{accountInfo.joinDate}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Security Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Security</Text>
              <View style={styles.sectionAccentLine} />
            </View>

            <View style={styles.glassCard}>
              <TouchableOpacity
                style={styles.settingItem}
                activeOpacity={0.75}
                onPress={() => setShowPasswordModal(true)}
              >
                <View style={styles.settingLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="lock-closed" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.settingTextWrap}>
                    <Text style={styles.settingTitle}>Change Password</Text>
                    <Text style={styles.settingSubtitle}>
                      Update your account password
                    </Text>
                  </View>
                </View>
                <Icon
                  name="chevron-forward"
                  size={18}
                  color="rgba(255, 255, 255, 0.45)"
                />
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.settingItem}
                activeOpacity={0.75}
                onPress={() =>
                  Alert.alert(
                    'Two-Factor Auth',
                    'Two-factor authentication coming soon',
                  )
                }
              >
                <View style={styles.settingLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="shield-checkmark" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.settingTextWrap}>
                    <Text style={styles.settingTitle}>
                      Two-Factor Authentication
                    </Text>
                    <Text style={styles.settingSubtitle}>
                      Add extra security to your account
                    </Text>
                  </View>
                </View>
                <Icon
                  name="chevron-forward"
                  size={18}
                  color="rgba(255, 255, 255, 0.45)"
                />
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.settingItem}
                activeOpacity={0.75}
                onPress={() =>
                  Alert.alert(
                    'Active Sessions',
                    'Active sessions management coming soon',
                  )
                }
              >
                <View style={styles.settingLeft}>
                  <LinearGradient
                    colors={['rgba(255, 62, 157, 0.3)', 'rgba(139, 92, 246, 0.25)']}
                    style={styles.iconPill}
                  >
                    <Icon name="phone-portrait" size={20} color="#FF7EB9" />
                  </LinearGradient>
                  <View style={styles.settingTextWrap}>
                    <Text style={styles.settingTitle}>Active Sessions</Text>
                    <Text style={styles.settingSubtitle}>
                      Manage devices logged in to your account
                    </Text>
                  </View>
                </View>
                <Icon
                  name="chevron-forward"
                  size={18}
                  color="rgba(255, 255, 255, 0.45)"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Danger Zone */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Danger Zone</Text>
              <View style={styles.sectionAccentLineDanger} />
            </View>

            <TouchableOpacity
              style={styles.dangerButton}
              activeOpacity={0.8}
              onPress={handleDeleteAccount}
            >
              <Icon name="trash" size={20} color="#FF5E7E" />
              <Text style={styles.dangerButtonText}>Delete Account</Text>
            </TouchableOpacity>

            <Text style={styles.dangerWarning}>
              Deleting your account is permanent and cannot be undone. All your
              data will be lost.
            </Text>
          </View>

          <View style={styles.bottomSpacing} />
        </ScrollView>

        {/* Change Password Modal */}
        <Modal
          visible={showPasswordModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowPasswordModal(false)}
        >
          <LinearGradient
            colors={['#2B103A', '#170A26', '#210D35']}
            style={styles.modalGradient}
          >
            <SafeAreaView style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <TouchableOpacity
                  onPress={() => setShowPasswordModal(false)}
                  style={styles.modalActionWrap}
                >
                  <Text style={styles.modalCloseButton}>Cancel</Text>
                </TouchableOpacity>

                <Text style={styles.modalTitle}>Change Password</Text>

                <TouchableOpacity
                  onPress={handleChangePassword}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#FF2E93', '#8B5CF6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.modalSavePill}
                  >
                    <Text style={styles.modalSaveButton}>Save</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.modalContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.passwordField}>
                  <Text style={styles.fieldLabel}>Current Password</Text>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Enter current password"
                    placeholderTextColor="rgba(255, 255, 255, 0.38)"
                    secureTextEntry
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                  />
                </View>

                <View style={styles.passwordField}>
                  <Text style={styles.fieldLabel}>New Password</Text>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Enter new password"
                    placeholderTextColor="rgba(255, 255, 255, 0.38)"
                    secureTextEntry
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                </View>

                <View style={styles.passwordField}>
                  <Text style={styles.fieldLabel}>Confirm New Password</Text>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Confirm new password"
                    placeholderTextColor="rgba(255, 255, 255, 0.38)"
                    secureTextEntry
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                  />
                </View>

                <View style={styles.hintCard}>
                  <Icon
                    name="information-circle"
                    size={18}
                    color="#FF7EB9"
                    style={{ marginTop: 1 }}
                  />
                  <Text style={styles.passwordHint}>
                    Password must be at least 8 characters long and contain a mix
                    of letters, numbers, and special characters.
                  </Text>
                </View>
              </ScrollView>
            </SafeAreaView>
          </LinearGradient>
        </Modal>

        <Modal visible={showEmailModal} transparent animationType="fade" onRequestClose={() => setShowEmailModal(false)}>
          <View style={styles.emailModalBackdrop}>
            <LinearGradient colors={['#32143f', '#160d2e', '#241243']} style={styles.emailModalCard}>
              <View style={styles.emailModalHeader}>
                <Text style={styles.emailModalTitle}>Change Email</Text>
                <TouchableOpacity onPress={() => setShowEmailModal(false)} accessibilityLabel="Close email dialog">
                  <Icon name="close" size={23} color="#fff" />
                </TouchableOpacity>
              </View>
              <Text style={styles.emailModalHint}>Confirm your password and enter the email you want to use to sign in.</Text>
              <Text style={styles.fieldLabel}>New Email</Text>
              <TextInput
                style={styles.emailInput}
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder="name@example.com"
                placeholderTextColor="rgba(255,255,255,0.42)"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
              />
              <Text style={styles.fieldLabel}>Current Password</Text>
              <TextInput
                style={styles.emailInput}
                value={emailCurrentPassword}
                onChangeText={setEmailCurrentPassword}
                placeholder="Enter current password"
                placeholderTextColor="rgba(255,255,255,0.42)"
                secureTextEntry
                textContentType="password"
              />
              <TouchableOpacity onPress={handleChangeEmail} activeOpacity={0.85} style={styles.emailSaveWrap}>
                <LinearGradient colors={['#FF2E93', '#8B5CF6']} style={styles.emailSaveButton}>
                  <Text style={styles.modalSaveButton}>Update Email</Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientBackground: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  /* Dreamy Ambient Glows matching Amorvi theme */
  topLeftGlow: {
    position: 'absolute',
    top: -60,
    left: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255, 46, 147, 0.25)',
  },
  midRightGlow: {
    position: 'absolute',
    top: '38%',
    right: -80,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(139, 92, 246, 0.22)',
  },
  bottomLeftGlow: {
    position: 'absolute',
    bottom: -40,
    left: -50,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(255, 46, 147, 0.2)',
  },
  bgHeartTop: {
    position: 'absolute',
    top: 95,
    right: 36,
    transform: [{ rotate: '15deg' }],
  },
  bgHeartMid: {
    position: 'absolute',
    top: '46%',
    left: 22,
    transform: [{ rotate: '-18deg' }],
  },
  bgHeartBottom: {
    position: 'absolute',
    bottom: 90,
    right: 28,
    transform: [{ rotate: '12deg' }],
  },

  /* Header */
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  glassIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF2E93',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  headerSpacer: {
    width: 40,
  },

  /* Scroll & Sections */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 80,
  },
  section: {
    marginBottom: 26,
  },
  sectionHeaderRow: {
    marginBottom: 12,
    paddingLeft: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.72)',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  sectionAccentLine: {
    width: 26,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FF2E93',
  },
  sectionAccentLineDanger: {
    width: 26,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FF5E7E',
  },

  /* Glass Cards */
  glassCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    shadowColor: '#120520',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 6,
  },
  iconPill: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 126, 185, 0.35)',
  },
  infoItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 14,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.55)',
    marginBottom: 3,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    marginHorizontal: 16,
  },

  /* Security Settings */
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 14,
  },
  settingTextWrap: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  settingSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.55)',
  },

  /* Danger Zone */
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 59, 92, 0.14)',
    borderRadius: 24,
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 94, 126, 0.45)',
    gap: 8,
    marginBottom: 12,
    shadowColor: '#FF2E63',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  dangerButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FF708D',
    letterSpacing: 0.3,
  },
  dangerWarning: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 12,
  },
  bottomSpacing: {
    height: 40,
  },

  /* Modal */
  modalGradient: {
    flex: 1,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  modalActionWrap: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  modalCloseButton: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.65)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalSavePill: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: '#FF2E93',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  modalSaveButton: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 22,
  },
  passwordField: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 8,
    paddingLeft: 4,
  },
  passwordInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  hintCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  passwordHint: {
    flex: 1,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
    lineHeight: 18,
  },
  emailModalBackdrop: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: 'rgba(5, 3, 14, 0.74)' },
  emailModalCard: { borderRadius: 22, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  emailModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  emailModalTitle: { color: '#fff', fontSize: 21, fontWeight: '800' },
  emailModalHint: { color: 'rgba(255,255,255,0.68)', fontSize: 13, lineHeight: 19, marginBottom: 17 },
  emailInput: { height: 48, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,126,185,0.35)', backgroundColor: 'rgba(255,255,255,0.07)', color: '#fff', paddingHorizontal: 13, marginBottom: 14 },
  emailSaveWrap: { marginTop: 5 },
  emailSaveButton: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});

export default AccountScreen;
