import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import { getAccountTypes, registerApi, sendEmailOtpApi, verifyEmailOtpApi } from '../services/api';
import LegalDocumentModal from '../components/LegalDocumentModal';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const NAME_REGEX = /^[a-zA-Z\s]{3,50}$/;
const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>_\-+=]).{8,}$/;

const MOBILE_CATEGORIES = [
  'Health & Wellness',
  'Beauty & Personal Care',
  'Lifestyle',
  'Nutrition',
  'FMCG',
  'Technology',
  'Other',
];

const MOBILE_DESIGNATIONS = [
  'Independent Distributor',
  'Business Leader',
  'Team Leader',
  'Silver Leader',
  'Gold Leader',
  'Platinum Leader',
  'Diamond Leader',
  'Direct Seller / Associate',
  'Other',
];

const MOBILE_EXPERIENCES = [
  'Beginner (< 1 Year)',
  '1 - 2 Years',
  '3 - 5 Years',
  '5 - 10 Years',
  '10+ Years (Veteran)',
];

const MOBILE_SKILL_OPTIONS = [
  'Leadership',
  'Marketing',
  'Sales',
  'Team Building',
  'Mentorship',
  'Digital Growth',
  'Consulting',
  'Wellness',
];

function cleanReferralInput(val) {
  return String(val || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^(NS|FT-)/i, '')
    .toUpperCase();
}

