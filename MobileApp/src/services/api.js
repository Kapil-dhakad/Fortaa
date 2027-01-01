import { NativeModules, Platform } from 'react-native';

function resolveBaseUrl() {
  const envUrl =
    typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL
      ? String(process.env.EXPO_PUBLIC_API_URL).trim().replace(/\/+$/, '')
      : '';
  if (envUrl) return envUrl;

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    try {
      const scriptUrl = NativeModules?.SourceCode?.scriptURL || '';
      const match = /^https?:\/\/([^/:]+)/i.exec(scriptUrl);
      if (match?.[1]) {
        return `http://${match[1]}:3000`;
      }
    } catch {
      // Ignore native bridge lookup issues
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:3000`;
    }
    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:3000';
    }
    return 'http://localhost:3000';
  }

  return 'https://fortaa.com';
}

export const BASE_URL = resolveBaseUrl();

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// 1. Fetch Dynamic Account Types (Step 1)
export async function getAccountTypes() {
  try {
    const res = await fetch(`${BASE_URL}/api/account-types`);
    const data = await res.json();
    if (data.success && Array.isArray(data.accountTypes)) {
      return data.accountTypes;
    }
    return [];
  } catch (err) {
    console.warn('API error getAccountTypes:', err);
    return [
      { id: 1, title: 'Individual / Professional', description: 'Doctors, Engineers, Advocates, Artists, Consultants, Freelancers', icon: 'user' },
      { id: 2, title: 'Proprietorship / MSME', description: 'Single-owner businesses, traders, manufacturers, small enterprises', icon: 'briefcase' },
      { id: 3, title: 'Partnership / LLP', description: 'Firms with two or more partners, registered partnerships, LLPs', icon: 'users' },
      { id: 4, title: 'Private Limited / Public Ltd', description: 'Registered corporations, large manufacturers, tech startups', icon: 'building' },
    ];
  }
}

// 2. User Login API
export async function loginApi({ identifier, password }) {
  const isEmail = identifier.includes('@');
  const payload = isEmail
    ? { email: identifier.trim().toLowerCase(), password }
    : { mobileNumber: identifier.trim(), password };

  const res = await fetch(`${BASE_URL}/api/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Login failed. Please check credentials.');
  }
  return data;
}

// 3. User Register API
export async function registerApi(formData) {
  const res = await fetch(`${BASE_URL}/api/users/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(formData),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Registration failed. Please check details.');
  }
  return data;
}

// 3b. Send Email Verification OTP (Signup or Service Provider)
export async function sendEmailOtpApi(email, options = {}) {
  const res = await fetch(`${BASE_URL}/api/users/send-email-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: (email || '').trim().toLowerCase(),
      ...(options.allowExisting ? { allowExisting: true, purpose: options.purpose || 'service_provider' } : {}),
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to send verification code.');
  }
  return data;
}

// 3c. Verify Email OTP
export async function verifyEmailOtpApi(email, otp) {
  const res = await fetch(`${BASE_URL}/api/users/verify-email-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: (email || '').trim().toLowerCase(),
      otp: (otp || '').trim(),
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Invalid verification code.');
  }
  return data;
}

// 3d. Send WhatsApp/Phone Verification OTP
export async function sendWhatsAppOtpApi(phone) {
  const res = await fetch(`${BASE_URL}/api/users/send-whatsapp-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: (phone || '').trim() }),
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to send phone OTP.');
  }
  return data;
}

// 3e. Verify WhatsApp/Phone OTP
export async function verifyWhatsAppOtpApi(phone, otp) {
  const res = await fetch(`${BASE_URL}/api/users/verify-whatsapp-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: (phone || '').trim(),
      otp: (otp || '').trim(),
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Invalid phone OTP.');
  }
  return data;
}

// 3f. Start Free User-Initiated WhatsApp Verification
export async function startWhatsAppVerificationApi(phone, userId = null) {
  const res = await fetch(`${BASE_URL}/api/users/whatsapp-verify/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: (phone || '').trim(), userId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to start WhatsApp verification.');
  }
  return data;
}

// 3g. Poll Free WhatsApp Verification Status
export async function checkWhatsAppVerificationStatusApi(phone, code) {
  const q = `phone=${encodeURIComponent((phone || '').trim())}&code=${encodeURIComponent((code || '').trim())}`;
  const res = await fetch(`${BASE_URL}/api/users/whatsapp-verify/status?${q}`);
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to check verification status.');
  }
  return data;
}

// 4. Get All Leaders / Users (Real Leader Profiles with Stats)
export async function getLeadersApi(userId) {
  try {
    const url = userId ? `${BASE_URL}/api/dashboard/leaders?userId=${userId}` : `${BASE_URL}/api/dashboard/leaders`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.success && Array.isArray(data.leaders)) {
      return data.leaders;
    }
    if (data.leaders && Array.isArray(data.leaders)) {
      return data.leaders;
    }
    if (data.success && Array.isArray(data.users)) {
      return data.users;
    }
    return [];
  } catch (err) {
    console.warn('API error getLeadersApi:', err);
    return [];
  }
}

// 4b. Get Recommended Trainers
export async function fetchTrainersApi() {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/trainers`);
    const data = await res.json();
    if (data.success && Array.isArray(data.trainers)) {
      return data.trainers;
    }
    return [];
  } catch (err) {
    console.warn('API error fetchTrainersApi:', err);
    return [];
  }
}

// 5. Get Conversations for User
export async function getConversationsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/conversations/${userId}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.conversations)) {
      const list = data.conversations;
      list.suggestions = data.suggestions || [];
      return list;
    }
    return [];
  } catch (err) {
    console.warn('API error getConversationsApi:', err);
    return [];
  }
}

// 6. Get Chat History Between Two Users
export async function getChatHistoryApi(userId, otherUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/history/${userId}/${otherUserId}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.messages)) {
      return data.messages;
    }
    return [];
  } catch (err) {
    console.warn('API error getChatHistoryApi:', err);
    return [];
  }
}

// 7. Send Message HTTP
export async function sendMessageApi({ senderId, receiverId, text, attachment, replyTo }) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId, receiverId, text, attachment, replyTo }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to send message');
    }
    return data;
  } catch (err) {
    console.warn('API error sendMessageApi:', err);
    throw err;
  }
}

// Helper to ensure full URL for avatars and uploaded media
export function getFullAvatarUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  // Filter out invalid/temporary local browser blob URLs or localhost URLs
  if (trimmed.startsWith('blob:') || trimmed.includes('localhost:') || trimmed.includes('127.0.0.1')) {
    return null;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  return `${BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

// 7b. Delete Message HTTP
export async function deleteChatMessageApi(messageId, userId, deleteForEveryone = false) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/delete/${messageId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, deleteForEveryone }),
    });
    return await res.json();
  } catch (err) {
    console.warn('API error deleteChatMessageApi:', err);
    return { success: false };
  }
}

