import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import FeedVideoPlayer from './FeedVideoPlayer';
import { createStoryApi, uploadMediaApi } from '../services/api';

const { width, height } = Dimensions.get('window');

const GRADIENT_PRESETS = [
  { id: 'purple', name: 'Purple Dream', colors: ['#6366F1', '#9333EA'], css: 'linear-gradient(135deg, #6366F1, #9333EA)' },
  { id: 'sunset', name: 'Sunset Glow', colors: ['#F59E0B', '#EC4899'], css: 'linear-gradient(135deg, #F59E0B, #EC4899)' },
  { id: 'midnight', name: 'Neon Night', colors: ['#1E1B4B', '#4C1D95'], css: 'linear-gradient(135deg, #1E1B4B, #4C1D95)' },
  { id: 'ocean', name: 'Ocean Blue', colors: ['#0EA5E9', '#2563EB'], css: 'linear-gradient(135deg, #0EA5E9, #2563EB)' },
  { id: 'emerald', name: 'Emerald', colors: ['#059669', '#10B981'], css: 'linear-gradient(135deg, #059669, #10B981)' },
  { id: 'velvet', name: 'Velvet Dark', colors: ['#18181B', '#27272A'], css: 'linear-gradient(135deg, #18181B, #27272A)' },
];

export default function CreateStoryModal({
  visible,
  onClose,
  user,
  onStoryCreated,
}) {
  const [activeTab, setActiveTab] = useState('photo'); // 'photo' | 'video' | 'text' | 'poll'

  // Media (Photo/Video)
  const [mediaUri, setMediaUri] = useState(null);
  const [mediaTypePicked, setMediaTypePicked] = useState('photo');
  const [mediaFileName, setMediaFileName] = useState('');
  const [mediaMeta, setMediaMeta] = useState(null);
  const [caption, setCaption] = useState('');

  // Text Story
  const [textContent, setTextContent] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(GRADIENT_PRESETS[0]);
  const [fontSize, setFontSize] = useState(20);

  // Poll Story
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOption1, setPollOption1] = useState('Yes 🔥');
  const [pollOption2, setPollOption2] = useState('No ❄️');

  const [isPublishing, setIsPublishing] = useState(false);

  // Reset form when modal closes or opens
  useEffect(() => {
    if (!visible) {
      setActiveTab('photo');
      setMediaUri(null);
      setMediaFileName('');
      setMediaMeta(null);
      setCaption('');
      setTextContent('');
      setPollQuestion('');
      setPollOption1('Yes 🔥');
      setPollOption2('No ❄️');
      setSelectedGradient(GRADIENT_PRESETS[0]);
      setIsPublishing(false);
    }
  }, [visible]);

  // Pick Media (Photo or Video)
  const handlePickMedia = async (targetType) => {
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Permission Denied', 'Please grant photo gallery permission to select media.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: targetType === 'video' ? ['videos'] : ['images'],
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (targetType === 'video' && asset.fileSize && asset.fileSize > 100 * 1024 * 1024) {
          Alert.alert('Video Too Large', 'Please choose a video smaller than 100MB.');
          return;
        }
        setMediaUri(asset.uri);
        setMediaTypePicked(targetType);
        const isOpaque = String(asset.uri || '').startsWith('data:') || String(asset.uri || '').startsWith('blob:');
        const fallbackName = targetType === 'video' ? 'video.mp4' : 'photo.jpg';
        const uriName = !isOpaque ? String(asset.uri || '').split('?')[0].split('/').pop() : '';
        const name = asset.fileName || (uriName && uriName.length <= 100 ? uriName : fallbackName);
        setMediaFileName(name);
        setMediaMeta({
          fileName: asset.fileName || name,
          mimeType: asset.mimeType || null,
          fileSize: asset.fileSize || null,
        });
      }
    } catch (err) {
      console.warn('Media pick error:', err);
    }
  };

  // Publish Story
  const handlePublish = async () => {
    const userId = Number(user?.id || user?._id || 0);
    if (!userId) {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
        window.alert('Please sign in to publish a story.');
      } else {
        Alert.alert('Error', 'Please sign in to publish a story.');
      }
      return;
    }

    // Validation
    if (activeTab === 'photo' || activeTab === 'video') {
      if (!mediaUri) {
        Alert.alert('Selection Required', `Please select a ${activeTab} to publish.`);
        return;
      }
    } else if (activeTab === 'text') {
      if (!textContent.trim()) {
        Alert.alert('Text Required', 'Please write something for your story.');
        return;
      }
    } else if (activeTab === 'poll') {
      if (!pollQuestion.trim()) {
        Alert.alert('Question Required', 'Please enter a question for your poll.');
        return;
      }
      if (!pollOption1.trim() || !pollOption2.trim()) {
        Alert.alert('Options Required', 'Please provide both poll options.');
        return;
      }
    }

    try {
      setIsPublishing(true);
      let uploadedUrl = null;

      if ((activeTab === 'photo' || activeTab === 'video') && mediaUri) {
        uploadedUrl = await uploadMediaApi(
          mediaUri,
          activeTab === 'video',
          'stories',
          mediaMeta,
          { throwOnError: true }
        );
        if (!uploadedUrl || !String(uploadedUrl).startsWith('http')) {
          throw new Error('Media upload failed. Please check your internet connection and try again.');
        }
      }

      let payload = {
        userId,
        mediaType: activeTab,
        backgroundStyle: selectedGradient.css,
      };

      if (activeTab === 'photo' || activeTab === 'video') {
        payload.mediaUrl = uploadedUrl;
        payload.textContent = caption.trim() || null;
        payload.backgroundStyle = 'linear-gradient(135deg, #0F172A, #1E1B4B)';
      } else if (activeTab === 'text') {
        payload.textContent = textContent.trim();
        payload.mediaUrl = null;
      } else if (activeTab === 'poll') {
        payload.textContent = pollQuestion.trim();
        payload.mediaUrl = null;
        payload.pollData = {
          question: pollQuestion.trim(),
          options: [
            { id: 1, text: pollOption1.trim() },
            { id: 2, text: pollOption2.trim() },
          ],
        };
      }

      await createStoryApi(payload);

      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.alert) {
          window.alert('Your story was published! ✨');
        }
      } else {
        Alert.alert('Story Published! ✨', 'Your story is live for 24 hours.');
      }

      if (onStoryCreated) {
        onStoryCreated();
      }
      onClose();
    } catch (err) {
      console.warn('Publish story error:', err);
      const errMsg = err?.message || 'Please try again.';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
        window.alert(`Failed to publish story: ${errMsg}`);
      } else {
        Alert.alert('Failed to publish story', errMsg);
      }
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          style={styles.modalWrap}
        >
          <View style={styles.card}>
            {/* 1. Header */}
            <View style={styles.header}>
              <View>
                <View style={styles.badgeWrap}>
                  <Text style={styles.badgeText}>✨ Create Story</Text>
                </View>
                <Text style={styles.headerTitle}>Add to Your Story</Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* 2. Mode Selector Tabs */}
            <View style={styles.tabsRow}>
              {[
                { id: 'photo', label: 'Photo', icon: 'camera' },
                { id: 'video', label: 'Video', icon: 'video' },
                { id: 'text', label: 'Text', icon: 'edit-3' },
                { id: 'poll', label: 'Poll', icon: 'bar-chart-2' },
              ].map((tab) => (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.tabBtn, activeTab === tab.id && styles.tabBtnActive]}
                  onPress={() => {
                    setActiveTab(tab.id);
                    setMediaUri(null);
                    setMediaFileName('');
                    setMediaMeta(null);
                  }}
                  activeOpacity={0.7}
                >
                  <Feather
                    name={tab.icon}
                    size={14}
                    color={activeTab === tab.id ? '#5321E8' : '#64748B'}
                  />
                  <Text
                    style={[
                      styles.tabBtnText,
                      activeTab === tab.id && styles.tabBtnTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* 3. Body: Scrollable Preview & Controls */}
            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={styles.bodyScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Canvas Preview Card */}
              <View style={styles.previewContainer}>
                <View style={styles.canvasCard}>
                  {activeTab === 'photo' || activeTab === 'video' ? (
                    mediaUri ? (
                      <View style={styles.mediaPreviewWrap}>
                        {activeTab === 'video' ? (
                          <FeedVideoPlayer
                            key={mediaUri}
                            videoUrl={mediaUri}
                            isActive={visible && !isPublishing}
                            allowLocalUri={true}
                            style={styles.canvasMedia}
                          />
                        ) : (
                          <Image
                            source={{ uri: mediaUri }}
                            style={styles.canvasMedia}
                            resizeMode="cover"
                          />
                        )}
                        {caption ? (
                          <View style={styles.canvasCaptionBox}>
                            <Text style={styles.canvasCaptionText} numberOfLines={2}>
                              {caption}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.canvasPlaceholder}
                        onPress={() => handlePickMedia(activeTab)}
                        activeOpacity={0.8}
                      >
                        <Feather
                          name={activeTab === 'photo' ? 'camera' : 'video'}
                          size={32}
                          color="rgba(255,255,255,0.7)"
                        />
                        <Text style={styles.canvasPlaceholderText}>
                          Tap to choose {activeTab === 'photo' ? 'a photo' : 'a video'}
                        </Text>
                      </TouchableOpacity>
                    )
                  ) : activeTab === 'text' ? (
                    <LinearGradient
                      colors={selectedGradient.colors}
                      style={styles.canvasGradient}
                    >
                      <Text
                        style={[styles.canvasMessageText, { fontSize }]}
                        numberOfLines={6}
                      >
                        {textContent.trim() || "Type your story message..."}
                      </Text>
                    </LinearGradient>
                  ) : (
                    /* Poll Mode */
                    <LinearGradient
                      colors={selectedGradient.colors}
                      style={styles.canvasGradient}
                    >
                      <View style={styles.canvasPollSticker}>
                        <Text style={styles.canvasPollQuestion}>
                          {pollQuestion.trim() || 'Ask a question...'}
                        </Text>
                        <View style={styles.canvasPollOptionPill}>
                          <Text style={styles.canvasPollOptionText}>
                            {pollOption1 || 'Yes 🔥'}
                          </Text>
                        </View>
                        <View style={styles.canvasPollOptionPill}>
                          <Text style={styles.canvasPollOptionText}>
                            {pollOption2 || 'No ❄️'}
                          </Text>
                        </View>
                      </View>
                    </LinearGradient>
                  )}

                  {/* 24h Story Badge */}
                  <View style={styles.canvas24hBadge}>
                    <Text style={styles.canvas24hText}>24h Story</Text>
                  </View>
                </View>
              </View>

              {/* Form Controls */}
              <View style={styles.controlsSection}>
                {/* Photo / Video Controls */}
                {(activeTab === 'photo' || activeTab === 'video') && (
                  <View style={styles.controlGroup}>
                    <TouchableOpacity
                      style={styles.chooseFileBtn}
                      onPress={() => handlePickMedia(activeTab)}
                      activeOpacity={0.8}
                    >
                      <Feather
                        name={mediaUri ? 'refresh-cw' : 'folder'}
                        size={15}
                        color="#5321E8"
                        style={{ marginRight: 8 }}
                      />
                      <Text style={styles.chooseFileBtnText}>
                        {mediaUri ? 'Change File' : `Choose ${activeTab === 'photo' ? 'Photo' : 'Video'}`}
                      </Text>
                    </TouchableOpacity>

                    {mediaFileName ? (
                      <Text style={styles.selectedFileName} numberOfLines={1}>
                        Selected: {mediaFileName}
                      </Text>
                    ) : null}

                    <Text style={styles.inputLabel}>Caption / Note (Optional)</Text>
                    <TextInput
                      style={styles.captionInput}
                      placeholder="Add a caption to your story..."
                      placeholderTextColor="#94A3B8"
                      value={caption}
                      onChangeText={setCaption}
                      maxLength={120}
                    />
                  </View>
                )}

                {/* Text Controls */}
                {activeTab === 'text' && (
                  <View style={styles.controlGroup}>
                    <Text style={styles.inputLabel}>Story Message</Text>
                    <TextInput
                      style={styles.textareaInput}
                      placeholder="Share what's happening or write an update..."
                      placeholderTextColor="#94A3B8"
                      value={textContent}
                      onChangeText={setTextContent}
                      multiline
                      numberOfLines={3}
                      maxLength={300}
                    />

                    {/* Font Size Pills */}
                    <Text style={styles.inputLabel}>Text Size</Text>
                    <View style={styles.fontSizeRow}>
                      {[
                        { label: 'Small', size: 16 },
                        { label: 'Medium', size: 20 },
                        { label: 'Large', size: 26 },
                      ].map((fs) => (
                        <TouchableOpacity
                          key={fs.size}
                          style={[
                            styles.fontSizeBtn,
                            fontSize === fs.size && styles.fontSizeBtnActive,
                          ]}
                          onPress={() => setFontSize(fs.size)}
                        >
                          <Text
                            style={[
                              styles.fontSizeBtnText,
                              fontSize === fs.size && styles.fontSizeBtnTextActive,
                            ]}
                          >
                            {fs.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {/* Background Gradients */}
                    <Text style={styles.inputLabel}>Background Style</Text>
                    <View style={styles.gradientRow}>
                      {GRADIENT_PRESETS.map((p) => (
                        <TouchableOpacity
                          key={p.id}
                          style={[
                            styles.gradientCircleWrap,
                            selectedGradient.id === p.id && styles.gradientCircleActive,
                          ]}
                          onPress={() => setSelectedGradient(p)}
                        >
                          <LinearGradient colors={p.colors} style={styles.gradientCircle} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* Poll Controls */}
                {activeTab === 'poll' && (
                  <View style={styles.controlGroup}>
                    <Text style={styles.inputLabel}>Poll Question</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. Which opportunity are you exploring?"
                      placeholderTextColor="#94A3B8"
                      value={pollQuestion}
                      onChangeText={setPollQuestion}
                      maxLength={120}
                    />

                    <Text style={styles.inputLabel}>Option 1</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option 1 (e.g. Crypto 🔥)"
                      placeholderTextColor="#94A3B8"
                      value={pollOption1}
                      onChangeText={setPollOption1}
                      maxLength={40}
                    />

                    <Text style={styles.inputLabel}>Option 2</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Option 2 (e.g. Forex 📈)"
                      placeholderTextColor="#94A3B8"
                      value={pollOption2}
                      onChangeText={setPollOption2}
                      maxLength={40}
                    />

                    {/* Background Gradients */}
                    <Text style={styles.inputLabel}>Background Style</Text>
                    <View style={styles.gradientRow}>
                      {GRADIENT_PRESETS.map((p) => (
                        <TouchableOpacity
                          key={p.id}
                          style={[
                            styles.gradientCircleWrap,
                            selectedGradient.id === p.id && styles.gradientCircleActive,
                          ]}
                          onPress={() => setSelectedGradient(p)}
                        >
                          <LinearGradient colors={p.colors} style={styles.gradientCircle} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>

            {/* 4. Footer Actions */}
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={isPublishing}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.publishBtn, isPublishing && { opacity: 0.7 }]}
                onPress={handlePublish}
                disabled={isPublishing}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={['#6366F1', '#9333EA']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.publishBtnGrad}
                >
                  {isPublishing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.publishBtnText}>Share to Story</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalWrap: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
    display: 'flex',
    flexDirection: 'column',
    maxHeight: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  badgeWrap: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3F0FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5321E8',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: {
    backgroundColor: '#F3F0FF',
    borderColor: '#5321E8',
  },
  tabBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#5321E8',
    fontWeight: '700',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyScrollContent: {
    padding: 16,
  },
  previewContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  canvasCard: {
    width: 170,
    height: 245,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1E1B4B',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  mediaPreviewWrap: {
    flex: 1,
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  canvasMedia: {
    width: '100%',
    height: '100%',
  },
  videoIndicatorOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasCaptionBox: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  canvasCaptionText: {
    color: '#FFFFFF',
    fontSize: 11,
    textAlign: 'center',
  },
  canvasPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  canvasPlaceholderText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: '600',
  },
  canvasGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  canvasMessageText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  canvasPollSticker: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 12,
    padding: 10,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 3,
  },
  canvasPollQuestion: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  canvasPollOptionPill: {
    width: '100%',
    backgroundColor: '#F1F5F9',
    borderRadius: 7,
    paddingVertical: 5,
    alignItems: 'center',
    marginBottom: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  canvasPollOptionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  canvas24hBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  canvas24hText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '600',
  },
  controlsSection: {
    gap: 12,
  },
  controlGroup: {
    gap: 10,
  },
  chooseFileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F0FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
  },
  chooseFileBtnText: {
    color: '#5321E8',
    fontWeight: '700',
    fontSize: 13,
  },
  selectedFileName: {
    fontSize: 11.5,
    color: '#10B981',
    fontWeight: '600',
    marginTop: -4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginTop: 2,
  },
  captionInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  textareaInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 70,
    textAlignVertical: 'top',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  fontSizeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fontSizeBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  fontSizeBtnActive: {
    backgroundColor: '#5321E8',
    borderColor: '#5321E8',
  },
  fontSizeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  fontSizeBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  gradientRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  gradientCircleWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  gradientCircleActive: {
    borderWidth: 2,
    borderColor: '#5321E8',
  },
  gradientCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  publishBtn: {
    flex: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  publishBtnGrad: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  publishBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
