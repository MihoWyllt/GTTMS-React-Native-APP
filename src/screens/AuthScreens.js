import React, { useRef, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { USER_ROLES } from '../models/gttmsData';
import {
  GttmsAuthOutlinedButton,
  GttmsInputField,
} from '../components/GttmsComponents';
import { gttmsApi } from '../services/apiClient';

const LOGO_WHITE = require('../../assets/gttms_logo.png');

export function LoginScreen({
  selectedRole,
  onSelectRole,
  onLoginSubmit,
  onResetResidentPassword,
  onContinueAsGuest,
  onGoToSignUp,
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetContact, setResetContact] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resetFeedback, setResetFeedback] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  const isDriverRole = selectedRole === USER_ROLES.DRIVER;

  const handleLogin = async () => {
    setStatusMessage('');

    if (!username.trim() || !password) {
      setStatusMessage('Enter your username and password.');
      return;
    }

    try {
      const res = await onLoginSubmit(
        username.trim(),
        password,
        selectedRole
      );

      if (!res?.ok) {
        setStatusMessage(res?.message || 'Login failed. Please try again.');
      } else {
        setStatusMessage('');
      }
    } catch (error) {
      console.log('LOGIN SCREEN ERROR:', error);
      setStatusMessage('Unable to log in. Please try again.');
    }
  };

  const handleSendResidentOtp = async () => {
    const digits = resetContact.replace(/\D/g, '');

    if (digits.length !== 10 || !digits.startsWith('9')) {
      setResetSuccess(false);
      setResetFeedback(
        'Enter your registered 10-digit +63 mobile number (starting with 9).'
      );
      return;
    }

    try {
      const formattedPhone = `+63${digits}`;

      await gttmsApi.requestResidentOtpReset({
        phone: formattedPhone,
      });

      setOtpSent(true);
      setResetSuccess(true);
      setResetFeedback(
        `4-digit OTP sent to ${formattedPhone} (Demo OTP: 1234).`
      );
    } catch (error) {
      console.log('RESIDENT OTP ERROR:', error);
      setResetSuccess(false);
      setResetFeedback('Unable to send OTP. Please try again.');
    }
  };

  const handleRequestReset = async () => {
    try {
      if (isDriverRole) {
        const clean = resetContact.trim();

        if (!clean) {
          setResetSuccess(false);
          setResetFeedback(
            'Enter your registered phone number or email address.'
          );
          return;
        }

        const channel = clean.includes('@') ? 'email' : 'phone';

        await gttmsApi.requestAdminPasswordReset({
          contact: clean,
          channel,
        });

        setResetSuccess(true);
        setResetFeedback(
          `Admin password reset request submitted via ${channel.toUpperCase()} for "${clean}".`
        );
        return;
      }

      const res = onResetResidentPassword({
        phone: resetContact,
        otp: resetOtp,
        newPassword,
      });

      if (res.ok) {
        await gttmsApi.verifyResidentOtpReset({
          phone: res.normalizedPhone,
          otp: resetOtp,
          newPassword,
        });
      }

      setResetSuccess(res.ok);
      setResetFeedback(res.message);
    } catch (error) {
      console.log('PASSWORD RESET ERROR:', error);
      setResetSuccess(false);
      setResetFeedback('Unable to process the request. Please try again.');
    }
  };

  const openResetModal = () => {
    setResetContact('');
    setResetOtp('');
    setNewPassword('');
    setOtpSent(false);
    setResetSuccess(false);
    setResetFeedback('');
    setShowResetModal(true);
  };

  const changeRole = (role) => {
    onSelectRole(role);
    setStatusMessage('');
    setUsername('');
    setPassword('');
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={LOGO_WHITE}
          style={styles.logo}
          resizeMode="contain"
        />

        {/* Resident / Driver Selector */}
        <View style={styles.rolePillWrap}>
          <TouchableOpacity
            style={[
              styles.roleChip,
              !isDriverRole && styles.roleChipActive,
            ]}
            onPress={() => changeRole(USER_ROLES.RESIDENT)}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.roleChipText,
                !isDriverRole && styles.roleChipTextActive,
              ]}
            >
              Resident / Guest
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleChip,
              isDriverRole && styles.roleChipActive,
            ]}
            onPress={() => changeRole(USER_ROLES.DRIVER)}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.roleChipText,
                isDriverRole && styles.roleChipTextActive,
              ]}
            >
              Driver (Staff)
            </Text>
          </TouchableOpacity>
        </View>

        {/* Login Fields */}
        <View style={styles.formGap}>
          <GttmsInputField
            value={username}
            onChangeText={setUsername}
            placeholder="Username"
            autoCapitalize="none"
            keyboardType="default"
          />

          <View style={styles.spacer16} />

          <GttmsInputField
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            autoCapitalize="none"
          />
        </View>

        {/* Password Reset */}
        <TouchableOpacity
          style={styles.forgotWrap}
          onPress={openResetModal}
        >
          <Text style={styles.forgotText}>
            {isDriverRole
              ? 'Forgot Your Password? (Admin Reset)'
              : 'Forgot Your Password? (Phone OTP)'}
          </Text>
        </TouchableOpacity>

        <View style={styles.spacer16} />

        <GttmsAuthOutlinedButton
          text="LOGIN"
          onPress={handleLogin}
        />

        {statusMessage ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>
              {statusMessage}
            </Text>
          </View>
        ) : (
          <Text style={styles.demoHint}>
            {isDriverRole
              ? 'Driver Demo: driver / truck17'
              : 'Demo: resident / gttms123 • Registered residents: use your username and password'}
          </Text>
        )}

        {/* Resident Links */}
        {!isDriverRole ? (
          <View style={styles.bottomLinks}>
            <Text style={styles.dontHaveText}>
              Don’t Have an Account?
            </Text>

            <View style={styles.linkRow}>
              <TouchableOpacity onPress={onGoToSignUp}>
                <Text style={styles.underlinedBoldLink}>
                  Sign-Up
                </Text>
              </TouchableOpacity>

              <Text style={styles.orText}>  or  </Text>

              <TouchableOpacity onPress={onContinueAsGuest}>
                <Text style={styles.underlinedBoldLink}>
                  Continue as Guest
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <Text style={styles.staffNote}>
            Driver accounts require Barangay Admin Staff Verification.
          </Text>
        )}
      </ScrollView>

      {/* Password Reset Modal */}
      <Modal
        visible={showResetModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResetModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {isDriverRole
                ? 'Admin Password Reset'
                : 'Resident Password Reset (OTP)'}
            </Text>

            <Text style={styles.modalDesc}>
              {isDriverRole
                ? 'Enter your registered phone number (+63) or email so the Barangay Admin can verify and reset your staff password.'
                : 'Enter your registered +63 phone number to receive a 4-digit OTP and reset your password.'}
            </Text>

            {isDriverRole ? (
              <TextInput
                style={styles.modalInput}
                value={resetContact}
                onChangeText={setResetContact}
                placeholder="Phone (+639...) or Email"
                placeholderTextColor={COLORS.lightPlaceholder}
                autoCapitalize="none"
              />
            ) : (
              <>
                <View style={styles.modalPhoneRow}>
                  <Text style={styles.modalPrefix}>+63</Text>

                  <TextInput
                    style={styles.modalPhoneInput}
                    value={resetContact}
                    onChangeText={setResetContact}
                    placeholder="9171234567"
                    placeholderTextColor={COLORS.lightPlaceholder}
                    keyboardType="phone-pad"
                    maxLength={10}
                  />

                  <TouchableOpacity
                    style={styles.sendOtpBtn}
                    onPress={handleSendResidentOtp}
                  >
                    <Text style={styles.sendOtpBtnText}>
                      {otpSent ? 'Resend' : 'Send OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.modalInput}
                  value={resetOtp}
                  onChangeText={setResetOtp}
                  placeholder="4-Digit OTP (e.g., 1234)"
                  placeholderTextColor={COLORS.lightPlaceholder}
                  keyboardType="number-pad"
                  maxLength={4}
                />

                <TextInput
                  style={styles.modalInput}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New Password (min. 6 characters)"
                  placeholderTextColor={COLORS.lightPlaceholder}
                  secureTextEntry
                  autoCapitalize="none"
                />
              </>
            )}

            {resetFeedback ? (
              <Text
                style={[
                  styles.resetResult,
                  {
                    color: resetSuccess
                      ? COLORS.toggleOnTrack
                      : COLORS.logoutRed,
                  },
                ]}
              >
                {resetFeedback}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setShowResetModal(false)}
                style={styles.modalBtnSec}
              >
                <Text style={styles.modalBtnSecText}>Close</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleRequestReset}
                style={styles.modalBtnPri}
              >
                <Text style={styles.modalBtnPriText}>
                  {isDriverRole ? 'Send Request' : 'Reset Password'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function SignUpScreen({
  onSignUpComplete,
  onBackToLogin,
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [errorMsg, setErrorMsg] = useState('');

  const otpRefs = [
    useRef(null),
    useRef(null),
    useRef(null),
    useRef(null),
  ];

  const handleOtpChange = (idx, text) => {
    const digit = text.replace(/\D/g, '').slice(-1);
    const updated = [...otpDigits];

    updated[idx] = digit;
    setOtpDigits(updated);

    if (digit && idx < 3) {
      otpRefs[idx + 1].current?.focus();
    }
  };

  const handleSubmit = () => {
    const res = onSignUpComplete({
      username,
      password,
      confirmPassword,
      phone,
      otp: otpDigits.join(''),
    });

    if (!res.ok) {
      setErrorMsg(res.message);
    } else {
      setErrorMsg('');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={LOGO_WHITE}
          style={styles.logoSmall}
          resizeMode="contain"
        />

        <Text style={styles.signUpSub}>
          Resident Self-Registration • Auto-removed if inactive 1 month
        </Text>

        <GttmsInputField
          value={username}
          onChangeText={setUsername}
          placeholder="Username"
        />

        <View style={styles.spacer12} />

        <GttmsInputField
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
        />

        <View style={styles.spacer12} />

        <GttmsInputField
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirm Password"
          secureTextEntry
        />

        <View style={styles.spacer12} />

        <GttmsInputField
          value={phone}
          onChangeText={setPhone}
          placeholder="Phone Number (e.g., 9171234567)"
          prefix="+63"
          keyboardType="phone-pad"
          maxLength={10}
        />

        <Text style={styles.otpHeading}>4-Pin OTP</Text>

        <View style={styles.otpRow}>
          {otpDigits.map((digit, idx) => (
            <View key={idx} style={styles.otpBox}>
              <TextInput
                ref={otpRefs[idx]}
                style={styles.otpText}
                value={digit}
                onChangeText={(txt) => handleOtpChange(idx, txt)}
                keyboardType="number-pad"
                maxLength={1}
                textAlign="center"
              />
            </View>
          ))}
        </View>

        <View style={styles.spacer20} />

        <GttmsAuthOutlinedButton
          text="SIGN-UP"
          onPress={handleSubmit}
        />

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>
              {errorMsg}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.backToLoginWrap}
          onPress={onBackToLogin}
        >
          <Text style={styles.underlinedBoldLink}>
            Already have an account? Login
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.brandBlue,
  },
  scrollContent: {
    paddingHorizontal: 28,
    paddingTop: 56,
    paddingBottom: 36,
    alignItems: 'center',
  },
  logo: {
    width: '100%',
    height: 128,
  },
  logoSmall: {
    width: '100%',
    height: 112,
  },
  rolePillWrap: {
    marginTop: 22,
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    padding: 4,
    gap: 6,
  },
  roleChip: {
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  roleChipActive: {
    backgroundColor: '#FFFFFF',
  },
  roleChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  roleChipTextActive: {
    color: COLORS.brandBlue,
  },
  formGap: {
    width: '100%',
    marginTop: 20,
  },
  spacer12: {
    height: 12,
  },
  spacer16: {
    height: 16,
  },
  spacer20: {
    height: 22,
  },
  forgotWrap: {
    alignSelf: 'center',
    alignItems: 'center',
    width: '100%',
    marginTop: 14,
  },
  forgotText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
  errorBanner: {
    width: '100%',
    marginTop: 14,
    backgroundColor: 'rgba(220,38,38,0.9)',
    borderRadius: 10,
    padding: 10,
  },
  errorBannerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  demoHint: {
    marginTop: 14,
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18,
  },
  bottomLinks: {
    width: '100%',
    marginTop: 18,
  },
  dontHaveText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  underlinedBoldLink: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  orText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  staffNote: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  signUpSub: {
    marginTop: 8,
    marginBottom: 18,
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  otpHeading: {
    marginTop: 18,
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  otpRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  otpBox: {
    width: 62,
    height: 70,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpText: {
    width: '100%',
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  backToLoginWrap: {
    marginTop: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.brandBlue,
  },
  modalDesc: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.lightTextSecondary,
  },
  modalInput: {
    marginTop: 12,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderGrey,
    paddingHorizontal: 14,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.lightTextPrimary,
  },
  modalPhoneRow: {
    marginTop: 12,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderGrey,
    paddingLeft: 12,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalPrefix: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.lightTextPrimary,
    marginRight: 6,
  },
  modalPhoneInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.lightTextPrimary,
  },
  sendOtpBtn: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sendOtpBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  resetResult: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.toggleOnTrack,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  modalBtnSec: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalBtnSecText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.lightTextSecondary,
  },
  modalBtnPri: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalBtnPriText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