// 7bb. Toggle Message Emoji Reaction HTTP
export async function toggleMessageReactionApi({ messageId, emoji, userId, receiverId, groupId }) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/reaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId, emoji, userId, receiverId, groupId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('API error toggleMessageReactionApi:', err);
    return null;
  }
}

// 7c. Upload Chat Media (image, video, pdf, document)
export async function uploadChatMediaApi(fileOrUri, mimeType = null, originalName = null) {
  try {
    const formData = new FormData();

    if (typeof fileOrUri === 'string') {
      // Local URI
      let filename = originalName || fileOrUri.split('/').pop() || 'upload_file';
      let type = mimeType || 'application/octet-stream';
      if (!mimeType) {
        if (filename.match(/\.(jpg|jpeg|png|webp)$/i)) type = 'image/jpeg';
        else if (filename.match(/\.(mp4|mov|avi)$/i)) type = 'video/mp4';
        else if (filename.match(/\.pdf$/i)) type = 'application/pdf';
        else if (filename.match(/\.(doc|docx)$/i)) type = 'application/msword';
      }
      formData.append('file', {
        uri: fileOrUri,
        name: filename,
        type,
      });
    } else {
      // Direct File object (Web)
      formData.append('file', fileOrUri);
    }

    const res = await fetch(`${BASE_URL}/api/messages/upload`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (data.success && data.url) {
      return data;
    }
    return null;
  } catch (err) {
    console.warn('API error uploadChatMediaApi:', err);
    return null;
  }
}

// 8. Google Login API
export async function googleLoginApi({ credential, email, name, picture, accountType }) {
  const res = await fetch(`${BASE_URL}/api/users/google-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential, email, name, picture, accountType }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Google Login failed.');
  }
  return data;
}

const DEFAULT_POST_VIDEO =
  'https://fortaa-media-storage.s3.ap-south-1.amazonaws.com/posts/1795602951922-wPjBD3E7r4SEZvNw911KuYXRm0LgX4fL8yEy.mp4';

// 9. Fetch Real Posts Feed / Reels from Backend
export async function fetchPostsApi({ userId, filter = 'all', currentUserId = null, tab = '' } = {}) {
  try {
    let url = `${BASE_URL}/api/dashboard/posts?filter=${filter}`;
    if (userId) url += `&userId=${userId}`;
    const isMineFilter = filter === 'mine' || filter === 'my';
    const requesterId = currentUserId || (!isMineFilter ? userId : 0);
    if (requesterId) url += `&currentUserId=${requesterId}`;
    if (tab) url += `&tab=${encodeURIComponent(tab)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.success && Array.isArray(data.posts)) {
      return data.posts.map((p) => {
        let videoUrl = p.video_url;
        if (
          videoUrl &&
          (videoUrl.startsWith('blob:') || videoUrl.startsWith('file:') || videoUrl.includes('localhost:'))
        ) {
          videoUrl = DEFAULT_POST_VIDEO;
        }
        return {
          ...p,
          video_url: videoUrl,
        };
      });
    }
    return [];
  } catch (err) {
    console.warn('API error fetchPostsApi:', err);
    return [];
  }
}

// 10. Create Real Post API
export async function createPostApi(payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to create post');
  }
  return data.post;
}

// 11. Like / Unlike Post API
export async function likePostApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('API error likePostApi:', err);
    return { success: false };
  }
}

// 11b. Delete Post API
export async function deletePostApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('API error deletePostApi:', err);
    return { success: false };
  }
}

// 11c. Update Post API (Edit Content / Tags)
export async function updatePostApi(postId, { content, tags, userId }) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, tags, userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('API error updatePostApi:', err);
    return { success: false, message: 'Failed to update post' };
  }
}

// 12. Vote on Poll API
export async function votePollApi(postId, optionId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId, userId }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('API error votePollApi:', err);
    return { success: false };
  }
}

// 13. Get Post Comments
export async function getPostCommentsApi(postId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/comments`);
    const data = await res.json();
    if (data.success && Array.isArray(data.comments)) {
      return data.comments;
    }
    return [];
  } catch (err) {
    console.warn('API error getPostCommentsApi:', err);
    return [];
  }
}

// 14. Add Post Comment
export async function addPostCommentApi(postId, { userId, authorName, authorAvatar, text, content }) {
  const commentBody = text || content;
  const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      authorName,
      authorAvatar,
      text: commentBody,
      content: commentBody,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to post comment');
  }
  return data.comment;
}

// 15. Share Post
export async function sharePostApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/share`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('API error sharePostApi:', err);
    return { success: false };
  }
}

// 16. Fetch Active Stories (Instagram-like)
export async function fetchStoriesApi(userId = 0) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories?userId=${userId}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.storyGroups)) {
      return data.storyGroups;
    }
    return [];
  } catch (err) {
    console.warn('API error fetchStoriesApi:', err);
    return [];
  }
}