export default function SignUpScreen({
  onNavigateToLogin,
  onRegisterSuccess,
  initialReferralCode = '',
}) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [accountTypes, setAccountTypes] = useState([]);
  const [loadingTypes, setLoadingTypes] = useState(true);

  // Form State
  const [selectedAccountType, setSelectedAccountType] = useState('Individual / Professional');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [gender, setGender] = useState('Male');
  const [companyBrand, setCompanyBrand] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Health & Wellness');
  const [designation, setDesignation] = useState('Independent Distributor');
  const [customDesignation, setCustomDesignation] = useState('');
  const [experience, setExperience] = useState('1 - 2 Years');
  const [location, setLocation] = useState('');
  const [skills, setSkills] = useState('');
  const [bio, setBio] = useState('');
  const [referralId, setReferralId] = useState(() => cleanReferralInput(initialReferralCode));
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [legalModalVisible, setLegalModalVisible] = useState(false);
  const [legalDocKey, setLegalDocKey] = useState('terms');

  // Email OTP Verification State
  const [emailVerified, setEmailVerified] = useState(false);
  const [showEmailOtpInput, setShowEmailOtpInput] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const [otpStatusMessage, setOtpStatusMessage] = useState('');

  // Keep referralId synced when screen opens via invite link (?ref=...)
  useEffect(() => {
    const cleaned = cleanReferralInput(initialReferralCode);
    if (cleaned) {
      setReferralId((prev) => prev || cleaned);
    }
  }, [initialReferralCode]);

  // Resend Countdown Timer for Email OTP
  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  // Fetch dynamic account types from backend
  useEffect(() => {
    let isMounted = true;
    getAccountTypes().then((types) => {
      if (isMounted && types && types.length > 0) {
        setAccountTypes(types);
        setSelectedAccountType(types[0].title);
      } else if (isMounted) {
        // Fallback default types matching Figma
        const fallbackTypes = [
          {
            id: '1',
            title: 'Individual / Professional',
            description: 'Doctors, Engineers, Advocates, Artists, Consultants, Freelancers',
            icon: 'user',
          },
          {
            id: '2',
            title: 'Proprietorship / MSME',
            description: 'Single-owner businesses, traders, manufacturers, small enterprises',
            icon: 'briefcase',
          },
          {
            id: '3',
            title: 'Partnership / LLP',
            description: 'Firms with two or more partners, registered partnerships, LLPs',
            icon: 'users',
          },
          {
            id: '4',
            title: 'Private Limited / Public Ltd',
            description: 'Registered corporations, large manufacturers, tech startups',
            icon: 'building',
          },
        ];
        setAccountTypes(fallbackTypes);
        setSelectedAccountType(fallbackTypes[0].title);
      }
      setLoadingTypes(false);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const getIconName = (key) => {
    switch ((key || '').toLowerCase()) {
      case 'building':
      case 'company':
      case 'business':
        return 'briefcase';
      case 'briefcase':
      case 'distributor':
      case 'partner':
        return 'award';
      case 'users':
      case 'team':
      case 'leader':
        return 'users';
      case 'star':
        return 'star';
      case 'growth':
      case 'trending':
        return 'trending-up';
      default:
        return 'user';
    }
  };

  const handleNextStep = () => {
    if (!selectedAccountType) {
      Alert.alert('Required', 'Please select an account type to proceed.');
      return;
    }
    setStep(2);
  };

  const handleSendEmailOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address first to receive a verification code.');
      return;
    }

    setSendingEmailOtp(true);
    setErrorMessage('');
    setOtpStatusMessage('');

    try {
      const data = await sendEmailOtpApi(cleanEmail);
      setShowEmailOtpInput(true);
      setResendTimer(30);
      setOtpStatusMessage(
        data?.simulated
          ? 'Verification code ready (check backend logs if email is simulated).'
          : `6-digit verification code sent to ${cleanEmail}.`
      );
    } catch (err) {
      setErrorMessage(err.message || 'Could not send email verification code.');
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = emailOtp.replace(/\D/g, '').trim();

    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (cleanOtp.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setVerifyingEmailOtp(true);
    setErrorMessage('');

    try {
      await verifyEmailOtpApi(cleanEmail, cleanOtp);
      setEmailVerified(true);
      setShowEmailOtpInput(false);
      setEmailOtp('');
      setResendTimer(0);
      setOtpStatusMessage('Your email address is verified ✓');
    } catch (err) {
      setErrorMessage(err.message || 'Invalid or expired verification code.');
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const toggleMobileSkill = (skill) => {
    const current = String(skills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = current.some((s) => s.toLowerCase() === skill.toLowerCase());
    if (exists) {
      setSkills(current.filter((s) => s.toLowerCase() !== skill.toLowerCase()).join(', '));
    } else if (current.length < 5) {
      setSkills([...current, skill].join(', '));
    } else {
      setErrorMessage('You can select up to 5 key skills.');
    }
  };

  const handleRegister = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobileNumber.replace(/[\s\-+()]/g, '').replace(/^91(?=\d{10})/, '').trim();
    const cleanWhatsApp = whatsappNumber.replace(/[\s\-+()]/g, '').replace(/^91(?=\d{10})/, '').trim();
    const cleanCompany = companyBrand.trim();
    const resolvedDesignation = designation === 'Other' ? customDesignation.trim() : designation.trim();
    const cleanLocation = location.trim();
    const cleanSkills = skills.trim();
    const cleanBio = bio.trim();

    if (!cleanName || !NAME_REGEX.test(cleanName)) {
      setErrorMessage('Full name must contain only letters/spaces and be at least 3 characters.');
      return;
    }
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!emailVerified) {
      setErrorMessage('Please verify your email address with the 6-digit OTP code before creating your account.');
      return;
    }
    if (!cleanMobile || !INDIAN_PHONE_REGEX.test(cleanMobile)) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number (starting with 6-9).');
      return;
    }
    if (cleanWhatsApp && !INDIAN_PHONE_REGEX.test(cleanWhatsApp)) {
      setErrorMessage('WhatsApp number must be a valid 10-digit Indian mobile number (starting with 6-9).');
      return;
    }
    if (!cleanCompany) {
      setErrorMessage('Please enter your Company / Brand name.');
      return;
    }
    if (!resolvedDesignation) {
      setErrorMessage('Please select or enter your Designation.');
      return;
    }
    if (!cleanLocation) {
      setErrorMessage('Please enter your City / Location.');
      return;
    }
    if (!cleanSkills) {
      setErrorMessage('Please select or enter at least 1 skill.');
      return;
    }
    if (!cleanBio || cleanBio.length < 10) {
      setErrorMessage('Please enter a short Bio / Headline (at least 10 characters).');
      return;
    }
    if (!PASSWORD_REGEX.test(password)) {
      setErrorMessage(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    if (!agreeTerms) {
      setErrorMessage('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const payload = {
      accountType: selectedAccountType,
      name: cleanName,
      email: cleanEmail,
      mobileNumber: cleanMobile,
      whatsappNumber: cleanWhatsApp || cleanMobile,
      password,
      gender,
      companyBrand: cleanCompany,
      businessName: cleanCompany,
      businessCategory,
      designation: resolvedDesignation,
      experience,
      location: cleanLocation,
      skills: cleanSkills,
      bio: cleanBio,
      referralId: cleanReferralInput(referralId),
      emailVerified: true,
      agreeTerms,
    };

    try {
      const data = await registerApi(payload);
      Alert.alert('Success 🎉', 'Account created successfully! You are now logged in.');
      if (onRegisterSuccess) {
        onRegisterSuccess(data);
      } else {
        onNavigateToLogin();
      }
    } catch (err) {
      setErrorMessage(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      <LinearGradient
        colors={['#FFFFFF', '#FAF7FF', '#F3ECFE']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      {/* Decorative Brand Ambient Glows */}
      <View style={styles.ambientGlowTop} />
      <View style={styles.ambientGlowBottom} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: getSafeTopPadding(insets, 8),
            paddingBottom: getSafeBottomPadding(insets, 20),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header / Brand Logo (Exact Figma Style) */}
        <View style={styles.topHeader}>
          {/* Back button if Step 2, or back to login */}
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => (step === 2 ? setStep(1) : onNavigateToLogin())}
            activeOpacity={0.7}
          >
            <Feather name="arrow-left" size={20} color="#232356" />
          </TouchableOpacity>

          <View style={styles.brandLogoRow}>
            <Image
              source={require('../../assets/figma/logo_icon_img.png')}
              style={styles.logoIcon}
              resizeMode="contain"
            />
            <View style={styles.logoTextWrap}>
              <Image
                source={require('../../assets/figma/logo_text_img.png')}
                style={styles.logoWord}
                resizeMode="contain"
              />
              <Text style={styles.logoTagline}>Discover, easy and Grow</Text>
            </View>
          </View>

          {/* Language Selector Pill */}
          <View style={styles.langPill}>
            <Text style={styles.langPillText}>EN</Text>
            <Feather name="chevron-down" size={12} color="#232356" />
          </View>
        </View>

        {/* Stepper Card (Figma: width 392px, height 69px, background #FFFFFF, radius 10px) */}
        <View style={styles.stepperCard}>
          <TouchableOpacity
            style={styles.stepperNode}
            onPress={() => setStep(1)}
            activeOpacity={0.7}
          >
            <View style={[styles.stepperNumBox, step === 1 && styles.stepperNumBoxActive]}>
              <Text style={[styles.stepperNumText, step === 1 && styles.stepperNumTextActive]}>1</Text>
            </View>
            <Text style={[styles.stepperLabel, step === 1 && styles.stepperLabelActive]}>
              Account Type
            </Text>
          </TouchableOpacity>

          <View style={styles.stepperLine} />

          <View style={styles.stepperNode}>
            <View style={[styles.stepperNumBox, step === 2 && styles.stepperNumBoxActive]}>
              <Text style={[styles.stepperNumText, step === 2 && styles.stepperNumTextActive]}>2</Text>
            </View>
            <Text style={[styles.stepperLabel, step === 2 && styles.stepperLabelActive]}>
              Personal Details
            </Text>
          </View>

          <View style={styles.stepperLine} />

          <View style={styles.stepperNode}>
            <View style={styles.stepperNumBox}>
              <Text style={styles.stepperNumText}>3</Text>
            </View>
            <Text style={styles.stepperLabel}>Business</Text>
          </View>

          <View style={styles.stepperLine} />

          <View style={styles.stepperNode}>
            <View style={styles.stepperNumBox}>
              <Text style={styles.stepperNumText}>4</Text>
            </View>
            <Text style={styles.stepperLabel}>Verify</Text>
          </View>
        </View>

        {Boolean(cleanReferralInput(initialReferralCode)) && (
          <View style={styles.referralInviteBanner}>
            <Feather name="gift" size={16} color="#065F46" />
            <Text style={styles.referralInviteBannerText}>
              Invited via Referral Link · Sponsor Code:{' '}
              <Text style={styles.referralInviteBannerCode}>
                {cleanReferralInput(referralId || initialReferralCode)}
              </Text>
            </Text>
          </View>
        )}

        {/* STEP 1: ACCOUNT TYPE SELECTION */}
        {step === 1 && (
          <View style={styles.stepContent}>
            {/* Title & Subtitle */}
            <View style={styles.titleSection}>
              <Text style={styles.stepTitle}>Create your Account</Text>
              <Text style={styles.stepSubtitle}>
                Choose your account type to get started with FORTAA.
              </Text>
            </View>

            {loadingTypes ? (
              <ActivityIndicator size="large" color="#6226EA" style={{ marginVertical: 40 }} />
            ) : (
              /* 2x2 Grid of Account Types */
              <View style={styles.gridContainer}>
                {accountTypes.map((item) => {
                  const isSelected = selectedAccountType === item.title;

                  if (isSelected) {
                    return (
                      <TouchableOpacity
                        key={item.id || item.title}
                        style={styles.cardWrapper}
                        onPress={() => setSelectedAccountType(item.title)}
                        activeOpacity={0.9}
                      >
                        <LinearGradient
                          colors={['#CF62F5', '#6226EA']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 0, y: 1 }}
                          style={styles.cardGradient}
                        >
                          {/* Card Top Row */}
                          <View style={styles.cardTopRow}>
                            <LinearGradient
                              colors={['#BE84FC', '#6420D6']}
                              start={{ x: 1, y: 0 }}
                              end={{ x: 0, y: 0 }}
                              style={styles.cardIconBox}
                            >
                              <Feather name={getIconName(item.icon)} size={22} color="#FFFFFF" />
                            </LinearGradient>

                            <View style={styles.cardTopArrowBtn}>
                              <Feather name="arrow-right" size={18} color="#6226EA" />
                            </View>
                          </View>

                          {/* Card Content */}
                          <Text style={styles.cardTitleSelected}>{item.title}</Text>
                          <Text style={styles.cardDescSelected} numberOfLines={4}>
                            {item.description || item.desc}
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    );
                  }

                  return (
                    <TouchableOpacity
                      key={item.id || item.title}
                      style={[styles.cardWrapper, styles.cardUnselected]}
                      onPress={() => setSelectedAccountType(item.title)}
                      activeOpacity={0.8}
                    >
                      {/* Card Top Row */}
                      <View style={styles.cardTopRow}>
                        <LinearGradient
                          colors={['#BE84FC', '#6420D6']}
                          start={{ x: 1, y: 0 }}
                          end={{ x: 0, y: 0 }}
                          style={styles.cardIconBox}
                        >
                          <Feather name={getIconName(item.icon)} size={22} color="#FFFFFF" />
                        </LinearGradient>

                        <View style={styles.cardTopArrowBtn}>
                          <Feather name="arrow-right" size={18} color="#232356" />
                        </View>
                      </View>

                      {/* Card Content */}
                      <Text style={styles.cardTitleUnselected}>{item.title}</Text>
                      <Text style={styles.cardDescUnselected} numberOfLines={4}>
                        {item.description || item.desc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Mobile Action Stack */}
            <View style={styles.actionStack}>
              <TouchableOpacity
                style={styles.nextBtnTouchable}
                onPress={handleNextStep}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={['#DC3AEE', '#5321E8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextBtnGrad}
                >
                  <Text style={styles.nextBtnText}>Next</Text>
                  <Feather name="arrow-right" size={22} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.footerPrompt}>
                <Text style={styles.footerPromptText}>Always have an account? </Text>
                <TouchableOpacity onPress={onNavigateToLogin} activeOpacity={0.7}>
                  <Text style={styles.footerLoginLink}>Log In</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* STEP 2: PERSONAL DETAILS */}
        {step === 2 && (
          <View style={styles.stepContent}>
            {/* Title & Subtitle */}
            <View style={styles.titleSection}>
              <Text style={styles.stepTitle}>Personal Details</Text>
              <Text style={styles.stepSubtitle}>
                Please provide your personal information to continue:
              </Text>
            </View>

            {/* Error Banner */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={16} color="#F04438" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Form Fields */}
            <View style={styles.formContainer}>
              {/* Full Name */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Full Name <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Feather name="user" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="Enter your full name"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={name}
                    onChangeText={(text) => {
                      setName(text);
                      setErrorMessage('');
                    }}
                  />
                </View>
              </View>

              {/* Email Address + Email OTP Verification */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Email Address <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    emailVerified && styles.inputWrapperVerified,
                  ]}
                >
                  <Feather name="mail" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="Enter your email address"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={email}
                    onChangeText={(text) => {
                      if (text !== email) {
                        setEmailVerified(false);
                        setShowEmailOtpInput(false);
                        setEmailOtp('');
                        setOtpStatusMessage('');
                        setResendTimer(0);
                      }
                      setEmail(text);
                      setErrorMessage('');
                    }}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    editable={!verifyingEmailOtp}
                  />
                  {emailVerified ? (
                    <View style={styles.emailVerifiedPill}>
                      <Feather name="check-circle" size={13} color="#065F46" />
                      <Text style={styles.emailVerifiedPillText}>Verified</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.emailVerifyBtn,
                        sendingEmailOtp && styles.otpBtnDisabled,
                      ]}
                      onPress={handleSendEmailOtp}
                      disabled={sendingEmailOtp}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.emailVerifyBtnText}>
                        {sendingEmailOtp ? 'Sending...' : showEmailOtpInput ? 'Resend' : 'Verify'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {otpStatusMessage ? (
                  <View style={emailVerified ? styles.otpSuccessHint : styles.otpInfoHint}>
                    <Feather
                      name={emailVerified ? 'check-circle' : 'mail'}
                      size={13}
                      color={emailVerified ? '#065F46' : '#5321E8'}
                    />
                    <Text
                      style={
                        emailVerified ? styles.otpSuccessHintText : styles.otpInfoHintText
                      }
                    >
                      {otpStatusMessage}
                    </Text>
                  </View>
                ) : null}

                {showEmailOtpInput && !emailVerified && (
                  <View style={styles.otpDrawerCard}>
                    <Text style={styles.otpDrawerTitle}>
                      Enter 6-digit code sent to{' '}
                      <Text style={{ fontWeight: '700', color: '#5321E8' }}>
                        {email.trim().toLowerCase()}
                      </Text>
                    </Text>

                    <View style={styles.otpInputRow}>
                      <TextInput
                        style={styles.otpInputBox}
                        placeholder="6-digit OTP"
                        placeholderTextColor="rgba(35, 35, 86, 0.5)"
                        value={emailOtp}
                        onChangeText={(text) => {
                          setEmailOtp(text.replace(/\D/g, '').slice(0, 6));
                          setErrorMessage('');
                        }}
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                      <TouchableOpacity
                        style={[
                          styles.otpSubmitBtn,
                          (verifyingEmailOtp || emailOtp.length !== 6) &&
                            styles.otpBtnDisabled,
                        ]}
                        onPress={handleVerifyEmailOtp}
                        disabled={verifyingEmailOtp || emailOtp.length !== 6}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.otpSubmitBtnText}>
                          {verifyingEmailOtp ? 'Verifying...' : 'Verify Code'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.otpSecondaryRow}>
                      <TouchableOpacity
                        onPress={handleSendEmailOtp}
                        disabled={resendTimer > 0 || sendingEmailOtp}
                        style={styles.otpTextActionBtn}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.otpResendText,
                            (resendTimer > 0 || sendingEmailOtp) && { color: '#94A3B8' },
                          ]}
                        >
                          {sendingEmailOtp
                            ? 'Sending...'
                            : resendTimer > 0
                              ? `Resend in ${resendTimer}s`
                              : 'Resend Code'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setShowEmailOtpInput(false);
                          setEmailOtp('');
                        }}
                        style={styles.otpTextActionBtn}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.otpCancelText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>

              {/* Mobile Number with Country Code */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Mobile Number <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.phoneGroupRow}>
                  <View style={styles.countryCodePill}>
                    <Text style={styles.countryCodeText}>+91</Text>
                    <Feather name="chevron-down" size={12} color="#232356" />
                  </View>
                  <View style={[styles.inputWrapper, { flex: 1 }]}>
                    <Feather name="phone" size={16} color="#232356" style={styles.inputIconLeft} />
                    <TextInput
                      style={styles.formInput}
                      placeholder="10-digit number"
                      placeholderTextColor="rgba(35, 35, 86, 0.65)"
                      value={mobileNumber}
                      onChangeText={(text) => {
                        setMobileNumber(text);
                        setErrorMessage('');
                      }}
                      keyboardType="phone-pad"
                      maxLength={10}
                    />
                  </View>
                </View>
              </View>

              {/* WhatsApp Number (Optional) */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>WhatsApp Number</Text>
                <View style={styles.phoneGroupRow}>
                  <View style={styles.countryCodePill}>
                    <Text style={styles.countryCodeText}>+91</Text>
                    <Feather name="chevron-down" size={12} color="#232356" />
                  </View>
                  <View style={[styles.inputWrapper, { flex: 1 }]}>
                    <Feather name="message-circle" size={16} color="#232356" style={styles.inputIconLeft} />
                    <TextInput
                      style={styles.formInput}
                      placeholder="WhatsApp number"
                      placeholderTextColor="rgba(35, 35, 86, 0.65)"
                      value={whatsappNumber}
                      onChangeText={(text) => {
                        setWhatsappNumber(text);
                      }}
                      keyboardType="phone-pad"
                      maxLength={10}
                    />
                  </View>
                </View>
              </View>

              {/* Gender Selection */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Gender <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.genderRow}>
                  {['Male', 'Female', 'Other'].map((g) => {
                    const isActive = gender === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[styles.genderPill, isActive && styles.genderPillActive]}
                        onPress={() => setGender(g)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.genderPillText, isActive && styles.genderPillTextActive]}>
                          {g}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Company / Brand */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Company / Brand <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Feather name="briefcase" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. Forever Living, Amway, Herbalife"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={companyBrand}
                    onChangeText={(text) => {
                      setCompanyBrand(text);
                      setErrorMessage('');
                    }}
                  />
                </View>
              </View>

              {/* Business Category */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Business Category <Text style={styles.requiredStar}>*</Text>
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScrollRow}>
                  {MOBILE_CATEGORIES.map((cat) => {
                    const isActive = businessCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[styles.optionChip, isActive && styles.optionChipActive]}
                        onPress={() => setBusinessCategory(cat)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.optionChipText, isActive && styles.optionChipTextActive]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Designation */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Designation <Text style={styles.requiredStar}>*</Text>
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScrollRow}>
                  {MOBILE_DESIGNATIONS.map((des) => {
                    const isActive = designation === des;
                    return (
                      <TouchableOpacity
                        key={des}
                        style={[styles.optionChip, isActive && styles.optionChipActive]}
                        onPress={() => setDesignation(des)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.optionChipText, isActive && styles.optionChipTextActive]}>
                          {des}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                {designation === 'Other' && (
                  <View style={[styles.inputWrapper, { marginTop: 8 }]}>
                    <Feather name="award" size={18} color="#232356" style={styles.inputIconLeft} />
                    <TextInput
                      style={styles.formInput}
                      placeholder="Enter your custom designation"
                      placeholderTextColor="rgba(35, 35, 86, 0.65)"
                      value={customDesignation}
                      onChangeText={(text) => {
                        setCustomDesignation(text);
                        setErrorMessage('');
                      }}
                    />
                  </View>
                )}
              </View>

              {/* Experience */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Experience <Text style={styles.requiredStar}>*</Text>
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScrollRow}>
                  {MOBILE_EXPERIENCES.map((exp) => {
                    const isActive = experience === exp;
                    return (
                      <TouchableOpacity
                        key={exp}
                        style={[styles.optionChip, isActive && styles.optionChipActive]}
                        onPress={() => setExperience(exp)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.optionChipText, isActive && styles.optionChipTextActive]}>
                          {exp}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* City / Location */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  City / Location <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Feather name="map-pin" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. Indore, MP"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={location}
                    onChangeText={(text) => {
                      setLocation(text);
                      setErrorMessage('');
                    }}
                  />
                </View>
              </View>

              {/* Key Skills */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Key Skills (Pick 1–3) <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.chipWrapRow}>
                  {MOBILE_SKILL_OPTIONS.map((skill) => {
                    const isActive = String(skills || '')
                      .split(',')
                      .map((s) => s.trim().toLowerCase())
                      .includes(skill.toLowerCase());
                    return (
                      <TouchableOpacity
                        key={skill}
                        style={[styles.optionChip, isActive && styles.optionChipActive]}
                        onPress={() => toggleMobileSkill(skill)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.optionChipText, isActive && styles.optionChipTextActive]}>
                          {isActive ? '✓ ' : '+ '}
                          {skill}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={[styles.inputWrapper, { marginTop: 6 }]}>
                  <Feather name="tag" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. Leadership, Marketing, Sales"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={skills}
                    onChangeText={(text) => {
                      setSkills(text);
                      setErrorMessage('');
                    }}
                  />
                </View>
              </View>

              {/* Short Bio / Headline */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Short Bio / Headline <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={[styles.inputWrapper, styles.bioInputWrapper]}>
                  <TextInput
                    style={[styles.formInput, styles.bioTextArea]}
                    placeholder="e.g. Helping people build leadership & income streams."
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    multiline
                    numberOfLines={3}
                    maxLength={180}
                    value={bio}
                    onChangeText={(text) => {
                      setBio(text);
                      setErrorMessage('');
                    }}
                    textAlignVertical="top"
                  />
                </View>
              </View>

              {/* Password */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Password <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Feather name="lock" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="Min 8 chars (A-Z, a-z, 0-9, !@#)"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      setErrorMessage('');
                    }}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.eyeBtn}
                    activeOpacity={0.7}
                  >
                    <Feather
                      name={showPassword ? 'eye' : 'eye-off'}
                      size={18}
                      color="#BC45F8"
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Confirm Password */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>
                  Confirm Password <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.inputWrapper}>
                  <Feather name="lock" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="Re-enter password"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={(text) => {
                      setConfirmPassword(text);
                      setErrorMessage('');
                    }}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={styles.eyeBtn}
                    activeOpacity={0.7}
                  >
                    <Feather
                      name={showConfirmPassword ? 'eye' : 'eye-off'}
                      size={18}
                      color="#BC45F8"
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Referral / Sponsor Code (Optional) */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>Referral / Sponsor Code (Optional)</Text>
                <View style={styles.inputWrapper}>
                  <Feather name="gift" size={18} color="#232356" style={styles.inputIconLeft} />
                  <TextInput
                    style={styles.formInput}
                    placeholder="Enter numeric inviter code (e.g. 725954)"
                    placeholderTextColor="rgba(35, 35, 86, 0.65)"
                    value={referralId}
                    onChangeText={(text) =>
                      setReferralId(
                        text
                          .trim()
                          .replace(/\s+/g, '')
                          .replace(/^(NS|FT-)(?=\d+)/i, '')
                          .toUpperCase()
                      )
                    }
                    autoCapitalize="characters"
                  />
                </View>
              </View>

              {/* Terms & Privacy Policy Agreement */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 4, marginBottom: 4 }}>
                <TouchableOpacity
                  onPress={() => {
                    setAgreeTerms((prev) => !prev);
                    setErrorMessage('');
                  }}
                  activeOpacity={0.8}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 5,
                    borderWidth: 1.5,
                    borderColor: agreeTerms ? '#5321E8' : '#94A3B8',
                    backgroundColor: agreeTerms ? '#5321E8' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 2,
                  }}
                >
                  {agreeTerms && <Feather name="check" size={13} color="#FFFFFF" />}
                </TouchableOpacity>
                <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 18, color: '#334155' }}>
                  I agree to Fortaa’s{' '}
                  <Text
                    style={{ color: '#5321E8', fontWeight: '700', textDecorationLine: 'underline' }}
                    onPress={() => {
                      setLegalDocKey('terms');
                      setLegalModalVisible(true);
                    }}
                  >
                    Terms &amp; Conditions
                  </Text>
                  ,{' '}
                  <Text
                    style={{ color: '#5321E8', fontWeight: '700', textDecorationLine: 'underline' }}
                    onPress={() => {
                      setLegalDocKey('privacy');
                      setLegalModalVisible(true);
                    }}
                  >
                    Privacy Policy
                  </Text>
                  {' '}and{' '}
                  <Text
                    style={{ color: '#5321E8', fontWeight: '700', textDecorationLine: 'underline' }}
                    onPress={() => {
                      setLegalDocKey('disclaimer');
                      setLegalModalVisible(true);
                    }}
                  >
                    Disclaimer
                  </Text>
                  .
                </Text>
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.nextBtnTouchable, { marginTop: 12 }]}
                onPress={handleRegister}
                disabled={loading}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={['#DC3AEE', '#5321E8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextBtnGrad}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Text style={styles.nextBtnText}>Create Account</Text>
                      <Feather name="arrow-right" size={22} color="#FFFFFF" />
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {/* Back to Step 1 */}
              <TouchableOpacity
                style={styles.btnBackOutline}
                onPress={() => setStep(1)}
                activeOpacity={0.7}
              >
                <Feather name="arrow-left" size={16} color="#53029E" />
                <Text style={styles.btnBackOutlineText}>Back to Account Types</Text>
              </TouchableOpacity>

              {/* Footer */}
              <View style={styles.footerPrompt}>
                <Text style={styles.footerPromptText}>Already have an account? </Text>
                <TouchableOpacity onPress={onNavigateToLogin} activeOpacity={0.7}>
                  <Text style={styles.footerLoginLink}>Log In</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <LegalDocumentModal
        visible={legalModalVisible}
        initialDocKey={legalDocKey}
        onClose={() => setLegalModalVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8FE',
    position: 'relative',
  },
  ambientGlowTop: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(207, 98, 245, 0.12)',
  },
  ambientGlowBottom: {
    position: 'absolute',
    bottom: -60,
    left: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(98, 38, 234, 0.09)',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 48 : (StatusBar.currentHeight ? StatusBar.currentHeight + 10 : 40),
    paddingBottom: 36,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginBottom: 10,
    position: 'relative',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoIcon: {
    width: 38,
    height: 38,
  },
  logoTextWrap: {
    justifyContent: 'center',
  },
  logoWord: {
    width: 90,
    height: 22,
  },
  logoTagline: {
    fontSize: 9.5,
    color: '#34285B',
    letterSpacing: 0.2,
    fontWeight: '500',
    marginTop: -2,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    gap: 4,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#232356',
  },

  /* Stepper Card */
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F1F1F6',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  stepperNode: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  stepperNumBox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D9D9D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperNumBoxActive: {
    backgroundColor: '#6114D6',
  },
  stepperNumText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3C1F7A',
  },
  stepperNumTextActive: {
    color: '#FFFFFF',
  },
  stepperLabel: {
    fontSize: 9.5,
    fontWeight: '500',
    color: '#34285B',
    textAlign: 'center',
  },
  stepperLabelActive: {
    fontWeight: '700',
    color: '#6114D6',
  },
  stepperLine: {
    width: 14,
    height: 1,
    backgroundColor: '#E2E8F0',
    marginBottom: 14,
  },

  /* Step Content */
  stepContent: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  titleSection: {
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#232356',
    letterSpacing: 0.2,
    marginBottom: 4,
  },
  stepSubtitle: {
    fontSize: 12.5,
    color: '#232356',
    lineHeight: 17,
  },

  /* Grid 2x2 */
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  cardWrapper: {
    width: '48.5%',
    minHeight: 205,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 4,
  },
  cardUnselected: {
    backgroundColor: '#D9D9D9',
    padding: 12,
    justifyContent: 'flex-start',
  },
  cardGradient: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    justifyContent: 'flex-start',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTopArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitleSelected: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
    lineHeight: 18,
  },
  cardTitleUnselected: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#232356',
    marginBottom: 6,
    lineHeight: 18,
  },
  cardDescSelected: {
    fontSize: 11.5,
    color: '#FFFFFF',
    lineHeight: 15,
  },
  cardDescUnselected: {
    fontSize: 11.5,
    color: '#34285B',
    lineHeight: 15,
  },

  /* Actions */
  actionStack: {
    width: '100%',
    alignItems: 'center',
    marginTop: 8,
  },
  nextBtnTouchable: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    shadowColor: '#DC3AEE',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  nextBtnGrad: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    gap: 8,
  },
  nextBtnText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  footerPrompt: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  footerPromptText: {
    fontSize: 14,
    color: 'rgba(83, 2, 158, 0.55)',
  },
  footerLoginLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#5321E8',
  },

  /* Form Container (Step 2) */
  formContainer: {
    width: '100%',
    gap: 12,
  },
  fieldBlock: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#232356',
    marginBottom: 6,
  },
  requiredStar: {
    color: '#EF4444',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#232356',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    height: 48,
    paddingHorizontal: 12,
  },
  inputIconLeft: {
    marginRight: 10,
  },
  formInput: {
    flex: 1,
    height: 46,
    fontSize: 14.5,
    color: '#232356',
    padding: 0,
  },
  eyeBtn: {
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  phoneGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countryCodePill: {
    height: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#232356',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  countryCodeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#232356',
  },
  genderRow: {
    flexDirection: 'row',
    gap: 10,
  },
  genderPill: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderPillActive: {
    borderColor: '#6114D6',
    backgroundColor: '#6114D6',
  },
  genderPillText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#34285B',
  },
  genderPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  btnBackOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#53029E',
    gap: 6,
    marginTop: 6,
  },
  btnBackOutlineText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#53029E',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3F2',
    borderWidth: 1,
    borderColor: '#FECDCA',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  errorText: {
    color: '#B42318',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  referralInviteBanner: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
    gap: 8,
  },
  referralInviteBannerText: {
    color: '#065F46',
    fontSize: 12.5,
    fontWeight: '500',
    flex: 1,
  },
  referralInviteBannerCode: {
    fontWeight: '800',
    color: '#047857',
  },
  inputWrapperVerified: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  emailVerifyBtn: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
    marginLeft: 8,
  },
  emailVerifyBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  emailVerifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    marginLeft: 8,
  },
  emailVerifiedPillText: {
    color: '#065F46',
    fontSize: 11.5,
    fontWeight: '700',
  },
  otpInfoHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 4,
  },
  otpInfoHintText: {
    color: '#5321E8',
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  otpSuccessHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 4,
  },
  otpSuccessHintText: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  otpDrawerCard: {
    marginTop: 8,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  otpDrawerTitle: {
    fontSize: 12.5,
    color: '#374151',
    lineHeight: 17,
  },
  otpInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  otpInputBox: {
    flex: 1,
    height: 44,
    borderWidth: 1.5,
    borderColor: '#8B5CF6',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 4,
    color: '#232356',
    textAlign: 'center',
  },
  otpSubmitBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpSubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  otpBtnDisabled: {
    opacity: 0.55,
  },
  otpSecondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  otpTextActionBtn: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  otpResendText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5321E8',
  },
  otpCancelText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  chipScrollRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  optionChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D8B4FE',
    backgroundColor: '#FAF5FF',
  },
  optionChipActive: {
    backgroundColor: '#5321E8',
    borderColor: '#5321E8',
  },
  optionChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5321E8',
  },
  optionChipTextActive: {
    color: '#FFFFFF',
  },
  bioInputWrapper: {
    height: 82,
    alignItems: 'flex-start',
    paddingVertical: 8,
  },
  bioTextArea: {
    height: '100%',
    paddingLeft: 4,
  },
});
