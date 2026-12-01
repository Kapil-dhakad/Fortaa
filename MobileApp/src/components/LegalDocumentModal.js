import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COMPANY_INFO, LEGAL_DOCUMENTS, LEGAL_TABS } from '../data/legalPolicies';
import { getSafeBottomPadding } from '../utils/safeArea';

export default function LegalDocumentModal({
  visible,
  initialDocKey = 'privacy',
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const [activeKey, setActiveKey] = useState(initialDocKey || 'privacy');

  useEffect(() => {
    if (visible && initialDocKey) {
      setActiveKey(initialDocKey);
    }
  }, [visible, initialDocKey]);

  const doc = LEGAL_DOCUMENTS[activeKey] || LEGAL_DOCUMENTS.privacy;
  const topPad = Platform.OS === 'web' ? 14 : Math.max(insets.top, 12);
  const bottomPad = getSafeBottomPadding(insets, 20);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <LinearGradient
          colors={['#2B0F6B', '#5321E8', '#8637EF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.header, { paddingTop: topPad }]}
        >
          <View style={styles.headerTopRow}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.companyBadge}>{COMPANY_INFO.companyName}</Text>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {doc.title}
              </Text>
              <Text style={styles.headerUpdated}>Last Updated: {doc.lastUpdated}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Feather name="x" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsScrollContent}
          >
            {LEGAL_TABS.map((tab) => {
              const isActive = tab.key === activeKey;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setActiveKey(tab.key)}
                  style={[styles.tabPill, isActive && styles.tabPillActive]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabPillText, isActive && styles.tabPillTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </LinearGradient>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad }]}
          showsVerticalScrollIndicator={false}
        >
          {doc.intro && doc.intro.length > 0 && (
            <View style={styles.introBox}>
              {doc.intro.map((text, idx) => (
                <Text key={idx} style={styles.introText}>
                  {text}
                </Text>
              ))}
            </View>
          )}

          {doc.sections.map((section, sIdx) => (
            <View key={sIdx} style={styles.sectionCard}>
              <Text style={styles.sectionHeading}>{section.heading}</Text>

              {section.paragraphs?.map((p, pIdx) => (
                <Text key={pIdx} style={styles.paragraphText}>
                  {p}
                </Text>
              ))}

              {section.bullets?.map((b, bIdx) => (
                <View key={bIdx} style={styles.bulletRow}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.bulletText}>{b}</Text>
                </View>
              ))}

              {section.subSections?.map((sub, subIdx) => (
                <View key={subIdx} style={styles.subBlock}>
                  <Text style={styles.subTitle}>{sub.title}</Text>
                  {sub.paragraphs?.map((sp, spIdx) => (
                    <Text key={spIdx} style={styles.paragraphText}>
                      {sp}
                    </Text>
                  ))}
                  {sub.bullets?.map((sb, sbIdx) => (
                    <View key={sbIdx} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{sb}</Text>
                    </View>
                  ))}
                </View>
              ))}

              {section.footerParagraphs?.map((fp, fpIdx) => (
                <Text key={fpIdx} style={[styles.paragraphText, { marginTop: 6 }]}>
                  {fp}
                </Text>
              ))}
            </View>
          ))}

          {doc.closingNote && (
            <View style={styles.closingBox}>
              <Text style={styles.closingText}>{doc.closingNote}</Text>
            </View>
          )}

          <View style={styles.companyBox}>
            <Text style={styles.companyTitle}>{COMPANY_INFO.companyName}</Text>
            <Text style={styles.companyAddress}>{COMPANY_INFO.address}</Text>
            <View style={styles.companyLinksRow}>
              <TouchableOpacity
                onPress={() => Linking.openURL(`mailto:${COMPANY_INFO.email}`).catch(() => {})}
              >
                <Text style={styles.companyLink}>{COMPANY_INFO.email}</Text>
              </TouchableOpacity>
              <Text style={styles.companyDot}>•</Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(COMPANY_INFO.website).catch(() => {})}
              >
                <Text style={styles.companyLink}>{COMPANY_INFO.website}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F7FC',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  headerTextWrap: {
    flex: 1,
  },
  companyBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.82)',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerUpdated: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsScrollContent: {
    gap: 8,
    paddingRight: 8,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  tabPillActive: {
    backgroundColor: '#FFFFFF',
  },
  tabPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  tabPillTextActive: {
    color: '#4C1D95',
    fontWeight: '700',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  introBox: {
    backgroundColor: '#F3EEFD',
    borderLeftWidth: 4,
    borderLeftColor: '#5321E8',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  introText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#312A48',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EAE4F6',
    gap: 6,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E1B4B',
    marginBottom: 4,
  },
  paragraphText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#47405D',
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 4,
  },
  bulletDot: {
    fontSize: 14,
    lineHeight: 20,
    color: '#5321E8',
    fontWeight: '800',
  },
  bulletText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#3B3450',
  },
  subBlock: {
    marginTop: 8,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: '#DDD6FE',
    gap: 4,
  },
  subTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4C1D95',
    marginBottom: 2,
  },
  closingBox: {
    backgroundColor: '#EDE9FE',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  closingText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#4C1D95',
    textAlign: 'center',
  },
  companyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  companyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  companyAddress: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
  },
  companyLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  companyLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#5321E8',
  },
  companyDot: {
    color: '#94A3B8',
  },
});