// 17. Create Story (Photo / Video / Text / Poll)
export async function createStoryApi(storyData) {
  const res = await fetch(`${BASE_URL}/api/stories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(storyData),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to publish story');
  }
  return data.story;
}

// 18. Record Story View
export async function recordStoryViewApi(storyId, viewerId) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories/${storyId}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: viewerId, viewerId }),
    });
    return await res.json();
  } catch (err) {
    return { success: false };
  }
}

// 19. Like Story
export async function toggleStoryLikeApi(storyId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories/${storyId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    return { success: false };
  }
}

// 20. Vote on Story Poll
export async function voteStoryPollApi(storyId, optionId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories/${storyId}/poll-vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId, userId }),
    });
    return await res.json();
  } catch (err) {
    return { success: false };
  }
}

function uploadFormDataWithXhr(url, formData, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      const rawText = xhr.responseText || '';
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      resolve({ status: xhr.status, ok: xhr.status >= 200 && xhr.status < 300, data, rawText });
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media. Please check internet connection and try again.'));
    };

    xhr.onabort = () => {
      reject(new Error('Media upload was cancelled.'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Video upload timed out. Please try a shorter/smaller clip or stronger connection.'));
    };

    xhr.send(formData);
  });
}

// 21. Upload Media
export async function uploadMediaApi(uri, isVideo = false, folder = null, fileMeta = null, options = {}) {
  const targetFolder = folder || (isVideo ? 'videos' : 'posts');
  try {
    const rawUriStr = String(uri || '').trim();
    const uploadUri =
      Platform.OS !== 'web' && rawUriStr.startsWith('/') ? `file://${rawUriStr}` : rawUriStr;
    const isOpaqueUri = uploadUri.startsWith('data:') || uploadUri.startsWith('blob:');
    const rawFromUri = !isOpaqueUri ? (uploadUri.split('?')[0].split('/').pop() || '') : '';
    const safeRawFromUri = rawFromUri.length <= 100 ? rawFromUri : '';
    const rawName = String(fileMeta?.fileName || safeRawFromUri || (isVideo ? 'upload.mp4' : 'upload.jpg'))
      .replace(/[^a-zA-Z0-9._-]/g, '_');

    let filename = rawName || (isVideo ? 'upload.mp4' : 'upload.jpg');
    const extMatch = /\.([a-zA-Z0-9]+)$/.exec(filename);
    const validVideoExts = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', '3gp', '3gpp'];
    const validImageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'];

    let ext = extMatch ? extMatch[1].toLowerCase() : '';
    if (isVideo && !validVideoExts.includes(ext)) {
      const mimeExt = String(fileMeta?.mimeType || '').split('/')[1]?.toLowerCase();
      ext = validVideoExts.includes(mimeExt) ? mimeExt : 'mp4';
      filename = `${filename.replace(/\.[^/.]+$/, '') || 'upload'}.${ext}`;
    } else if (!isVideo && !validImageExts.includes(ext)) {
      ext = 'jpg';
      filename = `${filename.replace(/\.[^/.]+$/, '') || 'upload'}.jpg`;
    }

    const videoMimeMap = {
      mp4: 'video/mp4',
      m4v: 'video/mp4',
      mov: 'video/quicktime',
      webm: 'video/webm',
      mkv: 'video/x-matroska',
      avi: 'video/x-msvideo',
      '3gp': 'video/3gpp',
      '3gpp': 'video/3gpp',
    };
    const metaMime = String(fileMeta?.mimeType || '').toLowerCase();
    const type = isVideo
      ? (metaMime.startsWith('video/') ? metaMime : videoMimeMap[ext] || 'video/mp4')
      : (metaMime.startsWith('image/') ? metaMime : `image/${ext === 'png' ? 'png' : 'jpeg'}`);

    let webBlob = null;
    if (Platform.OS === 'web') {
      const fetchRes = await fetch(uploadUri);
      webBlob = await fetchRes.blob();
    }

    // 1. Primary path: Direct-to-S3 Presigned POST (bypasses EC2/Nginx 413 & 60s proxy timeouts)
    let directErrorMsg = '';
    try {
      const presignRes = await fetch(`${BASE_URL}/api/upload/presign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename,
          contentType: type,
          folder: targetFolder,
          kind: isVideo ? 'video' : 'image',
        }),
      });
      const presign = await parseJsonSafe(presignRes);
      if (presignRes.ok && presign?.success && presign?.uploadUrl && presign?.fields && presign?.publicUrl) {
        const s3Form = new FormData();
        Object.entries(presign.fields).forEach(([k, v]) => s3Form.append(k, String(v)));
        if (Platform.OS === 'web' && webBlob) {
          s3Form.append('file', webBlob, filename);
        } else {
          s3Form.append('file', {
            uri: uploadUri,
            name: filename,
            type: presign.contentType || type,
          });
        }

        if (Platform.OS === 'web') {
          const s3Resp = await fetch(presign.uploadUrl, { method: 'POST', body: s3Form });
          if (s3Resp.ok) {
            return presign.publicUrl;
          }
          directErrorMsg = `S3 HTTP ${s3Resp.status}`;
        } else {
          const s3Xhr = await uploadFormDataWithXhr(presign.uploadUrl, s3Form, isVideo ? 900000 : 120000);
          if (s3Xhr.ok) {
            return presign.publicUrl;
          }
          directErrorMsg = `S3 HTTP ${s3Xhr.status}`;
          console.warn('Direct S3 XHR upload status:', s3Xhr.status, s3Xhr.rawText?.slice?.(0, 200));
        }
      } else {
        directErrorMsg = presign?.message || `Presign HTTP ${presignRes.status}`;
      }
    } catch (directErr) {
      directErrorMsg = directErr?.message || String(directErr);
      console.warn('Direct S3 presign upload fallback:', directErrorMsg);
    }

    // 2. Fallback path: Backend multipart upload
    const formData = new FormData();
    if (Platform.OS === 'web' && webBlob) {
      formData.append('file', webBlob, filename);
    } else {
      formData.append('file', {
        uri: uploadUri,
        name: filename,
        type,
      });
    }

    const baseEndpoint = isVideo ? `${BASE_URL}/api/upload/video` : `${BASE_URL}/api/upload/image`;
    const endpoint = `${baseEndpoint}?folder=${encodeURIComponent(targetFolder)}`;

    let status = 0;
    let ok = false;
    let data = null;

    if (Platform.OS === 'web') {
      const res = await fetch(endpoint, { method: 'POST', body: formData });
      status = res.status;
      ok = res.ok;
      data = await parseJsonSafe(res);
    } else {
      const xhrRes = await uploadFormDataWithXhr(endpoint, formData, isVideo ? 240000 : 90000);
      status = xhrRes.status;
      ok = xhrRes.ok;
      data = xhrRes.data;
    }

    if (ok && data?.success && data?.url) {
      return data.url;
    }

    const serverMsg =
      status === 413
        ? `File is too large for upload (max ${isVideo ? '100MB' : '25MB'}).`
        : data?.message || `Upload failed (HTTP ${status})${directErrorMsg ? ` [${directErrorMsg}]` : ''}`;
    console.warn('Upload API error:', status, serverMsg, data);
    if (options?.throwOnError) {
      throw new Error(serverMsg);
    }
    return isVideo ? null : uri;
  } catch (err) {
    console.warn('Upload fallback/error:', err);
    if (options?.throwOnError) {
      throw err instanceof Error ? err : new Error('Media upload failed. Check your connection and try again.');
    }
    return isVideo ? null : uri;
  }
}

// 22. Fetch User Profile
export async function fetchUserProfileApi(userId, viewerId = null) {
  try {
    const url = viewerId
      ? `${BASE_URL}/api/users/profile/${userId}?viewerId=${viewerId}`
      : `${BASE_URL}/api/users/profile/${userId}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.success && data.profile) {
      return data.profile;
    }
    return null;
  } catch (err) {
    console.warn('fetchUserProfileApi error:', err);
    return null;
  }
}

// 22b. Fetch User Social Counts (Followers & Following)
export async function fetchUserSocialCountsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/counts/${userId}`);
    return await res.json();
  } catch (err) {
    console.warn('fetchUserSocialCountsApi error:', err);
    return null;
  }
}

// 23. Update User Profile
export async function updateUserProfileApi(userId, profileData) {
  const res = await fetch(`${BASE_URL}/api/users/profile/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profileData),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update profile');
  }
  return data.profile || data;
}

