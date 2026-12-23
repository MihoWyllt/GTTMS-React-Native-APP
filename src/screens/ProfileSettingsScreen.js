import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../lib/supabase';

const GREEN = '#27834B';
const BLUE = '#2878D0';
const DARK = '#172B22';
const MUTED = '#748078';

function getInitials(name) {
  const clean = String(name || '').trim();
  return clean ? clean.slice(0, 2).toUpperCase() : 'RE';
}

function normalizePhone(value) {
  const phone = String(value || '').trim().replace(/[\s()-]/g, '');

  if (/^\+[1-9]\d{7,14}$/.test(phone)) return phone;
  if (/^09\d{9}$/.test(phone)) return `+63${phone.slice(1)}`;
  if (/^9\d{9}$/.test(phone)) return `+63${phone}`;

  return null;
}

export function ProfileSettingsScreen({
  onBack,
  darkMode = false,
  isDemoMode = false,
  onProfileUpdated,
}) {
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [phoneBusy, setPhoneBusy] = useState(false);

  const [account, setAccount] = useState(null);
  const [email, setEmail] = useState('');
  const [profileName, setProfileName] = useState('');
  const [username, setUsername] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const background = darkMode ? '#172332' : '#F5F8F5';
  const card = darkMode ? '#202F40' : '#FFFFFF';
  const textColor = darkMode ? '#FFFFFF' : DARK;
  const mutedColor = darkMode ? '#B6C3CE' : MUTED;
  const inputBackground = darkMode ? '#172332' : '#F7F9F7';
  const inputBorder = darkMode ? '#3A4B5D' : '#E3EAE4';

  const loadProfile = async () => {
    setLoading(true);

    try {
      if (isDemoMode) {
        throw new Error(
          'Profile Settings are only available to registered residents.'
        );
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData?.user) {
        throw new Error('Please sign in again.');
      }

      const user = authData.user;

      const { data, error } = await supabase
        .from('account')
        .select(
          'account_id, auth_user_id, full_name, email, username, phone_number, role, status'
        )
        .eq('auth_user_id', user.id)
        .eq('role', 'resident')
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        throw new Error('No resident account is linked to this login.');
      }

      setAccount(data);
      setEmail(user.email || data.email || '');
      setProfileName(data.full_name || '');
      setUsername(data.username || '');
    } catch (error) {
      console.log('PROFILE LOAD ERROR:', error);
      Alert.alert(
        'Unable to Load Profile',
        error.message || 'Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSaveProfile = async () => {
    if (savingProfile) return;

    const cleanName = profileName.trim();
    const cleanUsername = username.trim();

    if (!cleanName || !cleanUsername) {
      Alert.alert(
        'Missing Information',
        'Enter both your profile name and username.'
      );
      return;
    }

    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(cleanUsername)) {
      Alert.alert(
        'Invalid Username',
        'Use 3–24 characters: letters, numbers, underscores, or periods.'
      );
      return;
    }

    setSavingProfile(true);

    try {
      const { data, error } = await supabase
        .from('account')
        .update({
          full_name: cleanName,
          username: cleanUsername,
        })
        .eq('account_id', account.account_id)
        .select(
          'account_id, auth_user_id, full_name, email, username, phone_number, role, status'
        )
        .single();

      if (error) throw error;

      setAccount(data);
      setProfileName(data.full_name || '');
      setUsername(data.username || '');
      onProfileUpdated?.(data);

      Alert.alert(
        'Profile Updated',
        'Your profile information has been saved.'
      );
    } catch (error) {
      console.log('PROFILE UPDATE ERROR:', error);
      Alert.alert(
        'Unable to Update Profile',
        error.message || 'Check your account permissions and try again.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (changingPassword) return;

    if (!currentPassword) {
      Alert.alert(
        'Current Password Required',
        'Enter your current password first.'
      );
      return;
    }

    if (newPassword.length < 8) {
      Alert.alert(
        'Password Too Short',
        'Use at least 8 characters.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert(
        'Passwords Do Not Match',
        'Confirm your new password correctly.'
      );
      return;
    }

    if (newPassword === currentPassword) {
      Alert.alert(
        'Choose a New Password',
        'Your new password must be different.'
      );
      return;
    }

    setChangingPassword(true);

    try {
      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email,
          password: currentPassword,
        });

      if (signInError) {
        throw new Error('Your current password is incorrect.');
      }

      const { error: updateError } =
        await supabase.auth.updateUser({
          password: newPassword,
        });

      if (updateError) throw updateError;

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      Alert.alert(
        'Password Updated',
        'Your password has been changed successfully.'
      );
    } catch (error) {
      console.log('PASSWORD UPDATE ERROR:', error);
      Alert.alert(
        'Unable to Change Password',
        error.message || 'Please try again.'
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRequestOtp = async () => {
    if (phoneBusy) return;

    const cleanPhone = normalizePhone(newPhone);

    if (!cleanPhone) {
      Alert.alert(
        'Invalid Mobile Number',
        'Enter a valid number such as 09XXXXXXXXX or +639XXXXXXXXX.'
      );
      return;
    }

    if (cleanPhone === account?.phone_number) {
      Alert.alert(
        'Same Number',
        'That is already your registered mobile number.'
      );
      return;
    }

    setPhoneBusy(true);

    try {
      const { error } = await supabase.auth.updateUser({
        phone: cleanPhone,
      });

      if (error) throw error;

      setNewPhone(cleanPhone);
      setOtp('');
      setOtpSent(true);

      Alert.alert(
        'Verification Requested',
        `Enter the verification code sent to ${cleanPhone}.`
      );
    } catch (error) {
      console.log('PHONE OTP REQUEST ERROR:', error);
      Alert.alert(
        'Unable to Request OTP',
        error.message || 'Check your phone provider and SMS configuration.'
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (phoneBusy) return;

    if (!/^\d{6}$/.test(otp.trim())) {
      Alert.alert('Invalid Code', 'Enter the six-digit OTP.');
      return;
    }

    setPhoneBusy(true);

    try {
      const { error: verifyError } =
        await supabase.auth.verifyOtp({
          phone: newPhone,
          token: otp.trim(),
          type: 'phone_change',
        });

      if (verifyError) throw verifyError;

      const { data, error } = await supabase
        .from('account')
        .update({ phone_number: newPhone })
        .eq('account_id', account.account_id)
        .select(
          'account_id, auth_user_id, full_name, email, username, phone_number, role, status'
        )
        .single();

      if (error) {
        throw new Error(
          `Phone verified, but the account table could not be updated: ${error.message}`
        );
      }

      setAccount(data);
      setNewPhone('');
      setOtp('');
      setOtpSent(false);
      onProfileUpdated?.(data);

      Alert.alert(
        'Mobile Number Updated',
        'Your new number has been verified and saved.'
      );
    } catch (error) {
      console.log('PHONE OTP VERIFY ERROR:', error);
      Alert.alert(
        'Verification Failed',
        error.message || 'Please try again.'
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: inputBackground,
      borderColor: inputBorder,
      color: textColor,
    },
  ];

  if (isDemoMode) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
        <Header onBack={onBack} textColor={textColor} />
        <View style={styles.centerMessage}>
          <Text style={[styles.heading, { color: textColor }]}>
            Demo Account
          </Text>
          <Text style={[styles.description, { color: mutedColor }]}>
            Profile Settings are available for registered residents.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
      <Header onBack={onBack} textColor={textColor} />

      {loading ? (
        <View style={styles.centerMessage}>
          <ActivityIndicator color={GREEN} size="large" />
          <Text style={[styles.description, { color: mutedColor }]}>
            Loading profile...
          </Text>
        </View>
      ) : account ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, { backgroundColor: card }]}>
            <View style={styles.avatarSection}>
              <View style={styles.avatar}>
                <Text style={styles.avatarInitials}>
                  {getInitials(profileName)}
                </Text>
              </View>

              <Text style={[styles.avatarName, { color: textColor }]}>
                {profileName || 'Resident'}
              </Text>
              <Text style={[styles.description, { color: mutedColor }]}>
                Resident Account
              </Text>
            </View>

            <Divider />

            <SectionTitle
              title="Personal Information"
              color={textColor}
            />

            <FieldLabel text="PROFILE NAME" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={profileName}
              onChangeText={setProfileName}
              placeholder="Enter your profile name"
              placeholderTextColor={mutedColor}
              autoCapitalize="words"
            />

            <FieldLabel text="USERNAME" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={username}
              onChangeText={setUsername}
              placeholder="Enter your username"
              placeholderTextColor={mutedColor}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleSaveProfile}
              disabled={savingProfile}
            >
              {savingProfile ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Save Profile
                </Text>
              )}
            </TouchableOpacity>

            <Divider />

            <SectionTitle
              title="Change Password"
              color={textColor}
            />

            <FieldLabel text="CURRENT PASSWORD" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Enter current password"
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <FieldLabel text="NEW PASSWORD" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Enter new password"
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <FieldLabel text="CONFIRM NEW PASSWORD" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter new password"
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <Text style={[styles.helper, { color: mutedColor }]}>
              Use at least 8 characters. Your current password is used only
              to verify your identity.
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleChangePassword}
              disabled={changingPassword}
            >
              {changingPassword ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Update Password
                </Text>
              )}
            </TouchableOpacity>

            <Divider />

            <SectionTitle
              title="Mobile Number"
              color={textColor}
            />

            <FieldLabel
              text="CURRENT REGISTERED NUMBER"
              color={mutedColor}
            />
            <View
              style={[
                styles.currentPhone,
                { backgroundColor: inputBackground },
              ]}
            >
              <Text style={{ color: textColor, fontWeight: '600' }}>
                {account.phone_number || 'No mobile number registered'}
              </Text>
            </View>

            <FieldLabel text="NEW MOBILE NUMBER" color={mutedColor} />
            <TextInput
              style={inputStyle}
              value={newPhone}
              onChangeText={(value) => {
                setNewPhone(value);
                setOtpSent(false);
                setOtp('');
              }}
              editable={!otpSent}
              placeholder="+639XXXXXXXXX"
              placeholderTextColor={mutedColor}
              keyboardType="phone-pad"
            />

            <Text style={[styles.helper, { color: mutedColor }]}>
              Philippine numbers can be entered as 09XXXXXXXXX or
              +639XXXXXXXXX.
            </Text>

            {!otpSent ? (
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleRequestOtp}
                disabled={phoneBusy}
              >
                {phoneBusy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Send Verification OTP
                  </Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.otpNotice}>
                  <Text style={styles.otpNoticeText}>
                    Enter the six-digit code sent to {newPhone}.
                  </Text>
                </View>

                <FieldLabel text="SIX-DIGIT OTP" color={mutedColor} />
                <TextInput
                  style={[inputStyle, styles.otpInput]}
                  value={otp}
                  onChangeText={(value) =>
                    setOtp(value.replace(/[^0-9]/g, '').slice(0, 6))
                  }
                  placeholder="000000"
                  placeholderTextColor={mutedColor}
                  keyboardType="number-pad"
                  maxLength={6}
                />

                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={handleVerifyOtp}
                  disabled={phoneBusy}
                >
                  {phoneBusy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Verify and Save Number
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => {
                    setNewPhone('');
                    setOtp('');
                    setOtpSent(false);
                  }}
                  disabled={phoneBusy}
                >
                  <Text style={styles.cancelText}>
                    Cancel Phone Change
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.centerMessage}>
          <Text style={[styles.heading, { color: textColor }]}>
            Profile Unavailable
          </Text>
          <Text style={[styles.description, { color: mutedColor }]}>
            Your profile could not be loaded.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={loadProfile}
          >
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

function Header({ onBack, textColor }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} style={styles.backButton}>
        <Text style={[styles.backText, { color: textColor }]}>‹</Text>
      </TouchableOpacity>
      <Text style={[styles.headerTitle, { color: textColor }]}>
        Profile Settings
      </Text>
      <View style={{ width: 42 }} />
    </View>
  );
}

