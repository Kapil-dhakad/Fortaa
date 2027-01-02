const { Pool, Client } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

let isConnected = false;

const dbConfig = {
  host: process.env.PG_HOST || 'localhost',
  port: parseInt(process.env.PG_PORT, 10) || 5432,
  user: process.env.PG_USER || 'postgres',
  password: String(process.env.PG_PASSWORD || 'postgres'),
  database: process.env.PG_DATABASE || 'fortaa',
};

let pool = new Pool(dbConfig);

// Comprehensive users table schema matching Figma registration & onboarding
const CREATE_TABLE_QUERY = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  member_id VARCHAR(50) UNIQUE,
  account_type VARCHAR(100) DEFAULT 'Individual / Professional',
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  mobile_number VARCHAR(50),
  dob VARCHAR(50),
  gender VARCHAR(50),
  referral_id VARCHAR(100),
  business_name VARCHAR(150),
  company_brand VARCHAR(150),
  business_category VARCHAR(100),
  designation VARCHAR(100),
  experience VARCHAR(100),
  website_social VARCHAR(255),
  mobile_verified BOOLEAN DEFAULT TRUE,
  email_verified BOOLEAN DEFAULT TRUE,
  govt_id_url TEXT,
  business_doc_url TEXT,
  catalog_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(50);
ALTER TABLE users ADD COLUMN IF NOT EXISTS govt_id_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS business_doc_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS catalog_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS cover_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS location VARCHAR(150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS skills TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_visibility VARCHAR(50) DEFAULT 'public';
ALTER TABLE users ADD COLUMN IF NOT EXISTS user_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(10, 2) DEFAULT 0.00;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_member_id ON users(member_id);
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by_user_id);

-- Posts Table for User Dashboard Feed
CREATE TABLE IF NOT EXISTS posts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(150) NOT NULL,
  author_role VARCHAR(100) DEFAULT 'Member',
  author_avatar TEXT,
  content TEXT NOT NULL,
  tags TEXT,
  image_url TEXT,
  likes_count INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,
  shares_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE posts ADD COLUMN IF NOT EXISTS shares_count INTEGER DEFAULT 0;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS media_type VARCHAR(20) DEFAULT 'image';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS poll_data TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_posts_group_id ON posts(group_id);