// 23b. LinkedIn-Style Work Experiences CRUD
async function experienceRequest(path, method, payload = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to update experience');
  }
  return data.experiences || [];
}

export function addUserExperienceApi(userId, payload, token = null) {
  return experienceRequest(`/api/users/profile/${userId}/experiences`, 'POST', payload, token);
}

export function updateUserExperienceApi(userId, expId, payload, token = null) {
  return experienceRequest(`/api/users/profile/${userId}/experiences/${expId}`, 'PUT', payload, token);
}

export function deleteUserExperienceApi(userId, expId, token = null) {
  return experienceRequest(`/api/users/profile/${userId}/experiences/${expId}`, 'DELETE', null, token);
}

// 24. Change Password API
export async function changePasswordApi({ currentPassword, newPassword, userId }) {
  const res = await fetch(`${BASE_URL}/api/users/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword, userId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update password');
  }
  return data;
}

// 25. Get Post Likers API
export async function getPostLikersApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/likes?userId=${userId || 0}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.likers)) {
      return data.likers;
    }
    return [];
  } catch (err) {
    console.warn('getPostLikersApi error:', err);
    return [];
  }
}

// 26. Toggle Follow API
export async function toggleFollowApi(targetUserId, currentUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/toggle/${targetUserId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentUserId, followerId: currentUserId, userId: currentUserId }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('toggleFollowApi error:', err);
    return { success: false };
  }
}

// 26a-1. Send Follow / Connect Request API (Returns status: 'pending' | 'accepted')
export async function sendFollowRequestApi(targetUserId, currentUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/request/${targetUserId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentUserId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('sendFollowRequestApi error:', err);
    return { success: false };
  }
}

// 26a-2. Cancel Pending Follow Request API
export async function cancelFollowRequestApi(targetUserId, currentUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/cancel/${targetUserId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentUserId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('cancelFollowRequestApi error:', err);
    return { success: false };
  }
}

// 26a-3. Fetch Following & Pending IDs for User
export async function fetchFollowingIdsApi(userId) {
  try {
    if (!userId) return { followingIds: [], pendingIds: [] };
    const res = await fetch(`${BASE_URL}/api/follow/following-ids/${userId}`);
    const data = await res.json();
    return {
      followingIds: Array.isArray(data?.followingIds) ? data.followingIds : [],
      pendingIds: Array.isArray(data?.pendingIds) ? data.pendingIds : [],
    };
  } catch (err) {
    console.warn('fetchFollowingIdsApi error:', err);
    return { followingIds: [], pendingIds: [] };
  }
}

// 26b. Fetch Followers API
export async function fetchFollowersApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/followers/${userId}`);
    const data = await res.json();
    return Array.isArray(data) ? data : data?.followers || [];
  } catch (err) {
    console.warn('fetchFollowersApi error:', err);
    return [];
  }
}

// 26c. Fetch Following API
export async function fetchFollowingApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/following/${userId}`);
    const data = await res.json();
    return Array.isArray(data) ? data : data?.following || [];
  } catch (err) {
    console.warn('fetchFollowingApi error:', err);
    return [];
  }
}

// 26d. Unfollow User API
export async function unfollowUserApi(targetUserId, currentUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/unfollow/${targetUserId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentUserId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('unfollowUserApi error:', err);
    return { success: false };
  }
}

// 26e. Fetch User Groups API
export async function fetchUserGroupsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/groups/user/${userId}`);
    const data = await res.json();
    return {
      groups: data.groups || [],
      joinedGroups: data.joinedGroups || [],
      createdGroups: data.createdGroups || [],
    };
  } catch (err) {
    console.warn('fetchUserGroupsApi error:', err);
    return { groups: [], joinedGroups: [], createdGroups: [] };
  }
}

// 26f. Fetch Network Team API
export async function fetchNetworkTeamApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/users/team/${userId}`);
    const data = await res.json();
    if (data?.success && Array.isArray(data.team)) {
      return data.team;
    }
    return [];
  } catch (err) {
    console.warn('fetchNetworkTeamApi error:', err);
    return [];
  }
}

// 27. Delete Story API
export async function deleteStoryApi(storyId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories/${storyId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('deleteStoryApi error:', err);
    return { success: false };
  }
}

// 28. Fetch Story Viewers API
export async function fetchStoryViewersApi(storyId) {
  try {
    const res = await fetch(`${BASE_URL}/api/stories/${storyId}/viewers`);
    const data = await res.json();
    const viewers = data?.viewers || [];
    viewers.likesCount = data?.likesCount || 0;
    return viewers;
  } catch (err) {
    console.warn('fetchStoryViewersApi error:', err);
    return [];
  }
}

// 29. Fetch Notifications API
export async function fetchNotificationsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/notifications/${userId}`);
    const data = await res.json();
    return data.notifications || [];
  } catch (err) {
    console.warn('fetchNotificationsApi error:', err);
    return [];
  }
}

