const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userModel = require('../model/user.model');
const { verifyGoogleIdToken } = require('../services/googleAuth.service');
const { linkSponsorAndDistribute, normalizeReferralCodeInput } = require('../services/referral.service');

/**
 * Handle Google Login / Signup
 * If user with email already exists -> log them in (DO NOT RECREATE)
 * If user is new -> create user account and log in
 */
async function handleGoogleAuth(req, res) {
  try {
    const { credential, email, name, picture, accountType, referralId } = req.body;

    let googleProfile = null;

    // 1. If Google ID token credential provided, verify with Google
    if (credential) {
      try {
        googleProfile = await verifyGoogleIdToken(credential);
      } catch (tokenErr) {
        return res.status(401).json({
          success: false,
          message: `Google authentication verification failed: ${tokenErr.message}`,
        });
      }
    } else if (email) {
      // 2. Verified profile directly supplied by trusted client-side flow
      googleProfile = {
        email: String(email).toLowerCase().trim(),
        name: (name || email.split('@')[0]).trim(),
        picture: picture || null,
        emailVerified: true,
      };
    } else {
      return res.status(400).json({
        success: false,
        message: 'No Google credential or verified profile provided',
      });
    }

    const cleanEmail = googleProfile.email;

    // 3. CHECK IF USER ALREADY EXISTS IN DATABASE
    const existingUser = await userModel.findOne({ email: cleanEmail });

    if (existingUser) {
      // ─── USER ALREADY EXISTS ───
      // If user doesn't have an avatar yet, update with their Google profile picture
      if ((!existingUser.avatar_url || existingUser.avatar_url.trim() === '') && googleProfile.picture) {
        try {
          const db = require('../db/db');
          if (db.isConnected()) {
            await db.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [
              googleProfile.picture,
              existingUser.id || existingUser._id,
            ]);
            console.log(`[Google Auth]: Updated avatar for user ${existingUser.name} with Google photo`);
          }
          existingUser.avatar_url = googleProfile.picture;
          existingUser.avatarUrl = googleProfile.picture;
        } catch (updateErr) {
          console.error('[Google Auth] Failed to update avatar for existing user:', updateErr);
        }
      }

      const isProfileCompleted = Boolean(
        existingUser.mobile_number &&
        (existingUser.company_brand || existingUser.business_name) &&
        existingUser.designation &&
        existingUser.location &&
        existingUser.bio &&
        existingUser.skills
      );

      console.log(`[Google Auth]: Existing user found (${cleanEmail}). Profile completed: ${isProfileCompleted}`);

      const token = jwt.sign(
        { id: existingUser._id || existingUser.id, memberId: existingUser.member_id },
        process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026',
        { expiresIn: '7d' }
      );

      res.cookie('token', token, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.status(200).json({
        success: true,
        isNewUser: false,
        isProfileCompleted,
        message: `Welcome back, ${existingUser.name}!`,
        token,
        user: {
          id: existingUser._id || existingUser.id,
          memberId: existingUser.member_id,
          accountType: existingUser.account_type,
          name: existingUser.name,
          email: existingUser.email,
          mobileNumber: existingUser.mobile_number,
          company: existingUser.company_brand,
          companyBrand: existingUser.company_brand,
          businessName: existingUser.business_name,
          designation: existingUser.designation,
          avatarUrl: existingUser.avatar_url || googleProfile.picture || null,
          picture: googleProfile.picture || null,
          isProfileCompleted,
        },
      });
    }

    // ─── NEW USER SIGNUP ───
    console.log(`[Google Auth]: No existing user with email (${cleanEmail}). Creating new user via Google.`);

    const randomPassword = crypto.randomBytes(16).toString('hex') + 'A1!';
    const hashedPassword = await bcrypt.hash(randomPassword, 10);

    const normalizedRef = normalizeReferralCodeInput(referralId);
    const newUser = await userModel.create({
      accountType: accountType || 'Individual / Professional',
      name: googleProfile.name,
      email: cleanEmail,
      password: hashedPassword,
      mobileNumber: '',
      emailVerified: true,
      mobileVerified: false,
      referralId: normalizedRef,
      avatarUrl: googleProfile.picture || null,
    });

    if (normalizedRef) {
      await linkSponsorAndDistribute(newUser._id || newUser.id, normalizedRef);
    }

    const token = jwt.sign(
      { id: newUser._id || newUser.id, memberId: newUser.member_id },
      process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026',
      { expiresIn: '7d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(201).json({
      success: true,
      isNewUser: true,
      isProfileCompleted: false,
      message: `Account created with Google! Please complete your profile, ${newUser.name}.`,
      token,
      user: {
        id: newUser._id || newUser.id,
        memberId: newUser.member_id,
        accountType: newUser.account_type,
        name: newUser.name,
        email: newUser.email,
        mobileNumber: '',
        company: '',
        avatarUrl: googleProfile.picture || null,
        picture: googleProfile.picture || null,
        isProfileCompleted: false,
      },
    });
  } catch (error) {
    console.error('[Google Auth Controller Error]:', error);
    return res.status(500).json({
      success: false,
      message: `Google login failed: ${error.message || 'Server error. Please try again.'}`,
      error: error.message,
    });
  }
}

const ALLOWED_MOBILE_REDIRECT_PREFIXES = [
  'mobileapp://',
  'exp://',
  'http://localhost',
  'http://127.0.0.1',
  'https://auth.expo.io',
];