function SectionTitle({ title, color }) {
  return (
    <Text style={[styles.sectionTitle, { color }]}>
      {title}
    </Text>
  );
}

function FieldLabel({ text, color }) {
  return (
    <Text style={[styles.fieldLabel, { color }]}>
      {text}
    </Text>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 17,
  },
  backButton: {
    width: 42,
    height: 42,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 38,
    lineHeight: 42,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 35,
  },
  card: {
    borderRadius: 17,
    padding: 17,
    elevation: 2,
    marginTop: 10,
  },
  avatarSection: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  avatar: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '900',
  },
  avatarName: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 9,
    letterSpacing: 0.8,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 7,
  },
  input: {
    minHeight: 47,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 13,
    fontSize: 13,
  },
  primaryButton: {
    minHeight: 46,
    backgroundColor: GREEN,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 15,
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: '#E4EAE5',
    marginVertical: 22,
  },
  helper: {
    fontSize: 10,
    lineHeight: 15,
    marginTop: 7,
  },
  currentPhone: {
    minHeight: 43,
    borderRadius: 10,
    justifyContent: 'center',
    paddingHorizontal: 13,
  },
  otpNotice: {
    backgroundColor: '#E8F4EC',
    borderRadius: 10,
    padding: 12,
    marginTop: 13,
  },
  otpNoticeText: {
    color: '#315B40',
    fontSize: 11,
    lineHeight: 17,
  },
  otpInput: {
    textAlign: 'center',
    letterSpacing: 8,
    fontSize: 19,
    fontWeight: '800',
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: 13,
  },
  cancelText: {
    color: '#C45B50',
    fontSize: 12,
    fontWeight: '700',
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },
  heading: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 8,
  },
});