// 29b. Fetch Unread Notification Count API
export async function fetchUnreadNotificationCountApi(userId) {
  try {
    if (!userId) return 0;
    const res = await fetch(`${BASE_URL}/api/notifications/count/${userId}`);
    const data = await res.json();
    return Number(data.unreadCount) || 0;
  } catch (err) {
    console.warn('fetchUnreadNotificationCountApi error:', err);
    return 0;
  }
}

// 29c. Mark All Notifications Seen API (Clears bell badge)
export async function markNotificationsSeenApi(userId) {
  try {
    if (!userId) return { success: false };
    const res = await fetch(`${BASE_URL}/api/notifications/mark-seen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('markNotificationsSeenApi error:', err);
    return { success: false };
  }
}

// 29d. Fetch Unread Messages Count API
export async function fetchUnreadMessageCountApi(userId) {
  try {
    if (!userId) return 0;
    const res = await fetch(`${BASE_URL}/api/messages/unread-count/${userId}`);
    const data = await res.json();
    return Number(data.count ?? data.unreadCount ?? 0);
  } catch (err) {
    console.warn('fetchUnreadMessageCountApi error:', err);
    return 0;
  }
}

// 30. Mark All Notifications Read API
export async function markNotificationsReadApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/notifications/mark-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('markNotificationsReadApi error:', err);
    return { success: false };
  }
}

// 31. Delete Notification API
export async function deleteNotificationApi(notifId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/notifications/${notifId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('deleteNotificationApi error:', err);
    return { success: false };
  }
}

// 32. Fetch User Follow Stats (followers, following, posts count)
export async function fetchUserStatsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/users/profile/${userId}`);
    const data = await res.json();
    if (data.success && data.profile) {
      return {
        followers: Number(data.profile.followers_count || data.profile.followersCount || 0),
        following: Number(data.profile.following_count || data.profile.followingCount || 0),
        posts: Number(data.profile.posts_count || data.profile.postsCount || 0),
        network: Number(data.profile.network_count || data.profile.networkCount || 0),
      };
    }
    return { followers: 0, following: 0, posts: 0, network: 0 };
  } catch (err) {
    return { followers: 0, following: 0, posts: 0, network: 0 };
  }
}

// 33. Fetch User Posts
export async function fetchUserPostsApi(userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts?userId=${userId}&filter=mine&currentUserId=${userId}`);
    const data = await res.json();
    if (data.success && Array.isArray(data.posts)) return data.posts;
    return [];
  } catch (err) {
    console.warn('fetchUserPostsApi error:', err);
    return [];
  }
}

// 34. Reply to Story (rich story reply with attachment into messages)
export async function replyStoryApi(storyId, { senderId, receiverId, text }) {
  try {
    if (storyId) {
      const res = await fetch(`${BASE_URL}/api/stories/${storyId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, text }),
      });
      const data = await res.json();
      if (data && data.success) {
        return data;
      }
    }
    // Fallback to direct message with story_reply attachment
    const fallbackRes = await fetch(`${BASE_URL}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId,
        receiverId,
        text,
        attachment: {
          type: 'story_reply',
          storyId,
          text,
        },
      }),
    });
    return await fallbackRes.json();
  } catch (err) {
    console.warn('replyStoryApi error:', err);
    return { success: false };
  }
}

// 35. Accept/Decline Follow Request
export async function handleFollowRequestApi(notificationId, action, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/follow/request/${notificationId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, userId }), // action: 'accept' | 'decline'
    });
    return await res.json();
  } catch (err) {
    console.warn('handleFollowRequestApi error:', err);
    return { success: false };
  }
}

// 36. Search Users/Posts
export async function searchApi(query, userId) {
  try {
    const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(query)}&userId=${userId || 0}`);
    const data = await res.json();
    return {
      leaders: data.leaders || data.users || [],
      posts: data.posts || [],
    };
  } catch (err) {
    console.warn('searchApi error:', err);
    return { leaders: [], posts: [] };
  }
}

// 37. Delete User Account (Play Store Compliance)
export async function deleteAccountApi({ userId, email, password, reason }) {
  const res = await fetch(`${BASE_URL}/api/users/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      email,
      password: password || undefined,
      reason: reason || 'User requested account deletion from mobile app',
      source: 'mobile_app',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to delete account');
  }
  return data;
}

// 38. Report Post (UGC Moderation)
export async function reportPostApi(postId, { reporterId, reason = 'Reported from mobile app' }) {
  try {
    const res = await fetch(`${BASE_URL}/api/dashboard/posts/${postId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reporterId, reason }),
    });
    return await res.json();
  } catch (err) {
    console.warn('reportPostApi error:', err);
    return { success: false };
  }
}

// 39. Block / Unblock Chat User
export async function toggleBlockUserApi(blockerId, blockedId) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blockerId, blockedId }),
    });
    return await res.json();
  } catch (err) {
    console.warn('toggleBlockUserApi error:', err);
    return { success: false };
  }
}

// 40. Fetch Block Status Between Two Users
export async function fetchBlockStatusApi(userId, otherUserId) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/block-status/${userId}/${otherUserId}`);
    return await res.json();
  } catch (err) {
    console.warn('fetchBlockStatusApi error:', err);
    return { success: false, isBlocked: false, isBlockedByThem: false };
  }
}

// 41. Report Chat / User
export async function reportChatApi({ reporterId, reportedId, groupId, reason = 'Inappropriate behavior' }) {
  try {
    const res = await fetch(`${BASE_URL}/api/messages/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reporterId, reportedId, groupId, reason }),
    });
    return await res.json();
  } catch (err) {
    console.warn('reportChatApi error:', err);
    return { success: false };
  }
}

// 42. Fetch User Support Chat Messages
export async function fetchUserSupportMessagesApi(userId, email) {
  try {
    const params = [];
    if (userId) params.push(`userId=${encodeURIComponent(userId)}`);
    if (email) params.push(`email=${encodeURIComponent(email)}`);
    if (params.length === 0) return [];

    const res = await fetch(`${BASE_URL}/api/support/user-messages?${params.join('&')}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.messages) ? data.messages : [];
  } catch (err) {
    console.warn('fetchUserSupportMessagesApi error:', err);
    return [];
  }
}

// 43. Submit User Support Query
export async function submitSupportQueryApi({
  userId,
  name,
  email,
  phone,
  subject = 'Live Support Chat',
  message,
}) {
  const res = await fetch(`${BASE_URL}/api/support/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, name, email, phone, subject, message }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to send support message');
  }
  return data;
}