-- Post Comments Table
CREATE TABLE IF NOT EXISTS post_comments (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(150) NOT NULL,
  author_role VARCHAR(100) DEFAULT 'Member',
  author_avatar TEXT,
  content TEXT NOT NULL,
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(post_id);

-- Trainers Table
CREATE TABLE IF NOT EXISTS trainers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  role VARCHAR(100) NOT NULL,
  network VARCHAR(50) DEFAULT '1.2K Network',
  followers VARCHAR(50) DEFAULT '2K Followers',
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Services Table
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  location VARCHAR(150),
  thumb_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Service Providers Table (Services Marketplace)
CREATE TABLE IF NOT EXISTS service_providers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(150) NOT NULL,
  specialization VARCHAR(180) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Business Services',
  location VARCHAR(150),
  rating NUMERIC(3, 1) DEFAULT 0.0,
  reviews_count INTEGER DEFAULT 0,
  followers_count INTEGER DEFAULT 0,
  following_count INTEGER DEFAULT 0,
  bio TEXT,
  avatar_url TEXT,
  cover_url TEXT,
  tags TEXT[],
  is_featured BOOLEAN DEFAULT FALSE,
  is_online BOOLEAN DEFAULT TRUE,
  is_verified BOOLEAN DEFAULT TRUE,
  phone VARCHAR(40),
  email VARCHAR(160),
  experience_years INTEGER DEFAULT 0,
  portfolio TEXT[],
  status VARCHAR(30) DEFAULT 'approved',
  social_links JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'approved';
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '{}'::jsonb;
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS business_name VARCHAR(180);
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS district VARCHAR(100);
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS country VARCHAR(100);
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS working_since VARCHAR(40);
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_service_providers_category ON service_providers(category);
CREATE INDEX IF NOT EXISTS idx_service_providers_rating ON service_providers(rating DESC);
CREATE INDEX IF NOT EXISTS idx_service_providers_status ON service_providers(status);

-- Service Offerings (Packages offered by each Service Provider)
CREATE TABLE IF NOT EXISTS service_offerings (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  price VARCHAR(80) NOT NULL,
  price_unit VARCHAR(40) DEFAULT '/Project',
  icon_key VARCHAR(40) DEFAULT 'briefcase',
  badge VARCHAR(60),
  tagline TEXT,
  overview TEXT,
  delivery_days VARCHAR(80),
  revisions VARCHAR(80),
  deliverables TEXT[],
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS badge VARCHAR(60);
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS tagline TEXT;
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS overview TEXT;
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS delivery_days VARCHAR(80);
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS revisions VARCHAR(80);
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS deliverables TEXT[];
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS price_min VARCHAR(80);
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS price_max VARCHAR(80);
ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS demo_url TEXT;

CREATE INDEX IF NOT EXISTS idx_service_offerings_provider ON service_offerings(provider_id);

-- Service Bookings Table
CREATE TABLE IF NOT EXISTS service_bookings (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  offering_id INTEGER REFERENCES service_offerings(id) ON DELETE SET NULL,
  service_title VARCHAR(200) NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(40),
  customer_email VARCHAR(160),
  preferred_date VARCHAR(80),
  package_tier VARCHAR(60) DEFAULT 'Starter',
  quoted_price VARCHAR(60),
  notes TEXT,
  status VARCHAR(40) DEFAULT 'Pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS package_tier VARCHAR(60) DEFAULT 'Starter';
ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS quoted_price VARCHAR(60);
ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_service_bookings_provider ON service_bookings(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_service_bookings_user ON service_bookings(user_id, created_at DESC);

-- Service Reviews Table
CREATE TABLE IF NOT EXISTS service_reviews (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewer_name VARCHAR(150) NOT NULL,
  reviewer_avatar TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE service_reviews ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0;
ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS visits_count INTEGER DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_service_reviews_provider ON service_reviews(provider_id, created_at DESC);

-- Service Review Likes Table
CREATE TABLE IF NOT EXISTS service_review_likes (
  id SERIAL PRIMARY KEY,
  review_id INTEGER NOT NULL REFERENCES service_reviews(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(review_id, user_id)
);

-- Service Portfolio Items (Category-wise Photos & Videos)
CREATE TABLE IF NOT EXISTS service_portfolio_items (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  title VARCHAR(180),
  category VARCHAR(100) NOT NULL DEFAULT 'Projects',
  media_type VARCHAR(20) NOT NULL DEFAULT 'photo',
  media_url TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_service_portfolio_provider ON service_portfolio_items(provider_id, created_at DESC);

-- Service Provider Profile Visits
CREATE TABLE IF NOT EXISTS service_provider_visits (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  visitor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visitor_name VARCHAR(150) NOT NULL DEFAULT 'Guest Visitor',
  visitor_avatar TEXT,
  visited_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_service_visits_provider ON service_provider_visits(provider_id, visited_at DESC);

-- Service Provider Follows Table
CREATE TABLE IF NOT EXISTS service_provider_follows (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_service_follow_user ON service_provider_follows(user_id);

-- Isolated Service Marketplace Conversations (100% separate from social messages)
CREATE TABLE IF NOT EXISTS service_conversations (
  id SERIAL PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
  provider_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  client_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_title VARCHAR(180),
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider_id, client_user_id)
);

CREATE INDEX IF NOT EXISTS idx_srv_conv_client ON service_conversations(client_user_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_srv_conv_provider ON service_conversations(provider_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_srv_conv_prov_user ON service_conversations(provider_user_id, last_message_at DESC);

-- Isolated Service Chat Messages
CREATE TABLE IF NOT EXISTS service_chat_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES service_conversations(id) ON DELETE CASCADE,
  sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role VARCHAR(20) NOT NULL DEFAULT 'client',
  text TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_srv_chat_msg_conv ON service_chat_messages(conversation_id, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_srv_chat_msg_unread ON service_chat_messages(conversation_id, is_read);

-- Upcoming Events Table
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  date VARCHAR(10) NOT NULL,
  month VARCHAR(10) NOT NULL,
  title VARCHAR(200) NOT NULL,
  type VARCHAR(100) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Popular Groups Table
CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  members VARCHAR(50) DEFAULT '1 member',
  sub VARCHAR(100),
  description TEXT,
  category VARCHAR(100) DEFAULT 'Network Marketing',
  icon_url TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE groups ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'Network Marketing';
ALTER TABLE groups ADD COLUMN IF NOT EXISTS icon_url TEXT;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- Group Members Table (Tracks which user joined which group)
CREATE TABLE IF NOT EXISTS group_members (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) DEFAULT 'member',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);

-- Opportunities Table
CREATE TABLE IF NOT EXISTS opportunities (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  is_new BOOLEAN DEFAULT FALSE,
  tags TEXT[],
  price VARCHAR(100) NOT NULL,
  image_url TEXT,
  category VARCHAR(80) DEFAULT 'Business',
  badge VARCHAR(40) DEFAULT 'New',
  description TEXT,
  location VARCHAR(120) DEFAULT 'Online',
  event_date VARCHAR(80) DEFAULT 'Upcoming',
  price_amount NUMERIC(12, 2) DEFAULT 0,
  is_free BOOLEAN DEFAULT TRUE,
  host_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  host_name VARCHAR(150),
  host_handle VARCHAR(120),
  host_avatar TEXT,
  interested_count INTEGER DEFAULT 0,
  views_count INTEGER DEFAULT 0,
  highlights TEXT[],
  apply_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS category VARCHAR(80) DEFAULT 'Business';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS badge VARCHAR(40) DEFAULT 'New';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS location VARCHAR(120) DEFAULT 'Online';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS event_date VARCHAR(80) DEFAULT 'Upcoming';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS price_amount NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS is_free BOOLEAN DEFAULT TRUE;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS host_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS host_name VARCHAR(150);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS host_handle VARCHAR(120);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS host_avatar TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS interested_count INTEGER DEFAULT 0;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS views_count INTEGER DEFAULT 0;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS highlights TEXT[];
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS apply_url TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'approved';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS duration VARCHAR(100) DEFAULT '1 - 3 Months';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS eligibility VARCHAR(120) DEFAULT 'Open to All';
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS requirements TEXT[];
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS benefits TEXT[];
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS gallery TEXT[];
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS faqs JSONB;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS deadline TIMESTAMP WITH TIME ZONE;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS start_date VARCHAR(80);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS min_investment VARCHAR(100);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS whatsapp_group_url TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS document_url TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS document_name VARCHAR(200);

CREATE INDEX IF NOT EXISTS idx_opportunities_category ON opportunities(category);
CREATE INDEX IF NOT EXISTS idx_opportunities_status_cat ON opportunities(status, category);
CREATE INDEX IF NOT EXISTS idx_opportunities_interested ON opportunities(interested_count DESC);
CREATE INDEX IF NOT EXISTS idx_opportunities_created ON opportunities(created_at DESC);

-- Opportunity Interests Table
CREATE TABLE IF NOT EXISTS opportunity_interests (
  id SERIAL PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(opportunity_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_opp_interests_user ON opportunity_interests(user_id);
CREATE INDEX IF NOT EXISTS idx_opp_interests_opp ON opportunity_interests(opportunity_id);

-- Opportunity Bookmarks Table
CREATE TABLE IF NOT EXISTS opportunity_bookmarks (
  id SERIAL PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(opportunity_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_opp_bookmarks_user ON opportunity_bookmarks(user_id);

-- Opportunity Applications Table
CREATE TABLE IF NOT EXISTS opportunity_applications (
  id SERIAL PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  applicant_name VARCHAR(150) NOT NULL,
  applicant_phone VARCHAR(40),
  applicant_email VARCHAR(160),
  pitch_note TEXT,
  resume_url TEXT,
  status VARCHAR(30) DEFAULT 'Pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_opp_apps_opp ON opportunity_applications(opportunity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_opp_apps_user ON opportunity_applications(user_id, created_at DESC);

-- Follows Table (Instagram-style follow relationship)
CREATE TABLE IF NOT EXISTS follows (
  id SERIAL PRIMARY KEY,
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'accepted',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(follower_id, following_id)
);

ALTER TABLE follows ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'accepted';

CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);

-- Notifications Table (In-app notifications for follow requests, accepts, etc.)
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  actor_name VARCHAR(150),
  actor_avatar TEXT,
  type VARCHAR(50) NOT NULL,
  message TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  is_seen BOOLEAN DEFAULT FALSE,
  ref_id INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_seen BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_is_seen ON notifications(is_seen);

-- Post Likes Table (Tracks which user liked which post)
CREATE TABLE IF NOT EXISTS post_likes (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_likes_post ON post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_post_likes_user ON post_likes(user_id);

-- Post Comment Likes Table (Tracks which user liked which comment: 1 like per user)
CREATE TABLE IF NOT EXISTS post_comment_likes (
  id SERIAL PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_comment_likes_comment ON post_comment_likes(comment_id);
CREATE INDEX IF NOT EXISTS idx_post_comment_likes_user ON post_comment_likes(user_id);

-- Recalculate any corrupted comment likes to strictly match unique user likes
UPDATE post_comments c SET likes_count = (SELECT COUNT(*) FROM post_comment_likes pcl WHERE pcl.comment_id = c.id);

-- Messages Table (Real-time Socket.io Chat)
CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE messages ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE;
ALTER TABLE messages ALTER COLUMN receiver_id DROP NOT NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_by INTEGER[] DEFAULT '{}';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_for INTEGER[] DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);

-- Profile Views Table (Tracks who viewed whose profile & throttles notification emails)
CREATE TABLE IF NOT EXISTS profile_views (
  id SERIAL PRIMARY KEY,
  viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  views_count INTEGER DEFAULT 1,
  last_viewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_email_sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(viewer_id, target_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_views_target ON profile_views(target_id);
CREATE INDEX IF NOT EXISTS idx_profile_views_viewer ON profile_views(viewer_id);

-- Message Email Throttles Table (Prevents spamming recipient on every message line)
CREATE TABLE IF NOT EXISTS message_email_throttles (
  id SERIAL PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_email_sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(sender_id, receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_msg_throttle_pair ON message_email_throttles(sender_id, receiver_id);

-- Stories Table (Instagram-style 24hr stories: photo, video, text, interactive poll)
CREATE TABLE IF NOT EXISTS stories (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type VARCHAR(20) NOT NULL DEFAULT 'photo',
  media_url TEXT,
  text_content TEXT,
  background_style VARCHAR(255) DEFAULT 'linear-gradient(135deg, #6366F1, #9333EA)',
  poll_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 HOURS')
);

CREATE INDEX IF NOT EXISTS idx_stories_user_id ON stories(user_id);
CREATE INDEX IF NOT EXISTS idx_stories_expires_at ON stories(expires_at);

-- Story Views Table
CREATE TABLE IF NOT EXISTS story_views (
  id SERIAL PRIMARY KEY,
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_story_views_story ON story_views(story_id);
CREATE INDEX IF NOT EXISTS idx_story_views_viewer ON story_views(viewer_id);

-- Story Poll Votes Table
CREATE TABLE IF NOT EXISTS story_poll_votes (
  id SERIAL PRIMARY KEY,
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option_id INTEGER NOT NULL,
  voted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(story_id, user_id)
);

-- LinkedIn-style User Work Experiences Table (Optional Current & Previous Companies)
CREATE TABLE IF NOT EXISTS user_experiences (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  company_name VARCHAR(150) NOT NULL,
  employment_type VARCHAR(80) DEFAULT '',
  location VARCHAR(150) DEFAULT '',
  start_month SMALLINT,
  start_year SMALLINT NOT NULL,
  end_month SMALLINT,
  end_year SMALLINT,
  is_current BOOLEAN DEFAULT false,
  description TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_experiences_user_id ON user_experiences(user_id);

-- Blogs Table (Admin-managed blogs displayed publicly on Landing Page & Knowledge Hub)
CREATE TABLE IF NOT EXISTS blogs (
  id SERIAL PRIMARY KEY,
  title VARCHAR(220) NOT NULL,
  slug VARCHAR(260) UNIQUE NOT NULL,
  category VARCHAR(80) DEFAULT 'Business Growth',
  summary TEXT DEFAULT '',
  content TEXT NOT NULL,
  cover_image TEXT,
  author_name VARCHAR(120) DEFAULT 'Fortaa Editorial',
  read_time VARCHAR(40) DEFAULT '4 min read',
  status VARCHAR(30) DEFAULT 'published',
  is_featured BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_blogs_status_created ON blogs(status, created_at DESC);

-- Story Likes Table
CREATE TABLE IF NOT EXISTS story_likes (
  id SERIAL PRIMARY KEY,
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(story_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_story_likes_story ON story_likes(story_id);
CREATE INDEX IF NOT EXISTS idx_story_likes_user ON story_likes(user_id);

-- Support Queries Table (User inquiries & Helpdesk messages sent to Admin Chat)
CREATE TABLE IF NOT EXISTS support_queries (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  subject VARCHAR(200) DEFAULT 'General Support',
  message TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'New',
  admin_reply TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_queries_created ON support_queries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_queries_is_read ON support_queries(is_read);

-- Account Types Table (Managed dynamically by Admin for Signup & Onboarding)
CREATE TABLE IF NOT EXISTS account_types (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  icon VARCHAR(50) DEFAULT 'user',
  is_active BOOLEAN DEFAULT TRUE,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_account_types_active ON account_types(is_active);
CREATE INDEX IF NOT EXISTS idx_account_types_order ON account_types(display_order ASC);

-- Post Reports Table (UGC Moderation & Play Store Compliance)
CREATE TABLE IF NOT EXISTS post_reports (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reported_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT DEFAULT 'Inappropriate or misleading content',
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_post_reports_post ON post_reports(post_id);
CREATE INDEX IF NOT EXISTS idx_post_reports_status ON post_reports(status);

-- Account Deletion Requests Audit Table (Google Play Data Safety Compliance)
CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  email VARCHAR(255) NOT NULL,
  mobile_number VARCHAR(50),
  reason TEXT,
  source VARCHAR(50) DEFAULT 'web',
  status VARCHAR(50) DEFAULT 'completed',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_account_deletion_email ON account_deletion_requests(email);

-- Referral Level Commission Configuration (Levels 1 to 5)
CREATE TABLE IF NOT EXISTS referral_level_config (
  level INTEGER PRIMARY KEY CHECK (level BETWEEN 1 AND 5),
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  label VARCHAR(100) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  min_withdrawal NUMERIC(10, 2) DEFAULT 200.00,
  auto_payout_enabled BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE referral_level_config ADD COLUMN IF NOT EXISTS auto_payout_enabled BOOLEAN DEFAULT FALSE;

-- Referral Commissions Ledger (Strict 1 payout per source user per level)
CREATE TABLE IF NOT EXISTS referral_commissions (
  id SERIAL PRIMARY KEY,
  beneficiary_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  amount NUMERIC(10, 2) NOT NULL,
  status VARCHAR(30) DEFAULT 'credited',
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source_user_id, level)
);

CREATE INDEX IF NOT EXISTS idx_ref_commissions_beneficiary ON referral_commissions(beneficiary_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ref_commissions_source ON referral_commissions(source_user_id);

-- Wallet Transactions Ledger
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  balance_after NUMERIC(10, 2) NOT NULL,
  reference_type VARCHAR(50),
  reference_id INTEGER,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, created_at DESC);

-- User Withdrawal / Payout Requests
CREATE TABLE IF NOT EXISTS payout_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL,
  fee_percent NUMERIC(5, 2) DEFAULT 5.00,
  processing_fee NUMERIC(10, 2) DEFAULT 0.00,
  net_amount NUMERIC(10, 2),
  method VARCHAR(30) DEFAULT 'upi',
  upi_id VARCHAR(150),
  account_holder VARCHAR(150),
  bank_account VARCHAR(100),
  ifsc_code VARCHAR(30),
  status VARCHAR(30) DEFAULT 'pending',
  admin_note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  processed_at TIMESTAMP WITH TIME ZONE
);

ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS fee_percent NUMERIC(5, 2) DEFAULT 5.00;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS processing_fee NUMERIC(10, 2) DEFAULT 0.00;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS net_amount NUMERIC(10, 2);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS gateway_provider VARCHAR(40);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS gateway_payout_id VARCHAR(120);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS gateway_status VARCHAR(40);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS utr_number VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_payout_requests_user ON payout_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_requests_status ON payout_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_requests_gw_id ON payout_requests(gateway_payout_id);

-- Razorpay Payment Orders & Verification Ledger
CREATE TABLE IF NOT EXISTS payment_orders (
  id SERIAL PRIMARY KEY,
  order_uid VARCHAR(64) UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id INTEGER,
  provider_id INTEGER,
  amount_paise INTEGER NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'INR',
  gateway VARCHAR(30) DEFAULT 'razorpay',
  razorpay_order_id VARCHAR(120),
  razorpay_payment_id VARCHAR(120),
  razorpay_signature VARCHAR(255),
  status VARCHAR(30) DEFAULT 'created',
  receipt VARCHAR(80),
  return_url TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  failure_reason TEXT,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_orders_rzp_order ON payment_orders(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status, created_at DESC);

ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) DEFAULT 'unpaid';
ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS payment_order_id INTEGER REFERENCES payment_orders(id) ON DELETE SET NULL;
ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(120);
ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(10, 2) DEFAULT 0;

ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) DEFAULT 'free';
ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS payment_order_id INTEGER REFERENCES payment_orders(id) ON DELETE SET NULL;
ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(120);
ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(10, 2) DEFAULT 0;

-- Global Google AdMob / AdSense & Sponsored Ads Configuration (Singleton id=1)
CREATE TABLE IF NOT EXISTS ad_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ads_enabled BOOLEAN DEFAULT TRUE,
  test_mode BOOLEAN DEFAULT TRUE,
  web_ads_enabled BOOLEAN DEFAULT TRUE,
  mobile_ads_enabled BOOLEAN DEFAULT TRUE,
  feed_ad_interval INTEGER DEFAULT 6 CHECK (feed_ad_interval BETWEEN 2 AND 30),
  story_ad_interval INTEGER DEFAULT 3 CHECK (story_ad_interval BETWEEN 1 AND 20),
  story_ad_cooldown_sec INTEGER DEFAULT 60 CHECK (story_ad_cooldown_sec BETWEEN 10 AND 600),
  story_ad_mode VARCHAR(30) DEFAULT 'hybrid',
  adsense_client_id VARCHAR(120) DEFAULT 'ca-pub-9796115667009347',
  adsense_feed_slot_id VARCHAR(120) DEFAULT '',
  adsense_feed_layout_key VARCHAR(120) DEFAULT '',
  adsense_sidebar_slot_id VARCHAR(120) DEFAULT '',
  admob_android_app_id VARCHAR(140) DEFAULT 'ca-app-pub-3940256099942544~3347511713',
  admob_android_feed_unit_id VARCHAR(140) DEFAULT '',
  admob_android_story_unit_id VARCHAR(140) DEFAULT '',
  admob_android_interstitial_unit_id VARCHAR(140) DEFAULT '',
  admob_ios_app_id VARCHAR(140) DEFAULT 'ca-app-pub-3940256099942544~1458002511',
  admob_ios_feed_unit_id VARCHAR(140) DEFAULT '',
  admob_ios_story_unit_id VARCHAR(140) DEFAULT '',
  admob_ios_interstitial_unit_id VARCHAR(140) DEFAULT '',
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Direct / House / Fallback Sponsored Campaigns (Feed Posts & Story Slides)
CREATE TABLE IF NOT EXISTS sponsored_campaigns (
  id SERIAL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  headline VARCHAR(240),
  description TEXT,
  advertiser_name VARCHAR(120) NOT NULL,
  advertiser_badge VARCHAR(60) DEFAULT 'Sponsored',
  advertiser_avatar_url TEXT,
  media_url TEXT,
  media_type VARCHAR(20) DEFAULT 'image',
  cta_text VARCHAR(50) DEFAULT 'Learn More',
  target_url TEXT NOT NULL,
  placement VARCHAR(30) DEFAULT 'both',
  platform VARCHAR(20) DEFAULT 'all',
  priority INTEGER DEFAULT 10,
  is_active BOOLEAN DEFAULT TRUE,
  impressions_count INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  starts_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  ends_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sponsored_campaigns_active ON sponsored_campaigns(is_active, priority DESC, created_at DESC);

-- Ad Impressions & Clicks Analytics Log
CREATE TABLE IF NOT EXISTS ad_events (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  campaign_id INTEGER REFERENCES sponsored_campaigns(id) ON DELETE SET NULL,
  event_type VARCHAR(20) NOT NULL,
  source VARCHAR(30) NOT NULL,
  placement VARCHAR(30) NOT NULL,
  platform VARCHAR(20) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_events_created ON ad_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ad_events_campaign ON ad_events(campaign_id);

-- LinkedIn-style Companies Directory Tables
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(220) UNIQUE,
  business_type VARCHAR(120) DEFAULT 'Direct Selling / Network Marketing',
  category VARCHAR(120) DEFAULT 'Technology & Networking',
  start_date VARCHAR(40) DEFAULT '',
  end_date VARCHAR(40) DEFAULT '',
  about TEXT DEFAULT '',
  mission TEXT DEFAULT '',
  vision TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  cover_url TEXT DEFAULT '',
  media_urls JSONB DEFAULT '[]'::jsonb,
  location VARCHAR(160) DEFAULT 'India',
  website VARCHAR(255) DEFAULT '',
  team_size VARCHAR(60) DEFAULT '11-50 members',
  status VARCHAR(30) DEFAULT 'Active',
  is_popular BOOLEAN DEFAULT FALSE,
  progress_pct INTEGER DEFAULT 70,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_companies_status_created ON companies(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies(owner_id);

CREATE TABLE IF NOT EXISTS company_products (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  category VARCHAR(120) DEFAULT 'General',
  image_url TEXT DEFAULT '',
  price VARCHAR(80) DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_company_products_company ON company_products(company_id);

CREATE TABLE IF NOT EXISTS company_memberships (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_joined BOOLEAN DEFAULT FALSE,
  is_following BOOLEAN DEFAULT FALSE,
  is_interested BOOLEAN DEFAULT FALSE,
  member_code VARCHAR(60) DEFAULT '',
  placement VARCHAR(120) DEFAULT 'Global',
  role_title VARCHAR(100) DEFAULT 'Member',
  joined_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_company_memberships_company ON company_memberships(company_id);
CREATE INDEX IF NOT EXISTS idx_company_memberships_user ON company_memberships(user_id);

CREATE TABLE IF NOT EXISTS company_updates (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  media_url TEXT DEFAULT '',
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_company_updates_company ON company_updates(company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS company_update_likes (
  id SERIAL PRIMARY KEY,
  update_id INTEGER NOT NULL REFERENCES company_updates(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(update_id, user_id)
);

-- ============================================================================
-- FORTAA SELF-SERVICE ADS PLATFORM TABLES (Promotions, KYC, Wallet, Analytics)
-- ============================================================================
ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS ad_format VARCHAR(30) DEFAULT 'native_feed';
ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS carousel_items JSONB DEFAULT '[]'::jsonb;
ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS source_campaign_id INTEGER;
ALTER TABLE sponsored_campaigns ADD COLUMN IF NOT EXISTS placements JSONB DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS advertiser_profiles (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  verification_level VARCHAR(30) DEFAULT 'standard',
  gst_or_reg_number VARCHAR(100) DEFAULT '',
  website_url TEXT DEFAULT '',
  doc_proof_url TEXT DEFAULT '',
  risk_disclosure_accepted BOOLEAN DEFAULT FALSE,
  kyc_status VARCHAR(30) DEFAULT 'approved',
  review_note TEXT DEFAULT '',
  wallet_balance NUMERIC(12, 2) DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_advertiser_profiles_kyc ON advertiser_profiles(kyc_status, verification_level);

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  advertiser_profile_id INTEGER REFERENCES advertiser_profiles(id) ON DELETE SET NULL,
  sponsored_campaign_id INTEGER REFERENCES sponsored_campaigns(id) ON DELETE SET NULL,
  boosted_post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  objective VARCHAR(50) NOT NULL DEFAULT 'brand_awareness',
  advertiser_category VARCHAR(80) NOT NULL DEFAULT 'Business Services',
  ad_format VARCHAR(30) NOT NULL DEFAULT 'native_feed',
  headline VARCHAR(240) NOT NULL DEFAULT '',
  body_copy TEXT DEFAULT '',
  cta_label VARCHAR(50) DEFAULT 'Learn More',
  destination_url TEXT DEFAULT '',
  whatsapp_number VARCHAR(30) DEFAULT '',
  media_urls JSONB DEFAULT '[]'::jsonb,
  targeting_location VARCHAR(160) DEFAULT 'Pan-India',
  targeting_roles JSONB DEFAULT '[]'::jsonb,
  placements JSONB DEFAULT '["home_feed", "promotions_feed"]'::jsonb,
  start_date VARCHAR(30) DEFAULT '',
  end_date VARCHAR(30) DEFAULT '',
  run_continuous BOOLEAN DEFAULT FALSE,
  budget_type VARCHAR(30) DEFAULT 'fixed_package',
  pricing_model VARCHAR(20) DEFAULT 'fixed',
  package_id VARCHAR(60) DEFAULT '',
  daily_budget_inr NUMERIC(12, 2) DEFAULT 0.00,
  total_budget_inr NUMERIC(12, 2) DEFAULT 499.00,
  spent_amount_inr NUMERIC(12, 2) DEFAULT 0.00,
  estimated_reach INTEGER DEFAULT 5000,
  estimated_clicks INTEGER DEFAULT 150,
  payment_method VARCHAR(30) DEFAULT '',
  payment_status VARCHAR(30) DEFAULT 'unpaid',
  invoice_number VARCHAR(80) DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  rejection_reason TEXT DEFAULT '',
  impressions_count INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_campaigns_user ON ad_campaigns(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status ON ad_campaigns(status, created_at DESC);

CREATE TABLE IF NOT EXISTS ad_wallet_transactions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id INTEGER REFERENCES ad_campaigns(id) ON DELETE SET NULL,
  tx_type VARCHAR(30) NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL,
  balance_after NUMERIC(12, 2) DEFAULT 0.00,
  payment_order_id INTEGER REFERENCES payment_orders(id) ON DELETE SET NULL,
  gateway_ref VARCHAR(140) DEFAULT '',
  invoice_number VARCHAR(80) DEFAULT '',
  note TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_wallet_user ON ad_wallet_transactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ad_analytics_daily (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  stat_date DATE NOT NULL DEFAULT CURRENT_DATE,
  impressions INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  spend_inr NUMERIC(12, 2) DEFAULT 0.00,
  UNIQUE(campaign_id, stat_date)
);

CREATE TABLE IF NOT EXISTS ad_moderation_logs (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  admin_id INTEGER,
  action VARCHAR(30) NOT NULL,
  reason TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
`;

/**
 * Seed initial dashboard data if tables are empty
 */
async function seedDashboardData(client) {
  try {
    // 1. Posts seeding disabled - only real user-created posts will be stored and displayed.

    // 2. Seed Trainers (Static support until trainer module is built)
    const trainerCount = await client.query('SELECT COUNT(*) FROM trainers');
    if (parseInt(trainerCount.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO trainers (name, role, network, followers)
        VALUES 
        ('Neha Gupta', 'Diamond Leader', '1.2 Network', '2K Followers'),
        ('Amit Verma', 'Diamond Leader', '1.2 Network', '5K Followers'),
        ('Vikas Kumar', 'Diamond Leader', '1.2K Network', '1.1K Followers')
      `);
      console.log('✅ [PostgreSQL] Seeded initial trainers.');
    }

    // 3. Services & Service Providers seeding disabled - only real user-registered providers and services will be stored and displayed.

    // 4. Seed Events
    const eventCount = await client.query('SELECT COUNT(*) FROM events');
    if (parseInt(eventCount.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO events (date, month, title, type)
        VALUES 
        ('20', 'NOV', 'Leadership Summit', 'Online'),
        ('25', 'NOV', 'Industry Networking Meet', 'New Delhi'),
        ('30', 'NOV', 'Business Growth Workshop', 'Online')
      `);
      console.log('✅ [PostgreSQL] Seeded initial events.');
    }

    // 5. Seed Groups
    const groupCount = await client.query('SELECT COUNT(*) FROM groups');
    if (parseInt(groupCount.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO groups (name, members, sub)
        VALUES 
        ('Success Mindset & Moti...', '12.4K members', '3.8K mindset'),
        ('Network Marketing Tips', '5.7K member', '8.6 mindset'),
        ('Health & Wellness Products', '8.2k member', '6.2K mindset')
      `);
      console.log('✅ [PostgreSQL] Seeded initial groups.');
    }

    // 6. Opportunities seeding disabled - only real user-created opportunities will be stored and displayed.

    // 7. Seed Admin User (Matching .env credentials or default)
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@fortaa.com').toLowerCase().trim();
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@Fortaa2026!';

    const adminCheck = await client.query('SELECT id, role, password FROM users WHERE LOWER(email) = $1', [adminEmail]);
    if (adminCheck.rows.length === 0) {
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      await client.query(`
        INSERT INTO users (name, email, password, role, designation, account_type, member_id, mobile_verified, email_verified)
        VALUES ($1, $2, $3, 'admin', 'Super Admin', 'Administrator', 'ADMIN001', true, true)
      `, ['Fortaa Admin', adminEmail, hashedPassword]);
      console.log(`✅ [PostgreSQL] Seeded Fortaa Admin user: ${adminEmail}`);
    } else {
      // Ensure role is admin
      if (adminCheck.rows[0].role !== 'admin') {
        await client.query("UPDATE users SET role = 'admin' WHERE id = $1", [adminCheck.rows[0].id]);
        console.log(`✅ [PostgreSQL] Updated ${adminEmail} to admin role.`);
      }
    }

    // 8. Seed 5-Level Referral Commission Config (Level 1: ₹10, Level 2: ₹5, Level 3: ₹3, Level 4: ₹1, Level 5: ₹1)
    await client.query(`
      INSERT INTO referral_level_config (level, amount, label, is_active, min_withdrawal)
      VALUES
        (1, 10.00, 'Direct Invite (Level 1)', true, 200.00),
        (2, 5.00,  '2nd Level Network',       true, 200.00),
        (3, 3.00,  '3rd Level Network',       true, 200.00),
        (4, 1.00,  '4th Level Network',       true, 200.00),
        (5, 1.00,  '5th Level Network',       true, 200.00)
      ON CONFLICT (level) DO NOTHING;
    `);

    await client.query(`
      UPDATE referral_level_config
      SET min_withdrawal = 200.00, updated_at = NOW()
      WHERE min_withdrawal < 200.00;
    `);

    // 9. Convert legacy NS/FT- referral codes to numbers-only & backfill missing numeric member_id / sponsors
    await client.query(`
      UPDATE users u
      SET member_id = REGEXP_REPLACE(TRIM(u.member_id), '^(NS|FT-)', '', 'i')
      WHERE u.member_id ~* '^(NS|FT-)[0-9]+$'
        AND NOT EXISTS (
          SELECT 1 FROM users dup
          WHERE dup.id != u.id
            AND LOWER(TRIM(dup.member_id)) = LOWER(REGEXP_REPLACE(TRIM(u.member_id), '^(NS|FT-)', '', 'i'))
        );
    `);

    await client.query(`
      UPDATE users
      SET member_id = CAST(100000 + id AS VARCHAR)
      WHERE (member_id IS NULL OR TRIM(member_id) = '')
        AND NOT EXISTS (
          SELECT 1 FROM users dup WHERE TRIM(dup.member_id) = CAST(100000 + users.id AS VARCHAR)
        );
    `);

    await client.query(`
      UPDATE users u
      SET referred_by_user_id = sponsor.id
      FROM users sponsor
      WHERE u.referred_by_user_id IS NULL
        AND u.referral_id IS NOT NULL
        AND TRIM(u.referral_id) != ''
        AND sponsor.id != u.id
        AND (
          LOWER(REGEXP_REPLACE(TRIM(sponsor.member_id), '^(NS|FT-)', '', 'i')) =
            LOWER(REGEXP_REPLACE(TRIM(u.referral_id), '^(NS|FT-)', '', 'i'))
          OR CAST(100000 + sponsor.id AS VARCHAR) =
            REGEXP_REPLACE(TRIM(u.referral_id), '^(NS|FT-)', '', 'i')
        );
    `);

    // 9b. Idempotent catchup for recent signups (>= 2026-12-01) whose sponsor is linked
    //     but missed 5-level commission distribution prior to notification ref_id fix.
    const cfgRows = await client.query(`
      SELECT level, amount::float8 AS amount, is_active
      FROM referral_level_config
      WHERE level BETWEEN 1 AND 5
    `);
    const levelRateMap = new Map(
      cfgRows.rows.map((r) => [Number(r.level), r.is_active ? Number(r.amount || 0) : 0])
    );

    const missedReferralUsers = await client.query(`
      SELECT u.id, u.name, u.referred_by_user_id
      FROM users u
      WHERE u.referred_by_user_id IS NOT NULL
        AND u.created_at >= '2026-12-01'
        AND NOT EXISTS (
          SELECT 1 FROM referral_commissions rc WHERE rc.source_user_id = u.id
        )
      ORDER BY u.id ASC
    `);

    for (const sourceUser of missedReferralUsers.rows) {
      const sourceId = Number(sourceUser.id);
      const visited = new Set([sourceId]);
      let beneficiaryId = Number(sourceUser.referred_by_user_id);

      for (let level = 1; level <= 5; level += 1) {
        if (!beneficiaryId || visited.has(beneficiaryId)) break;
        visited.add(beneficiaryId);

        const benRes = await client.query(
          'SELECT id, referred_by_user_id FROM users WHERE id = $1',
          [beneficiaryId]
        );
        if (benRes.rows.length === 0) break;

        const rewardAmount = Number(levelRateMap.get(level) || 0);
        if (rewardAmount > 0) {
          const commRes = await client.query(
            `INSERT INTO referral_commissions (beneficiary_user_id, source_user_id, level, amount, status, note)
             VALUES ($1, $2, $3, $4, 'credited', $5)
             ON CONFLICT (source_user_id, level) DO NOTHING
             RETURNING id`,
            [
              beneficiaryId,
              sourceId,
              level,
              rewardAmount,
              `Level ${level} commission from ${sourceUser.name || 'New Member'}`,
            ]
          );
          if (commRes.rows.length > 0) {
            const walletUpd = await client.query(
              `UPDATE users
               SET wallet_balance = COALESCE(wallet_balance, 0) + $1
               WHERE id = $2
               RETURNING wallet_balance::float8 AS wallet_balance`,
              [rewardAmount, beneficiaryId]
            );
            const newBalance = Number(walletUpd.rows[0]?.wallet_balance || 0);
            await client.query(
              `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, reference_type, reference_id, description)
               VALUES ($1, 'credit', $2, $3, 'referral_commission', $4, $5)`,
              [
                beneficiaryId,
                rewardAmount,
                newBalance,
                commRes.rows[0].id,
                `Level ${level} referral bonus (${sourceUser.name || 'New Member'})`,
              ]
            );
          }
        }

        const nextSponsor = benRes.rows[0].referred_by_user_id;
        beneficiaryId = nextSponsor ? Number(nextSponsor) : null;
      }
    }

    // 10. Seed default AdMob / AdSense configuration row
    await client.query(`
      INSERT INTO ad_settings (
        id, ads_enabled, test_mode, web_ads_enabled, mobile_ads_enabled,
        feed_ad_interval, story_ad_interval, story_ad_cooldown_sec, story_ad_mode,
        adsense_client_id, admob_android_app_id, admob_ios_app_id
      )
      VALUES (
        1, true, true, true, true,
        6, 3, 60, 'hybrid',
        'ca-pub-9796115667009347',
        'ca-app-pub-3940256099942544~3347511713',
        'ca-app-pub-3940256099942544~1458002511'
      )
      ON CONFLICT (id) DO NOTHING;
    `);

    await client.query(`
      UPDATE ad_settings
      SET adsense_client_id = 'ca-pub-9796115667009347'
      WHERE id = 1 AND (adsense_client_id IS NULL OR TRIM(adsense_client_id) = '');
    `);

    // 11. Seed sample Sponsored Campaigns for Test Mode / Direct Story & Feed Fallback
    const campCount = await client.query('SELECT COUNT(*) FROM sponsored_campaigns');
    if (parseInt(campCount.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO sponsored_campaigns (
          title, headline, description, advertiser_name, advertiser_badge,
          media_type, cta_text, target_url, placement, platform, priority, is_active
        )
        VALUES
        (
          'Fortaa Partner Growth Program',
          'Invite 10 Active Leaders & Unlock 5-Level Team Wallet Rewards',
          'Earn instant bonus across 5 network levels when your invited team joins Fortaa. Zero joining fee, direct UPI payout.',
          'Fortaa Business',
          'Sponsored',
          'image',
          'Refer & Earn',
          '/refer-and-earn',
          'both',
          'all',
          20,
          true
        ),
        (
          'Feature Your Brand on Fortaa Stories & Feed',
          'Reach Direct Selling Leaders Across India With Native Promotions',
          'Promote your wellness brand, franchise opportunity, or leadership summit right inside Fortaa stories and user feeds.',
          'Fortaa Promotions',
          'Sponsored · Partner Ad',
          'image',
          'Explore Promotions',
          '/promotions',
          'both',
          'all',
          10,
          true
        )
      `);
      console.log('✅ [PostgreSQL] Seeded initial sponsored ad campaigns.');
    }
  } catch (seedErr) {
    console.error('⚠️ [PostgreSQL] Seeding error:', seedErr.message);
  }
}

/**
 * Auto-ensures database exists, then connects and creates tables
 */
async function connectDB() {
  const targetDb = dbConfig.database;

  // 1. Try connecting directly to target DB
  try {
    const client = await pool.connect();
    await client.query(CREATE_TABLE_QUERY);
    await seedDashboardData(client);
    client.release();
    isConnected = true;
    console.log(`\n==============================================`);
    console.log(`✅ [PostgreSQL] Connected to '${targetDb}' database successfully!`);
    console.log(`✅ [PostgreSQL] Dashboard tables & users table are ready.`);
    console.log(`==============================================\n`);
    return;
  } catch (err) {
    // If database does not exist (PostgreSQL error 3D000)
    if (err.code === '3D000') {
      console.log(`ℹ️  Database '${targetDb}' not found. Creating it automatically...`);
      try {
        const rootClient = new Client({
          ...dbConfig,
          database: 'postgres',
        });
        await rootClient.connect();
        await rootClient.query(`CREATE DATABASE "${targetDb}";`);
        await rootClient.end();
        console.log(`✅ Database '${targetDb}' created successfully!`);

        // Reconnect with new pool
        pool = new Pool(dbConfig);
        const newClient = await pool.connect();
        await newClient.query(CREATE_TABLE_QUERY);
        newClient.release();
        isConnected = true;
        console.log(`✅ [PostgreSQL] Connected to database '${targetDb}'!`);
        console.log(`✅ [PostgreSQL] 'users' table is ready.\n`);
        return;
      } catch (createErr) {
        console.error('⚠️ Could not auto-create database:', createErr.message);
      }
    }

    isConnected = false;
    console.log(`\n⚠️  [PostgreSQL Notice]: ${err.message}`);
    console.log(`👉 To connect: In Backend/.env, change PG_PASSWORD to the password you set for user '${dbConfig.user}'.`);
    console.log(`ℹ️  Your current PG_USER is '${dbConfig.user}' and current PG_PASSWORD is '${dbConfig.password}'.`);
    console.log(`ℹ️  In the meantime, the backend APIs are running in fallback mode so your frontend works right now!\n`);
  }
}

function query(text, params) {
  return pool.query(text, params);
}

module.exports = connectDB;
module.exports.pool = pool;
module.exports.query = query;
module.exports.isDBConnected = () => isConnected;
module.exports.isConnected = () => isConnected;
