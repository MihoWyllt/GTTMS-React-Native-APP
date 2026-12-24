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
  language = 'English',
}) {
  const isTagalog = language === 'Tagalog';

  const t = (english, tagalog) =>
    isTagalog ? tagalog : english;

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
          t(
            'Profile Settings are only available to registered residents.',
            'Available lamang ang Mga Setting ng Profile para sa mga rehistradong residente.'
          )
        );
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData?.user) {
        throw new Error(
          t('Please sign in again.', 'Mangyaring mag-sign in muli.')
        );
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
        throw new Error(
          t(
            'No resident account is linked to this login.',
            'Walang resident account na naka-link sa login na ito.'
          )
        );
      }

      setAccount(data);
      setEmail(user.email || data.email || '');
      setProfileName(data.full_name || '');
      setUsername(data.username || '');
    } catch (error) {
      console.log('PROFILE LOAD ERROR:', error);

      Alert.alert(
        t('Unable to Load Profile', 'Hindi Ma-load ang Profile'),
        error.message || t('Please try again.', 'Pakisubukan muli.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  // SAVE PROFILE

  const handleSaveProfile = async () => {
    if (savingProfile) return;

    const cleanName = profileName.trim();
    const cleanUsername = username.trim();

    if (!cleanName || !cleanUsername) {
      Alert.alert(
        t('Missing Information', 'May Kulang na Impormasyon'),
        t(
          'Enter both your profile name and username.',
          'Ilagay ang inyong pangalan at username.'
        )
      );
      return;
    }

    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(cleanUsername)) {
      Alert.alert(
        t('Invalid Username', 'Hindi Wastong Username'),
        t(
          'Use 3–24 characters: letters, numbers, underscores, or periods.',
          'Gumamit ng 3–24 na character: mga letra, numero, underscore, o tuldok.'
        )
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
        t('Profile Updated', 'Na-update ang Profile'),
        t(
          'Your profile information has been saved.',
          'Na-save na ang inyong impormasyon sa profile.'
        )
      );
    } catch (error) {
      console.log('PROFILE UPDATE ERROR:', error);

      Alert.alert(
        t('Unable to Update Profile', 'Hindi Ma-update ang Profile'),
        error.message ||
          t(
            'Check your account permissions and try again.',
            'Suriin ang mga pahintulot ng inyong account at subukan muli.'
          )
      );
    } finally {
      setSavingProfile(false);
    }
  };

  // CHANGE PASSWORD

  const handleChangePassword = async () => {
    if (changingPassword) return;

    if (!currentPassword) {
      Alert.alert(
        t('Current Password Required', 'Kailangan ang Kasalukuyang Password'),
        t(
          'Enter your current password first.',
          'Ilagay muna ang inyong kasalukuyang password.'
        )
      );
      return;
    }

    if (newPassword.length < 8) {
      Alert.alert(
        t('Password Too Short', 'Masyadong Maikli ang Password'),
        t(
          'Use at least 8 characters.',
          'Gumamit ng hindi bababa sa 8 character.'
        )
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert(
        t('Passwords Do Not Match', 'Hindi Magkapareho ang mga Password'),
        t(
          'Confirm your new password correctly.',
          'Tiyaking tama ang pagkumpirma ninyo sa bagong password.'
        )
      );
      return;
    }

    if (newPassword === currentPassword) {
      Alert.alert(
        t('Choose a New Password', 'Pumili ng Bagong Password'),
        t(
          'Your new password must be different.',
          'Dapat iba ang inyong bagong password.'
        )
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
        throw new Error(
          t(
            'Your current password is incorrect.',
            'Mali ang inyong kasalukuyang password.'
          )
        );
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
        t('Password Updated', 'Na-update ang Password'),
        t(
          'Your password has been changed successfully.',
          'Matagumpay na napalitan ang inyong password.'
        )
      );
    } catch (error) {
      console.log('PASSWORD UPDATE ERROR:', error);

      Alert.alert(
        t('Unable to Change Password', 'Hindi Mapalitan ang Password'),
        error.message || t('Please try again.', 'Pakisubukan muli.')
      );
    } finally {
      setChangingPassword(false);
    }
  };

  // REQUEST MOBILE NUMBER OTP

  const handleRequestOtp = async () => {
    if (phoneBusy) return;

    const cleanPhone = normalizePhone(newPhone);

    if (!cleanPhone) {
      Alert.alert(
        t('Invalid Mobile Number', 'Hindi Wastong Mobile Number'),
        t(
          'Enter a valid number such as 09XXXXXXXXX or +639XXXXXXXXX.',
          'Maglagay ng wastong numero tulad ng 09XXXXXXXXX o +639XXXXXXXXX.'
        )
      );
      return;
    }

    if (cleanPhone === account?.phone_number) {
      Alert.alert(
        t('Same Number', 'Parehong Numero'),
        t(
          'That is already your registered mobile number.',
          'Iyan na ang inyong kasalukuyang rehistradong mobile number.'
        )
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
        t('Verification Requested', 'Humiling ng Beripikasyon'),
        `${t(
          'Enter the verification code sent to',
          'Ilagay ang verification code na ipinadala sa'
        )} ${cleanPhone}.`
      );
    } catch (error) {
      console.log('PHONE OTP REQUEST ERROR:', error);

      Alert.alert(
        t('Unable to Request OTP', 'Hindi Makahingi ng OTP'),
        error.message ||
          t(
            'Check your phone provider and SMS configuration.',
            'Suriin ang inyong phone provider at SMS configuration.'
          )
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  // VERIFY MOBILE NUMBER OTP

  const handleVerifyOtp = async () => {
    if (phoneBusy) return;

    if (!/^\d{6}$/.test(otp.trim())) {
      Alert.alert(
        t('Invalid Code', 'Hindi Wastong Code'),
        t(
          'Enter the six-digit OTP.',
          'Ilagay ang anim na digit na OTP.'
        )
      );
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
          t(
            `Phone verified, but the account table could not be updated: ${error.message}`,
            `Na-verify ang numero, ngunit hindi ma-update ang account table: ${error.message}`
          )
        );
      }

      setAccount(data);
      setNewPhone('');
      setOtp('');
      setOtpSent(false);

      onProfileUpdated?.(data);

      Alert.alert(
        t('Mobile Number Updated', 'Na-update ang Mobile Number'),
        t(
          'Your new number has been verified and saved.',
          'Na-verify at na-save na ang inyong bagong numero.'
        )
      );
    } catch (error) {
      console.log('PHONE OTP VERIFY ERROR:', error);

      Alert.alert(
        t('Verification Failed', 'Nabigo ang Beripikasyon'),
        error.message || t('Please try again.', 'Pakisubukan muli.')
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

  // DEMO ACCOUNT

  if (isDemoMode) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
        <Header
          onBack={onBack}
          textColor={textColor}
          isTagalog={isTagalog}
        />

        <View style={styles.centerMessage}>
          <Text style={[styles.heading, { color: textColor }]}>
            {t('Demo Account', 'Demo Account')}
          </Text>

          <Text style={[styles.description, { color: mutedColor }]}>
            {t(
              'Profile Settings are available for registered residents.',
              'Available ang Mga Setting ng Profile para sa mga rehistradong residente.'
            )}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // MAIN SCREEN

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
      <Header
        onBack={onBack}
        textColor={textColor}
        isTagalog={isTagalog}
      />

      {loading ? (
        <View style={styles.centerMessage}>
          <ActivityIndicator color={GREEN} size="large" />

          <Text style={[styles.description, { color: mutedColor }]}>
            {t('Loading profile...', 'Nilo-load ang profile...')}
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
                {profileName || t('Resident', 'Residente')}
              </Text>

              <Text style={[styles.description, { color: mutedColor }]}>
                {t('Resident Account', 'Resident Account')}
              </Text>
            </View>

            <Divider />

            <SectionTitle
              title={t('Personal Information', 'Personal na Impormasyon')}
              color={textColor}
            />

            <FieldLabel
              text={t('PROFILE NAME', 'PANGALAN SA PROFILE')}
              color={mutedColor}
            />

            <TextInput
              style={inputStyle}
              value={profileName}
              onChangeText={setProfileName}
              placeholder={t(
                'Enter your profile name',
                'Ilagay ang inyong pangalan'
              )}
              placeholderTextColor={mutedColor}
              autoCapitalize="words"
            />

            <FieldLabel
              text={t('USERNAME', 'USERNAME')}
              color={mutedColor}
            />

            <TextInput
              style={inputStyle}
              value={username}
              onChangeText={setUsername}
              placeholder={t(
                'Enter your username',
                'Ilagay ang inyong username'
              )}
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
                  {t('Save Profile', 'I-save ang Profile')}
                </Text>
              )}
            </TouchableOpacity>

            <Divider />

            <SectionTitle
              title={t('Change Password', 'Palitan ang Password')}
              color={textColor}
            />

            <FieldLabel
              text={t('CURRENT PASSWORD', 'KASALUKUYANG PASSWORD')}
              color={mutedColor}
            />

            <TextInput
              style={inputStyle}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder={t(
                'Enter current password',
                'Ilagay ang kasalukuyang password'
              )}
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <FieldLabel
              text={t('NEW PASSWORD', 'BAGONG PASSWORD')}
              color={mutedColor}
            />

            <TextInput
              style={inputStyle}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder={t(
                'Enter new password',
                'Ilagay ang bagong password'
              )}
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <FieldLabel
              text={t('CONFIRM NEW PASSWORD', 'KUMPIRMAHIN ANG BAGONG PASSWORD')}
              color={mutedColor}
            />

            <TextInput
              style={inputStyle}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder={t(
                'Re-enter new password',
                'Ilagay muli ang bagong password'
              )}
              placeholderTextColor={mutedColor}
              secureTextEntry
              autoCapitalize="none"
            />

            <Text style={[styles.helper, { color: mutedColor }]}>
              {t(
                'Use at least 8 characters. Your current password is used only to verify your identity.',
                'Gumamit ng hindi bababa sa 8 character. Gagamitin lamang ang kasalukuyang password upang kumpirmahin ang inyong pagkakakilanlan.'
              )}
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
                  {t('Update Password', 'I-update ang Password')}
                </Text>
              )}
            </TouchableOpacity>

            <Divider />

            <SectionTitle
              title={t('Mobile Number', 'Mobile Number')}
              color={textColor}
            />

            <FieldLabel
              text={t(
                'CURRENT REGISTERED NUMBER',
                'KASALUKUYANG REHISTRADONG NUMERO'
              )}
              color={mutedColor}
            />

            <View
              style={[
                styles.currentPhone,
                { backgroundColor: inputBackground },
              ]}
            >
              <Text style={{ color: textColor, fontWeight: '600' }}>
                {account.phone_number ||
                  t(
                    'No mobile number registered',
                    'Walang rehistradong mobile number'
                  )}
              </Text>
            </View>

            <FieldLabel
              text={t('NEW MOBILE NUMBER', 'BAGONG MOBILE NUMBER')}
              color={mutedColor}
            />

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
              {t(
                'Philippine numbers can be entered as 09XXXXXXXXX or +639XXXXXXXXX.',
                'Maaaring ilagay ang Philippine number bilang 09XXXXXXXXX o +639XXXXXXXXX.'
              )}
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
                    {t(
                      'Send Verification OTP',
                      'Ipadala ang Verification OTP'
                    )}
                  </Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.otpNotice}>
                  <Text style={styles.otpNoticeText}>
                    {t(
                      'Enter the six-digit code sent to',
                      'Ilagay ang anim na digit na code na ipinadala sa'
                    )}{' '}
                    {newPhone}.
                  </Text>
                </View>

                <FieldLabel
                  text={t('SIX-DIGIT OTP', 'ANIM NA DIGIT NA OTP')}
                  color={mutedColor}
                />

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
                      {t(
                        'Verify and Save Number',
                        'I-verify at I-save ang Numero'
                      )}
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
                    {t(
                      'Cancel Phone Change',
                      'Kanselahin ang Pagpapalit ng Numero'
                    )}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.centerMessage}>
          <Text style={[styles.heading, { color: textColor }]}>
            {t('Profile Unavailable', 'Hindi Available ang Profile')}
          </Text>

          <Text style={[styles.description, { color: mutedColor }]}>
            {t(
              'Your profile could not be loaded.',
              'Hindi ma-load ang inyong profile.'
            )}
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={loadProfile}
          >
            <Text style={styles.primaryButtonText}>
              {t('Try Again', 'Subukan Muli')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

function Header({ onBack, textColor, isTagalog }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} style={styles.backButton}>
        <Text style={[styles.backText, { color: textColor }]}>‹</Text>
      </TouchableOpacity>

      <Text style={[styles.headerTitle, { color: textColor }]}>
        {isTagalog ? 'Mga Setting ng Profile' : 'Profile Settings'}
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