// 44. Forgot Password (Step 1: Send OTP)
export async function forgotPasswordApi(identifier) {
  const res = await fetch(`${BASE_URL}/api/users/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: (identifier || '').trim() }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Account not found for this email or mobile.');
  }
  return data;
}

// 45. Verify Reset OTP (Step 2)
export async function verifyResetOtpApi({ identifier, otp }) {
  const res = await fetch(`${BASE_URL}/api/users/verify-reset-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: (identifier || '').trim(), otp: (otp || '').trim() }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Invalid or expired OTP.');
  }
  return data;
}

// 46. Reset Password with Token (Step 3)
export async function resetPasswordApi({ identifier, resetToken, newPassword }) {
  const res = await fetch(`${BASE_URL}/api/users/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: (identifier || '').trim(),
      resetToken,
      newPassword,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to reset password.');
  }
  return data;
}

// 47. Refer & Earn APIs (5-level commission overview, tree, ledger, withdrawal & email invite)
export async function getReferralOverviewApi(userId, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/referrals/overview?userId=${encodeURIComponent(userId)}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load Refer & Earn overview');
  }
  return data;
}

export async function getReferralTreeApi(userId, level = 'all', token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const qs = `userId=${encodeURIComponent(userId)}${level && level !== 'all' ? `&level=${encodeURIComponent(level)}` : ''}`;
  const res = await fetch(`${BASE_URL}/api/referrals/tree?${qs}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load referral team');
  }
  return data.members || [];
}

export async function getReferralTransactionsApi(userId, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/referrals/transactions?userId=${encodeURIComponent(userId)}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load wallet history');
  }
  return {
    transactions: data.transactions || [],
    payouts: data.payouts || [],
  };
}

export async function getReferralLeaderboardApi(token = null) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${BASE_URL}/api/referrals/leaderboard`, {
      method: 'GET',
      headers,
    });
    const data = await res.json();
    if (res.ok && data.success) {
      return {
        leaders: data.leaders || [],
        recentBonuses: data.recentBonuses || [],
      };
    }
  } catch {
    // Fallback gracefully
  }
  return { leaders: [], recentBonuses: [] };
}

export async function requestWithdrawalApi(payload, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api/referrals/withdraw`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Withdrawal request failed');
  }
  return data;
}

export async function sendPlatformInviteApi({ email, token }) {
  if (!token) {
    throw new Error('Please re-login once to enable email invites, or use Share Link.');
  }
  const res = await fetch(`${BASE_URL}/api/users/invite`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ email, origin: BASE_URL }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Could not send invite email');
  }
  return data;
}

const DEFAULT_MOBILE_AD_CONFIG = {
  adsEnabled: true,
  testMode: true,
  webAdsEnabled: true,
  mobileAdsEnabled: true,
  feedAdInterval: 6,
  storyAdInterval: 3,
  storyAdCooldownSec: 60,
  storyAdMode: 'hybrid',
  admobAndroidFeedUnitId: '',
  admobAndroidStoryUnitId: '',
  admobAndroidInterstitialUnitId: '',
  admobIosFeedUnitId: '',
  admobIosStoryUnitId: '',
  admobIosInterstitialUnitId: '',
};

const DEFAULT_MOBILE_FALLBACK_CAMPAIGNS = [
  {
    id: 1,
    title: 'Fortaa Partner Growth Program',
    headline: 'Invite 10 Active Leaders & Unlock 5-Level Team Wallet Rewards',
    description:
      'Earn instant bonus across 5 network levels when your invited team joins Fortaa. Zero joining fee, direct UPI payout.',
    advertiser_name: 'Fortaa Business',
    advertiser_badge: 'Sponsored',
    advertiser_avatar_url: null,
    media_url: null,
    media_type: 'image',
    cta_text: 'Refer & Earn',
    target_url: '/refer-and-earn',
    placement: 'both',
    platform: 'all',
    priority: 20,
    is_active: true,
  },
  {
    id: 2,
    title: 'Feature Your Brand on Fortaa Stories & Feed',
    headline: 'Reach Direct Selling Leaders Across India With Native Promotions',
    description:
      'Promote your wellness brand, franchise opportunity, or leadership summit right inside Fortaa stories and user feeds.',
    advertiser_name: 'Fortaa Promotions',
    advertiser_badge: 'Sponsored · Partner Ad',
    advertiser_avatar_url: null,
    media_url: null,
    media_type: 'image',
    cta_text: 'Explore Promotions',
    target_url: '/promotions',
    placement: 'both',
    platform: 'all',
    priority: 10,
    is_active: true,
  },
];

let cachedMobileAds = null;
let cachedMobileAdsAt = 0;

export async function getPublicAdConfigApi(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedMobileAds && now - cachedMobileAdsAt < 30000) {
    return cachedMobileAds;
  }

  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  try {
    const res = await fetch(`${BASE_URL}/api/ads/config?platform=${encodeURIComponent(platform)}`);
    const data = await res.json();
    if (res.ok && data?.success) {
      const campaigns =
        Array.isArray(data.campaigns) && data.campaigns.length > 0
          ? data.campaigns
          : DEFAULT_MOBILE_FALLBACK_CAMPAIGNS;
      cachedMobileAds = {
        config: data.config || DEFAULT_MOBILE_AD_CONFIG,
        campaigns,
      };
      cachedMobileAdsAt = Date.now();
      return cachedMobileAds;
    }
  } catch {
    // Graceful fallback before backend live deploy or offline
  }
  return (
    cachedMobileAds || {
      config: DEFAULT_MOBILE_AD_CONFIG,
      campaigns: DEFAULT_MOBILE_FALLBACK_CAMPAIGNS,
    }
  );
}

export function trackAdEventApi({
  eventType,
  source,
  placement,
  campaignId = null,
  userId = null,
  token = null,
}) {
  if (!eventType || !source || !placement) return;
  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  fetch(`${BASE_URL}/api/ads/track`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      eventType,
      source,
      placement,
      platform,
      campaignId,
      userId,
    }),
  }).catch(() => {});
}

// ============================================================================
// OPPORTUNITIES SECTION APIs
// ============================================================================

