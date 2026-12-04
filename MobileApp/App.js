import React, { useState, useEffect, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  ActivityIndicator,
  Image,
  AppState,
  Linking,
} from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import LoginScreen from './src/screens/LoginScreen';
import SignUpScreen from './src/screens/SignUpScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import LeadersScreen from './src/screens/LeadersScreen';
import OpportunityScreen from './src/screens/OpportunityScreen';
import MessagesScreen from './src/screens/MessagesScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import GroupsScreen from './src/screens/GroupsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SupportScreen from './src/screens/SupportScreen';
import PromotionsScreen from './src/screens/PromotionsScreen';
import ReferAndEarnScreen from './src/screens/ReferAndEarnScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import UserMobileBottomNav from './src/components/UserMobileBottomNav';
import MenuBottomSheet from './src/components/MenuBottomSheet';
import CreatePostModal from './src/components/CreatePostModal';
import { BASE_URL } from './src/services/api';
import {
  subscribeUnreadCounts,
  startUnreadCountPolling,
  stopUnreadCountPolling,
} from './src/services/unreadCountService';
import {
  saveUserSession,
  getUserSession,
  clearUserSession,
  saveAuthToken,
  savePendingReferralCode,
  getPendingReferralCode,
  clearPendingReferralCode,
} from './src/services/authStorage';
import { initializeAdMobSdk } from './src/services/adMobBridge';

function normalizeRefCode(rawCode) {
  return String(rawCode || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^(NS|FT-)/i, '')
    .toUpperCase();
}

function extractReferralFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const match = url.match(/[?&#](?:ref|referral|referralId)=([^&#]+)/i);
  if (!match || !match[1]) return '';
  try {
    return normalizeRefCode(decodeURIComponent(match[1]));
  } catch {
    return normalizeRefCode(match[1]);
  }
}

function isSignupRouteUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /\/signup(?:[?#]|$)/i.test(url) || /:\/{2,}signup(?:[?#]|$)/i.test(url);
}

export default function App() {
  // Auth state: 'loading' | 'login' | 'signup' | 'main'
  const [currentScreen, setCurrentScreen] = useState('loading');
  const [user, setUser] = useState(null);
  const [pendingReferralCode, setPendingReferralCode] = useState('');

  // Restore persistent login session, capture ?ref=/signup URLs, and initialize AdMob safely
  useEffect(() => {
    initializeAdMobSdk();
    let isMounted = true;
    async function restoreSession() {
      let initialUrl = '';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.href) {
        initialUrl = window.location.href;
      } else {
        try {
          initialUrl =
            (await Promise.race([
              Linking.getInitialURL(),
              new Promise((resolve) => setTimeout(() => resolve(''), 1500)),
            ])) || '';
        } catch {
          initialUrl = '';
        }
      }

      const urlRef = extractReferralFromUrl(initialUrl);
      const wantsSignup = isSignupRouteUrl(initialUrl) || Boolean(urlRef);
      let resolvedRef = urlRef;

      if (urlRef) {
        await savePendingReferralCode(urlRef);
      } else {
        resolvedRef = await getPendingReferralCode();
      }

      if (isMounted && resolvedRef) {
        setPendingReferralCode(resolvedRef);
      }

      try {
        const savedUser = await getUserSession();
        if (isMounted) {
          if (savedUser && savedUser.id) {
            setUser(savedUser);
            setCurrentScreen('main');
          } else {
            setCurrentScreen(wantsSignup ? 'signup' : 'login');
          }
        }
      } catch (err) {
        if (isMounted) setCurrentScreen(wantsSignup ? 'signup' : 'login');
      }
    }
    restoreSession();

    const urlSub = Linking.addEventListener('url', async ({ url }) => {
      const nextRef = extractReferralFromUrl(url);
      if (nextRef) {
        await savePendingReferralCode(nextRef);
        if (isMounted) setPendingReferralCode(nextRef);
      }
      if (isSignupRouteUrl(url) || nextRef) {
        setCurrentScreen((prev) => (prev === 'main' ? prev : 'signup'));
      }
    });

    return () => {
      isMounted = false;
      urlSub?.remove?.();
    };
  }, []);

  // Tab State: 'home' | 'network' | 'opportunity' | 'messages' | 'profile' | 'notifications'
  const [activeTab, setActiveTab] = useState('home');
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [activeChatPartner, setActiveChatPartner] = useState(null);
  const [isInsideChat, setIsInsideChat] = useState(false);
  const [createPostModalOpen, setCreatePostModalOpen] = useState(false);
  const [feedRefreshKey, setFeedRefreshKey] = useState(0);
  const [unreadCounts, setUnreadCounts] = useState({ notificationCount: 0, messageCount: 0 });
  const [isOffline, setIsOffline] = useState(false);

  const checkConnectivity = useCallback(async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (navigator.onLine === false) {
        setIsOffline(true);
        return;
      }
      setIsOffline(false);
      return;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      await fetch(`${BASE_URL}/api/account-types`, {
        method: 'GET',
        signal: controller ? controller.signal : undefined,
      });
      setIsOffline(false);
    } catch {
      setIsOffline(true);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }, []);

  useEffect(() => {
    checkConnectivity();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onOnline = () => setIsOffline(false);
      const onOffline = () => setIsOffline(true);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkConnectivity();
    });
    const timer = setInterval(checkConnectivity, 30000);
    return () => {
      appSub.remove();
      clearInterval(timer);
    };
  }, [checkConnectivity]);

  useEffect(() => {
    if (user?.id) {
      startUnreadCountPolling(user.id);
    } else {
      stopUnreadCountPolling();
    }
    const unsub = subscribeUnreadCounts((counts) => setUnreadCounts(counts));
    return () => unsub();
  }, [user?.id]);

  const handleLoginSuccess = async (userData) => {
    const finalUser = userData?.user || userData;
    setUser(finalUser);
    await saveUserSession(finalUser);
    if (userData?.token) await saveAuthToken(userData.token);
    await clearPendingReferralCode();
    setPendingReferralCode('');
    setCurrentScreen('main');
    setActiveTab('home');
  };

  const handleRegisterSuccess = async (userData) => {
    const finalUser = userData?.user || userData;
    setUser(finalUser);
    await saveUserSession(finalUser);
    if (userData?.token) await saveAuthToken(userData.token);
    await clearPendingReferralCode();
    setPendingReferralCode('');
    setCurrentScreen('main');
    setActiveTab('home');
  };

  const handleLogout = async () => {
    stopUnreadCountPolling();
    await clearUserSession();
    setUser(null);
    setCurrentScreen('login');
    setActiveTab('home');
    setMenuSheetOpen(false);
    setActiveChatPartner(null);
    setIsInsideChat(false);
  };

  const handleSelectTab = (tab) => {
    if (tab === 'menu') {
      setMenuSheetOpen(true);
      return;
    }
    setActiveTab(tab);
    if (tab !== 'messages') {
      setActiveChatPartner(null);
    }
  };

  const handleSelectMenuItem = (key) => {
    setMenuSheetOpen(false);
    if (key === 'home') setActiveTab('home');
    else if (key === 'profile') setActiveTab('profile');
    else if (key === 'leaders') setActiveTab('network');
    else if (key === 'messages') setActiveTab('messages');
    else if (key === 'notifications') setActiveTab('notifications');
    else if (key === 'groups') setActiveTab('groups');
    else if (key === 'settings') setActiveTab('settings');
    else if (key === 'promotions') setActiveTab('promotions');
    else if (key === 'refer') setActiveTab('refer');
    else if (key === 'support') setActiveTab('support');
  };

  // Open direct chat with leader
  const handleOpenChatWithLeader = (leader) => {
    if (leader && (leader.id || leader.user_id)) {
      setActiveChatPartner({
        ...leader,
        id: leader.id || leader.user_id,
      });
    } else {
      setActiveChatPartner(null);
    }
    setActiveTab('messages');
  };

  if (currentScreen === 'loading') {
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <View style={[styles.container, styles.loadingSplash]}>
          <StatusBar style="light" />
          <Image
            source={require('./assets/icon.png')}
            style={styles.splashLogo}
            resizeMode="contain"
          />
          <ActivityIndicator size="large" color="#FFFFFF" style={{ marginTop: 24 }} />
        </View>
      </SafeAreaProvider>
    );
  }

  const useDarkStatusBar =
    currentScreen === 'login' ||
    currentScreen === 'signup' ||
    (currentScreen === 'main' && (activeTab === 'messages' || activeTab === 'support'));

  return (
    <ErrorBoundary onReset={() => setActiveTab('home')}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <View style={styles.container}>
          <StatusBar style={useDarkStatusBar ? 'dark' : 'light'} />

          {isOffline && (
            <TouchableOpacity
              style={styles.offlineBanner}
              onPress={checkConnectivity}
              activeOpacity={0.85}
            >
              <Text style={styles.offlineBannerText}>
                No internet connection · Tap to retry
              </Text>
            </TouchableOpacity>
          )}

      {/* 1. Auth Flow: Login Screen */}
      {currentScreen === 'login' && (
        <LoginScreen
          onNavigateToSignUp={() => setCurrentScreen('signup')}
          onLoginSuccess={handleLoginSuccess}
          initialReferralCode={pendingReferralCode}
        />
      )}

      {/* 2. Auth Flow: Sign Up Screen */}
      {currentScreen === 'signup' && (
        <SignUpScreen
          onNavigateToLogin={() => setCurrentScreen('login')}
          onRegisterSuccess={handleRegisterSuccess}
          initialReferralCode={pendingReferralCode}
        />
      )}

      {/* 3. Main Authenticated App Flow */}
      {currentScreen === 'main' && (
        <View style={styles.mainWrapper}>
          <View style={styles.tabContent}>
            {/* Screen 1: Home Feed */}
            {activeTab === 'home' && (
              <DashboardScreen
                user={user}
                feedRefreshKey={feedRefreshKey}
                onNavigateTab={(tab) => handleSelectTab(tab)}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToRefer={() => setActiveTab('refer')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 2: Network / Leaders */}
            {activeTab === 'network' && (
              <LeadersScreen
                currentUser={user}
                onOpenChat={handleOpenChatWithLeader}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToRefer={() => setActiveTab('refer')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 3: Opportunity */}
            {activeTab === 'opportunity' && (
              <OpportunityScreen
                user={user}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 4: Messages */}
            {activeTab === 'messages' && (
              <MessagesScreen
                currentUser={user}
                activeChatPartner={activeChatPartner}
                onBackToConversations={() => {
                  setActiveChatPartner(null);
                  setIsInsideChat(false);
                }}
                onChatPartnerOpen={(partner) => setIsInsideChat(!!partner)}
              />
            )}

            {/* Screen 5: Profile */}
            {activeTab === 'profile' && (
              <ProfileScreen
                user={user}
                onUpdateUser={async (updated) => {
                  setUser(updated);
                  await saveUserSession(updated);
                }}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToRefer={() => setActiveTab('refer')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 6: Notifications */}
            {activeTab === 'notifications' && (
              <NotificationsScreen
                user={user}
                onNavigateBack={() => setActiveTab('dashboard')}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 7: Groups */}
            {activeTab === 'groups' && (
              <GroupsScreen
                user={user}
                onOpenGroupChat={(groupContact) => {
                  setActiveChatPartner(groupContact);
                  setActiveTab('messages');
                }}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToRefer={() => setActiveTab('refer')}
                onLogout={handleLogout}
              />
            )}

            {/* Screen 8: Settings (Web Mobile Responsive Match) */}
            {activeTab === 'settings' && (
              <SettingsScreen
                user={user}
                onUpdateUser={async (updated) => {
                  setUser(updated);
                  await saveUserSession(updated);
                }}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToSupport={() => setActiveTab('support')}
                onLogout={handleLogout}
                onBack={() => setActiveTab('home')}
              />
            )}

            {/* Screen 9: Live Support Desk (Matching Web SupportChatPage) */}
            {activeTab === 'support' && (
              <SupportScreen
                user={user}
                onBack={() => setActiveTab('home')}
              />
            )}

            {/* Screen 10: Business Promotions */}
            {activeTab === 'promotions' && (
              <PromotionsScreen
                user={user}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToSupport={() => setActiveTab('support')}
                onLogout={handleLogout}
                onBack={() => setActiveTab('home')}
              />
            )}

            {/* Screen 11: 5-Level Refer & Earn Hub */}
            {activeTab === 'refer' && (
              <ReferAndEarnScreen
                user={user}
                onNavigateToMessages={(partner) => {
                  if (partner && (partner.id || partner.user_id)) {
                    setActiveChatPartner({
                      ...partner,
                      id: partner.id || partner.user_id,
                    });
                  } else {
                    setActiveChatPartner(null);
                  }
                  setActiveTab('messages');
                }}
                onNavigateToNotifications={() => setActiveTab('notifications')}
                onNavigateToProfile={() => setActiveTab('profile')}
                onNavigateToSettings={() => setActiveTab('settings')}
                onNavigateToSupport={() => setActiveTab('support')}
                onLogout={handleLogout}
                onBack={() => setActiveTab('home')}
              />
            )}
          </View>

          {/* Docked Mobile Bottom Navigation Bar with FAB (+) - hidden inside active chat or live support */}
          {!(activeTab === 'messages' && isInsideChat) && activeTab !== 'support' && (
            <UserMobileBottomNav
              activeTab={
                activeTab === 'notifications' ||
                activeTab === 'groups' ||
                activeTab === 'promotions' ||
                activeTab === 'refer'
                  ? 'menu'
                  : activeTab
              }
              onSelectTab={(tab) => {
                setIsInsideChat(false);
                handleSelectTab(tab);
              }}
              onPlusClick={() => setCreatePostModalOpen(true)}
              unreadTotalCount={unreadCounts.notificationCount + unreadCounts.messageCount}
            />
          )}

          {/* Slide-up Menu Drawer Sheet */}
          <MenuBottomSheet
            visible={menuSheetOpen}
            onClose={() => setMenuSheetOpen(false)}
            user={user}
            onSelectItem={handleSelectMenuItem}
            onLogout={handleLogout}
          />

          {/* Global Create Post Modal from FAB (+) */}
          <CreatePostModal
            visible={createPostModalOpen}
            onClose={() => setCreatePostModalOpen(false)}
            user={user}
            onPostCreated={(post) => {
              setFeedRefreshKey((k) => k + 1);
              setActiveTab('home');
              const msg = post?.content ? 'Your post is now live in the network feed!' : 'Post published!';
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.alert(`Post Published 🎉\n${msg}`);
              } else {
                Alert.alert('Post Published 🎉', msg);
              }
            }}
          />
        </View>
      )}
        </View>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  offlineBanner: {
    position: 'absolute',
    bottom: 92,
    left: 20,
    right: 20,
    backgroundColor: '#B91C1C',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
  },
  offlineBannerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  loadingSplash: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1E0B4B',
  },
  splashLogo: {
    width: 96,
    height: 96,
    borderRadius: 24,
  },
  mainWrapper: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  tabContent: {
    flex: 1,
  },
});
