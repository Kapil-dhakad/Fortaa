import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  forgotPasswordApi,
  verifyResetOtpApi,
  resetPasswordApi,
} from '../services/api';

export default function ForgotPasswordModal({
  visible,
  initialIdentifier = '',
  onClose,
  onSuccess,
}) {
  const [step, setStep] = useState('request'); // 'request' | 'otp' | 'new-password' | 'success'
  const [identifier, setIdentifier] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [timer, setTimer] = useState(45);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setStep('request');
      setIdentifier(initialIdentifier || '');
      setMaskedTarget('');
      setOtp('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg('');
      setTimer(45);
    }
  }, [visible, initialIdentifier]);

  useEffect(() => {
    if (!visible || step !== 'otp' || timer <= 0) return;
    const id = setInterval(() => {
      setTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [visible, step, timer]);

  const handleRequestOtp = async () => {
    const clean = identifier.trim();
    if (!clean) {
      setErrorMsg('Please enter your registered email or mobile number.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await forgotPasswordApi(clean);
      setMaskedTarget(data.maskedTarget || clean);
      setOtp('');
      setTimer(45);
      setStep('otp');
    } catch (err) {
      setErrorMsg(err.message || 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = otp.replace(/\D/g, '').trim();
    if (cleanOtp.length < 6) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await verifyResetOtpApi({ identifier: identifier.trim(), otp: cleanOtp });
      setResetToken(data.resetToken || '');
      setStep('new-password');
    } catch (err) {
      setErrorMsg(err.message || 'Incorrect verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      await resetPasswordApi({
        identifier: identifier.trim(),
        resetToken,
        newPassword,
      });
      setStep('success');
    } catch (err) {
      setErrorMsg(err.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        style={styles.backdrop}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={styles.card}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>
                {step === 'request'
                  ? 'Reset Password'
                  : step === 'otp'
                  ? 'Verify OTP Code'
                  : step === 'new-password'
                  ? 'Set New Password'
                  : 'Password Updated!'}
              </Text>
              <Text style={styles.subtitle}>
                {step === 'request'
                  ? 'Enter your registered email or mobile number'
                  : step === 'otp'
                  ? `Enter the 6-digit code sent to ${maskedTarget}`
                  : step === 'new-password'
                  ? 'Create a strong new password for your account'
                  : 'You can now log in with your new password'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={15} color="#DC2626" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {step === 'request' && (
              <View style={styles.body}>
                <Text style={styles.label}>Email or Mobile Number</Text>
                <View style={styles.inputWrap}>
                  <Feather name="mail" size={16} color="#5321E8" />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. you@example.com or 9876543210"
                    placeholderTextColor="#94A3B8"
                    value={identifier}
                    onChangeText={(t) => {
                      setIdentifier(t);
                      setErrorMsg('');
                    }}
                    autoCapitalize="none"
                  />
                </View>

                <TouchableOpacity
                  onPress={handleRequestOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#BC45F8', '#5321E8']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Send Verification Code</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}

            {step === 'otp' && (
              <View style={styles.body}>
                <Text style={styles.label}>6-Digit OTP</Text>
                <TextInput
                  style={[styles.inputWrap, styles.otpInput]}
                  placeholder="• • • • • •"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={(t) => {
                    setOtp(t.replace(/\D/g, ''));
                    setErrorMsg('');
                  }}
                />

                <View style={styles.resendRow}>
                  {timer > 0 ? (
                    <Text style={styles.timerText}>Resend code in {timer}s</Text>
                  ) : (
                    <TouchableOpacity onPress={handleRequestOtp} disabled={loading}>
                      <Text style={styles.resendLink}>Resend Verification Code</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  onPress={handleVerifyOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#BC45F8', '#5321E8']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Verify OTP</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}

            {step === 'new-password' && (
              <View style={styles.body}>
                <Text style={styles.label}>New Password</Text>
                <View style={styles.inputWrap}>
                  <Feather name="lock" size={16} color="#5321E8" />
                  <TextInput
                    style={styles.input}
                    placeholder="Minimum 6 characters"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showNewPw}
                    value={newPassword}
                    onChangeText={(t) => {
                      setNewPassword(t);
                      setErrorMsg('');
                    }}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowNewPw((p) => !p)}>
                    <Feather name={showNewPw ? 'eye' : 'eye-off'} size={17} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Confirm New Password</Text>
                <View style={styles.inputWrap}>
                  <Feather name="lock" size={16} color="#5321E8" />
                  <TextInput
                    style={styles.input}
                    placeholder="Re-enter password"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showConfirmPw}
                    value={confirmPassword}
                    onChangeText={(t) => {
                      setConfirmPassword(t);
                      setErrorMsg('');
                    }}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowConfirmPw((p) => !p)}>
                    <Feather name={showConfirmPw ? 'eye' : 'eye-off'} size={17} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={handleResetPassword}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#BC45F8', '#5321E8']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Update Password</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}

            {step === 'success' && (
              <View style={[styles.body, { alignItems: 'center', paddingVertical: 12 }]}>
                <View style={styles.successCircle}>
                  <Feather name="check" size={28} color="#059669" />
                </View>
                <Text style={styles.successHeading}>Password Changed Successfully</Text>
                <Text style={styles.successSub}>
                  Use your updated password to sign in to your Fortaa account.
                </Text>
                <TouchableOpacity
                  style={{ width: '100%' }}
                  onPress={() => {
                    if (onSuccess) onSuccess(identifier.trim());
                    onClose();
                  }}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#BC45F8', '#5321E8']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>Back to Login</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 17,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    color: '#B91C1C',
    fontWeight: '500',
  },
  body: {
    gap: 10,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    backgroundColor: '#FAF8FE',
    paddingHorizontal: 12,
    height: 46,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#1E1B4B',
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 8,
    color: '#1E1B4B',
  },
  resendRow: {
    alignItems: 'flex-end',
  },
  timerText: {
    fontSize: 12,
    color: '#64748B',
  },
  resendLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5321E8',
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  successCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  successSub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 6,
  },
});