export async function getOpportunitiesApi(userId = null) {
  try {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/dashboard/opportunities${query}`);
    const data = await parseJsonSafe(res);
    if (res.ok && data?.success && Array.isArray(data.opportunities)) {
      return {
        opportunities: data.opportunities,
        topOpportunities: Array.isArray(data.topOpportunities)
          ? data.topOpportunities
          : data.opportunities.slice(0, 4),
      };
    }
  } catch (err) {
    console.warn('getOpportunitiesApi error:', err?.message || err);
  }
  return { opportunities: [], topOpportunities: [] };
}

export async function getOpportunityDetailApi(opportunityId, userId = null) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/api/dashboard/opportunities/${opportunityId}${query}`);
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to load opportunity (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleOpportunityInterestApi(opportunityId, userId = null, note = null) {
  const res = await fetch(`${BASE_URL}/api/dashboard/opportunities/${opportunityId}/interest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, note }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Could not update opportunity interest (HTTP ${res.status})`);
  }
  return data;
}

export async function createOpportunityApi(payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/opportunities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to post opportunity (HTTP ${res.status})`);
  }
  return data.opportunity;
}

export async function updateOpportunityApi(opportunityId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/opportunities/${opportunityId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update opportunity (HTTP ${res.status})`);
  }
  return data.opportunity;
}

export async function deleteOpportunityApi(opportunityId, userId) {
  const res = await fetch(`${BASE_URL}/api/dashboard/opportunities/${opportunityId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete opportunity (HTTP ${res.status})`);
  }
  return data;
}

export async function uploadOpportunityDocumentApi(fileOrUri, mimeType = 'application/pdf', originalName = 'business-plan.pdf') {
  const formData = new FormData();
  if (typeof fileOrUri === 'object' && fileOrUri !== null && typeof fileOrUri.name === 'string') {
    formData.append('file', fileOrUri, fileOrUri.name);
  } else {
    formData.append('file', { uri: fileOrUri, name: originalName, type: mimeType });
  }
  const res = await fetch(`${BASE_URL}/api/upload/document?folder=business_docs`, {
    method: 'POST',
    body: formData,
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success || !data.url) {
    throw new Error(data?.message || `Document upload failed (HTTP ${res.status})`);
  }
  return data.url;
}

// ============================================================================
// SERVICES MARKETPLACE & SERVICE PROVIDERS APIs
// ============================================================================

export async function getServiceProvidersApi(userId = null) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/dashboard/service-providers${q}`);
    const data = await parseJsonSafe(res);
    if (res.ok && data?.success && Array.isArray(data.providers)) {
      return {
        providers: data.providers,
        topRated: Array.isArray(data.topRated) ? data.topRated : data.providers.slice(0, 3),
      };
    }
  } catch (err) {
    console.warn('getServiceProvidersApi error:', err?.message || err);
  }
  return { providers: [], topRated: [] };
}

export async function getServiceProviderDetailApi(providerId, userId = null) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}${q}`);
    const data = await parseJsonSafe(res);
    if (res.ok && data?.success && data.provider) {
      return {
        provider: data.provider,
        services: Array.isArray(data.services) ? data.services : [],
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
        portfolioItems: Array.isArray(data.portfolioItems) ? data.portfolioItems : [],
        visitors: Array.isArray(data.visitors) ? data.visitors : [],
      };
    }
  } catch (err) {
    console.warn('getServiceProviderDetailApi error:', err?.message || err);
  }
  return { provider: null, services: [], reviews: [], portfolioItems: [], visitors: [] };
}

export async function registerServiceProviderApi(payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to register service provider (HTTP ${res.status})`);
  }
  return data.provider;
}

export async function updateServiceProviderApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update provider profile (HTTP ${res.status})`);
  }
  return data.provider;
}

export async function createServiceOfferingApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}/offerings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to add service offering (HTTP ${res.status})`);
  }
  return data.offering;
}

export async function updateServiceOfferingApi(offeringId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/offerings/${offeringId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update service (HTTP ${res.status})`);
  }
  return data.offering;
}

export async function deleteServiceOfferingApi(offeringId, userId) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/offerings/${offeringId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete service (HTTP ${res.status})`);
  }
  return data;
}

export async function addServiceReviewApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to post review (HTTP ${res.status})`);
  }
  return data;
}

export async function updateServiceReviewApi(reviewId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/reviews/${reviewId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update review (HTTP ${res.status})`);
  }
  return data;
}

export async function deleteServiceReviewApi(reviewId, payload = {}) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/reviews/${reviewId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete review (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleLikeServiceReviewApi(reviewId, userId) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/reviews/${reviewId}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update review like (HTTP ${res.status})`);
  }
  return data;
}

export async function addServicePortfolioItemApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}/portfolio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to add portfolio item (HTTP ${res.status})`);
  }
  return data.item;
}

export async function deleteServicePortfolioItemApi(providerId, itemId, userId) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}/portfolio/${itemId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete portfolio item (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleFollowServiceProviderApi(providerId, userId = null) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-providers/${providerId}/follow`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update follow (HTTP ${res.status})`);
  }
  return data;
}

export async function bookServiceOfferingApi(payload) {
  const res = await fetch(`${BASE_URL}/api/dashboard/services/book`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Booking failed (HTTP ${res.status})`);
  }
  return data.booking;
}

// ============================================================================
// DEDICATED SERVICE SECTION CHAT APIs (isolated from general social messages)
// ============================================================================

export async function getServiceConversationsApi(userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/api/dashboard/service-chats${q}`);
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to load service chats (HTTP ${res.status})`);
  }
  return {
    conversations: Array.isArray(data.conversations) ? data.conversations : [],
    unreadTotal: Number(data.unreadTotal) || 0,
  };
}

export async function startServiceConversationApi(providerId, userId, serviceTitle = null) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-chats/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId, userId, serviceTitle }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to start service chat (HTTP ${res.status})`);
  }
  return data;
}

export async function getServiceChatMessagesApi(conversationId, userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/api/dashboard/service-chats/${conversationId}/messages${q}`);
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to load service messages (HTTP ${res.status})`);
  }
  return data;
}

export async function sendServiceChatMessageApi(conversationId, userId, text) {
  const res = await fetch(`${BASE_URL}/api/dashboard/service-chats/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, text }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to send message (HTTP ${res.status})`);
  }
  return data.message;
}

// 45. WhatsApp-style Community Groups APIs
export async function getAllGroupsApi(userId) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/groups${q}`);
    const data = await parseJsonSafe(res);
    return data?.success && Array.isArray(data.groups) ? data.groups : [];
  } catch (err) {
    console.warn('getAllGroupsApi error:', err);
    return [];
  }
}