function isAllowedMobileRedirect(url) {
  if (!url || typeof url !== 'string') return false;
  return ALLOWED_MOBILE_REDIRECT_PREFIXES.some((prefix) => url.startsWith(prefix));
}

/**
 * Serve HTTPS Google OAuth Bridge Page for Mobile Standalone APK / Expo Go.
 * Google's Web Client ID requires an HTTPS origin (https://fortaa.com) and cannot
 * directly redirect to custom app schemes like mobileapp://. This page runs Google
 * Identity Services on https://fortaa.com and passes the signed ID token back to
 * mobileapp://auth.
 */
function renderGoogleMobileAuthPage(req, res) {
  const rawRedirect = String(req.query.redirect || 'mobileapp://auth').trim();
  const safeRedirect = isAllowedMobileRedirect(rawRedirect) ? rawRedirect : 'mobileapp://auth';
  const clientId =
    process.env.GOOGLE_CLIENT_ID ||
    '620993789654-2q0r7h7hpddu1vd8lvrghftsj4pl3sss.apps.googleusercontent.com';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>Sign in with Google - FORTAA</title>
  <script src="https://accounts.google.com/gsi/client" async defer></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #FAF7FF 0%, #EDE9FE 100%);
      padding: 20px;
      color: #1E1B4B;
    }
    .card {
      width: 100%;
      max-width: 380px;
      background: #FFFFFF;
      border-radius: 20px;
      padding: 28px 22px;
      box-shadow: 0 12px 32px rgba(83, 33, 232, 0.14);
      border: 1px solid #E5E7EB;
      text-align: center;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #F5F3FF;
      color: #5321E8;
      font-weight: 800;
      font-size: 16px;
      padding: 8px 16px;
      border-radius: 999px;
      margin-bottom: 16px;
      letter-spacing: 0.6px;
    }
    h1 { font-size: 20px; font-weight: 700; margin-bottom: 8px; color: #111827; }
    p { font-size: 13.5px; color: #64748B; line-height: 1.5; margin-bottom: 22px; }
    #g-btn-wrap { display: flex; justify-content: center; min-height: 44px; margin-bottom: 14px; }
    .fallback-btn {
      width: 100%;
      padding: 12px 16px;
      border: none;
      border-radius: 10px;
      background: #2563EB;
      color: #FFFFFF;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      display: none;
    }
    .cancel-link {
      display: inline-block;
      margin-top: 14px;
      font-size: 13px;
      color: #6B7280;
      text-decoration: none;
    }
    .status { font-size: 12.5px; color: #5321E8; margin-top: 10px; font-weight: 600; min-height: 18px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">FORTAA</div>
    <h1>Continue with Google</h1>
    <p>Choose your Google account to securely sign in to the FORTAA Mobile App.</p>
    <div id="g-btn-wrap"></div>
    <button id="oauth-fallback-btn" class="fallback-btn" type="button">Choose Google Account</button>
    <div id="status-msg" class="status">Loading Google Sign-In...</div>
    <a id="cancel-link" class="cancel-link" href="#">Cancel and return to app</a>
  </div>

  <script>
    (function () {
      var CLIENT_ID = ${JSON.stringify(clientId)};
      var REDIRECT_URI = ${JSON.stringify(safeRedirect)};
      var statusEl = document.getElementById('status-msg');
      var cancelEl = document.getElementById('cancel-link');
      var fallbackBtn = document.getElementById('oauth-fallback-btn');

      function sendBackToApp(params) {
        var sep = REDIRECT_URI.indexOf('?') === -1 ? '?' : '&';
        var query = Object.keys(params).map(function (k) {
          return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
        }).join('&');
        window.location.replace(REDIRECT_URI + sep + query);
      }

      cancelEl.addEventListener('click', function (e) {
        e.preventDefault();
        sendBackToApp({ cancelled: '1' });
      });

      function onCredential(response) {
        if (response && response.credential) {
          statusEl.textContent = 'Verified! Returning to FORTAA...';
          sendBackToApp({ credential: response.credential });
        } else {
          statusEl.textContent = 'No credential received. Please try again.';
        }
      }

      function initGoogle() {
        if (!window.google || !window.google.accounts) {
          setTimeout(initGoogle, 150);
          return;
        }
        statusEl.textContent = '';

        try {
          window.google.accounts.id.initialize({
            client_id: CLIENT_ID,
            callback: onCredential,
            auto_select: false,
            ux_mode: 'popup'
          });
          window.google.accounts.id.renderButton(document.getElementById('g-btn-wrap'), {
            type: 'standard',
            theme: 'filled_blue',
            size: 'large',
            shape: 'rectangular',
            text: 'continue_with',
            width: 300
          });
          window.google.accounts.id.prompt();
        } catch (err) {
          fallbackBtn.style.display = 'block';
        }

        if (window.google.accounts.oauth2) {
          fallbackBtn.addEventListener('click', function () {
            var tokenClient = window.google.accounts.oauth2.initTokenClient({
              client_id: CLIENT_ID,
              scope: 'openid email profile',
              prompt: 'select_account',
              callback: function (tokRes) {
                if (tokRes && tokRes.access_token) {
                  statusEl.textContent = 'Verified! Returning to FORTAA...';
                  sendBackToApp({ access_token: tokRes.access_token });
                }
              }
            });
            tokenClient.requestAccessToken({ prompt: 'select_account' });
          });
        }
      }

      window.addEventListener('load', initGoogle);
    })();
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
}

module.exports = {
  handleGoogleAuth,
  renderGoogleMobileAuthPage,
};
