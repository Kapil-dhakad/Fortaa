import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import UserHeader from '../components/UserHeader';

const showFeedback = (title, message) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function PromotionsScreen({
  user,
  onNavigateToMessages,
  onNavigateToNotifications,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
  onBack,
}) {
  const [emailInput, setEmailInput] = useState(user?.email || '');
  const [notified, setNotified] = useState(false);

  const handleNotifyMe = () => {
    const clean = emailInput.trim();
    if (!clean || !clean.includes('@')) {
      showFeedback('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setNotified(true);
    showFeedback('Subscribed 🚀', 'Awesome! We will notify you the moment Promotions go live.');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      <UserHeader
        user={user}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.75}>
            <Feather name="arrow-left" size={18} color="#1E1B4B" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Promotions</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.pillBadge}>
            <View style={styles.pulseDot} />
            <Text style={styles.pillText}>COMING SOON</Text>
          </View>

          <View style={styles.imageWrap}>
            <Image
              source={require('../../assets/dashboard/sidebar_megaphone_3d.png')}
              style={styles.megaphoneImg}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.heading}>Fortaa Business Promotions</Text>
          <Text style={styles.description}>
            Promote your business plans, products, events, and leadership campaigns directly to targeted network marketing professionals across Fortaa.
          </Text>

          <View style={styles.featuresList}>
            {[
              'Boost posts & business opportunities across feeds',
              'Featured Spotlight placement on Leaders directory',
              'Track impressions, profile clicks & lead inquiries',
            ].map((item, idx) => (
              <View key={idx} style={styles.featureRow}>
                <Feather name="check-circle" size={15} color="#5321E8" />
                <Text style={styles.featureText}>{item}</Text>
              </View>
            ))}
          </View>

          {notified ? (
            <View style={styles.subscribedBox}>
              <Feather name="check-circle" size={18} color="#059669" />
              <Text style={styles.subscribedText}>
                You’re on the early-access list ({emailInput.trim()})!
              </Text>
            </View>
          ) : (
            <View style={styles.notifyBox}>
              <TextInput
                style={styles.emailInput}
                placeholder="Enter your email for early access"
                placeholderTextColor="#94A3B8"
                value={emailInput}
                onChangeText={setEmailInput}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={handleNotifyMe} activeOpacity={0.85}>
                <LinearGradient
                  colors={['#9F21FE', '#5321E8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.notifyBtn}
                >
                  <Text style={styles.notifyBtnText}>Notify Me</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F4FB',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 95,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E9E4F5',
    alignItems: 'center',
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EEFD',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 14,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#8637EF',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#5321E8',
    letterSpacing: 0.8,
  },
  imageWrap: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#FAF5FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  megaphoneImg: {
    width: 78,
    height: 78,
  },
  heading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1E1B4B',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 16,
  },
  featuresList: {
    width: '100%',
    backgroundColor: '#FAF8FE',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#EDE9FE',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  notifyBox: {
    width: '100%',
    gap: 10,
  },
  emailInput: {
    height: 44,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#1E1B4B',
    backgroundColor: '#FAF8FE',
  },
  notifyBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifyBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subscribedBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
  },
  subscribedText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
  },
});