export async function getGroupByIdApi(groupId, userId) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}${q}`);
    const data = await parseJsonSafe(res);
    return data?.success ? data.group : null;
  } catch (err) {
    console.warn('getGroupByIdApi error:', err);
    return null;
  }
}

export async function joinGroupApi(userId, groupId) {
  const res = await fetch(`${BASE_URL}/api/groups/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, groupId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to join group');
  }
  return data;
}

export async function leaveGroupApi(userId, groupId) {
  const res = await fetch(`${BASE_URL}/api/groups/leave`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, groupId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to leave group');
  }
  return data;
}

export async function createGroupApi(groupData) {
  const res = await fetch(`${BASE_URL}/api/groups/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(groupData),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to create group');
  }
  return data.group;
}

export async function getGroupMembersApi(groupId) {
  try {
    const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/members`);
    const data = await parseJsonSafe(res);
    return data?.success ? (data.members || []) : [];
  } catch (err) {
    console.warn('getGroupMembersApi error:', err);
    return [];
  }
}

export async function getGroupPostsApi(groupId, userId) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/posts${q}`);
    const data = await parseJsonSafe(res);
    return data?.success && Array.isArray(data.posts) ? data.posts : [];
  } catch (err) {
    console.warn('getGroupPostsApi error:', err);
    return [];
  }
}

export async function createGroupPostApi(groupId, postData) {
  const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(postData),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to create post');
  }
  return data.post;
}

export async function shareGroupToUsersApi(groupId, { senderId, recipientIds, note }) {
  const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId, recipientIds, note }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to share group');
  }
  return data;
}

export async function updateGroupMemberRoleApi(groupId, targetUserId, { actorUserId, role }) {
  const res = await fetch(
    `${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}/role`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorUserId, role }),
    }
  );
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to update member role');
  }
  return data;
}

export async function removeGroupMemberApi(groupId, targetUserId, actorUserId) {
  const res = await fetch(
    `${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}?actorUserId=${encodeURIComponent(actorUserId)}`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorUserId }),
    }
  );
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to remove member');
  }
  return data;
}

export async function addGroupMembersApi(groupId, { actorUserId, memberIds }) {
  const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorUserId, memberIds }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to add members');
  }
  return data;
}

export async function updateGroupDetailsApi(groupId, { actorUserId, name, description, category }) {
  const res = await fetch(`${BASE_URL}/api/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ actorUserId, name, description, category }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to update group info');
  }
  return data;
}

// ============================================================================
// COMPANIES SECTION APIs (All Companies, My Companies, Wizard, LinkedIn Detail)
// ============================================================================
export async function getCompaniesApi({ tab = 'all', search = '', category = '', page = 1, limit = 20, userId = null } = {}) {
  try {
    const params = new URLSearchParams({
      tab,
      search,
      category,
      page: String(page),
      limit: String(limit),
    });
    if (userId) params.set('userId', String(userId));
    const res = await fetch(`${BASE_URL}/api/companies?${params.toString()}`);
    const data = await parseJsonSafe(res);
    return data || { success: false, companies: [] };
  } catch (err) {
    console.warn('getCompaniesApi error:', err);
    return { success: false, companies: [] };
  }
}

export async function getCompanyDetailApi(companyId, userId = null) {
  try {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}${qs}`);
    return (await parseJsonSafe(res)) || { success: false };
  } catch (err) {
    console.warn('getCompanyDetailApi error:', err);
    return { success: false };
  }
}

export async function createCompanyApi(payload) {
  const res = await fetch(`${BASE_URL}/api/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function joinCompanyApi(companyId, userId) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function toggleFollowCompanyApi(companyId, userId) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/follow`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function toggleInterestCompanyApi(companyId, userId) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/interest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function createCompanyUpdateApi(companyId, { userId, content }) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/updates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, content }),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function toggleCompanyUpdateLikeApi(companyId, updateId, userId) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/updates/${encodeURIComponent(updateId)}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function addCompanyProductApi(companyId, payload) {
  const res = await fetch(`${BASE_URL}/api/companies/${encodeURIComponent(companyId)}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

// ============================================================================
// FORTAA ADS (SELF-SERVE NATIVE ADVERTISING) APIs
// ============================================================================

export async function getAdPackagesMetaApi() {
  const res = await fetch(`${BASE_URL}/api/ads/packages`);
  return (await parseJsonSafe(res)) || { success: false };
}

export async function getMyAdvertiserOverviewApi(userId) {
  const res = await fetch(`${BASE_URL}/api/ads/advertiser/me?userId=${encodeURIComponent(userId)}`);
  return (await parseJsonSafe(res)) || { success: false };
}

export async function submitAdvertiserKycApi(payload) {
  const res = await fetch(`${BASE_URL}/api/ads/advertiser/kyc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function saveAdCampaignDraftApi(payload) {
  const res = await fetch(`${BASE_URL}/api/ads/campaigns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function checkoutAdCampaignApi(campaignId, payload) {
  const res = await fetch(`${BASE_URL}/api/ads/campaigns/${encodeURIComponent(campaignId)}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function controlAdCampaignApi(campaignId, payload) {
  const res = await fetch(`${BASE_URL}/api/ads/campaigns/${encodeURIComponent(campaignId)}/control`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function topUpAdWalletApi(payload) {
  const res = await fetch(`${BASE_URL}/api/ads/wallet/topup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await parseJsonSafe(res)) || { success: false };
}

export async function trackSelfServeAdEventApi({ eventType, campaignId, userId = null, source = 'self_serve', placement = 'feed' }) {
  return fetch(`${BASE_URL}/api/ads/events/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType, campaignId, userId, source, placement }),
  }).catch(() => {});
}

export async function fetchOnlineUsersApi(userId = null) {
  try {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/api/messages/online-users${qs}`);
    const data = await parseJsonSafe(res);
    return Array.isArray(data?.onlineUserIds) ? data.onlineUserIds.map(String) : [];
  } catch {
    return [];
  }
}







