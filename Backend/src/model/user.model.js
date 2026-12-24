const bcrypt = require('bcryptjs');
const db = require('../db/db');
const { generateUniqueNumericMemberId } = require('../services/referral.service');

// In-memory fallback if PostgreSQL connection has not completed or credentials need adjusting
const memoryUsers = [];
let memoryIdCounter = 1;

function generateMemberId() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

class UserInstance {
  constructor(data) {
    this._id = data.id || data._id;
    this.id = this._id;
    this.member_id = data.member_id || data.memberId || generateMemberId();
    this.account_type = data.account_type || data.accountType || 'Individual / Professional';
    this.name = data.name;
    this.email = data.email;
    this.password = data.password;
    this.mobile_number = data.mobile_number || data.mobileNumber;
    this.whatsapp_number = data.whatsapp_number || data.whatsappNumber || null;
    this.dob = data.dob || null;
    this.gender = data.gender || null;
    this.referral_id = data.referral_id || data.referralId || null;
    this.business_name = data.business_name || data.businessName || null;
    this.company_brand = data.company_brand || data.companyBrand || null;
    this.business_category = data.business_category || data.businessCategory || null;
    this.designation = data.designation || null;
    this.experience = data.experience || null;
    this.website_social = data.website_social || data.websiteSocial || null;
    this.mobile_verified = data.mobile_verified ?? true;
    this.email_verified = data.email_verified ?? true;
    this.govt_id_url = data.govt_id_url || data.govtIdUrl || null;
    this.business_doc_url = data.business_doc_url || data.businessDocUrl || null;
    this.catalog_url = data.catalog_url || data.catalogUrl || null;
    this.avatar_url = data.avatar_url || data.avatarUrl || null;
    this.avatarUrl = this.avatar_url;
    this.cover_url = data.cover_url || data.coverUrl || null;
    this.coverUrl = this.cover_url;
    this.created_at = data.created_at || new Date().toISOString();
  }

  async comparePassword(candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
  }
}

const userModel = {
  /**
   * Find single user by condition: email, mobileNumber, or id
   */
  async findOne(condition) {
    if (condition.email) {
      const email = condition.email.toLowerCase().trim();

      if (db.isConnected()) {
        const result = await db.query(
          'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
          [email]
        );
        if (result.rows.length > 0) {
          return new UserInstance(result.rows[0]);
        }
        return null;
      } else {
        const found = memoryUsers.find((u) => u.email.toLowerCase() === email);
        return found ? new UserInstance(found) : null;
      }
    }

    if (condition.mobileNumber || condition.mobile_number) {
      const mobile = (condition.mobileNumber || condition.mobile_number).trim();

      if (db.isConnected()) {
        const result = await db.query(
          'SELECT * FROM users WHERE mobile_number = $1 LIMIT 1',
          [mobile]
        );
        if (result.rows.length > 0) {
          return new UserInstance(result.rows[0]);
        }
        return null;
      } else {
        const found = memoryUsers.find((u) => u.mobile_number === mobile);
        return found ? new UserInstance(found) : null;
      }
    }

    if (condition.id || condition._id) {
      return this.findById(condition.id || condition._id);
    }

    return null;
  },

  /**
   * Create a new user with full registration details
   */
  async create(data) {
    const cleanEmail = data.email.toLowerCase().trim();
    const cleanName = data.name.trim();
    const explicitNumeric = data.memberId ? String(data.memberId).replace(/^(NS|FT-)/i, '').trim() : '';
    const memberId = explicitNumeric && /^\d{6,10}$/.test(explicitNumeric)
      ? explicitNumeric
      : await generateUniqueNumericMemberId(db);

    const normalizedSkills = Array.isArray(data.skills)
      ? data.skills.map((s) => String(s).trim()).filter(Boolean).join(', ')
      : (data.skills ? String(data.skills).trim() : null);

    if (db.isConnected()) {
      const queryText = `
        INSERT INTO users (
          member_id, account_type, name, email, password,
          mobile_number, whatsapp_number, dob, gender, referral_id,
          business_name, company_brand, business_category,
          designation, experience, website_social,
          location, bio, skills,
          mobile_verified, email_verified,
          govt_id_url, business_doc_url, catalog_url, avatar_url
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)
        RETURNING *;
      `;
      const values = [
        memberId,
        data.accountType || 'Individual / Professional',
        cleanName,
        cleanEmail,
        data.password,
        data.mobileNumber || null,
        data.whatsappNumber || null,
        data.dob || null,
        data.gender || null,
        data.referralId || null,
        data.businessName || null,
        data.companyBrand || null,
        data.businessCategory || null,
        data.designation || null,
        data.experience || null,
        data.websiteSocial || null,
        data.location ? String(data.location).trim() : null,
        data.bio ? String(data.bio).trim() : null,
        normalizedSkills || null,
        data.mobileVerified ?? true,
        data.emailVerified ?? true,
        data.govtIdUrl || data.govt_id_url || null,
        data.businessDocUrl || data.business_doc_url || null,
        data.catalogUrl || data.catalog_url || null,
        data.avatarUrl || data.avatar_url || null,
      ];

      const result = await db.query(queryText, values);
      return new UserInstance(result.rows[0]);
    } else {
      const newUser = {
        id: memoryIdCounter++,
        member_id: memberId,
        account_type: data.accountType || 'Individual / Professional',
        name: cleanName,
        email: cleanEmail,
        password: data.password,
        mobile_number: data.mobileNumber || null,
        dob: data.dob || null,
        gender: data.gender || null,
        referral_id: data.referralId || null,
        business_name: data.businessName || null,
        company_brand: data.companyBrand || null,
        business_category: data.businessCategory || null,
        designation: data.designation || null,
        experience: data.experience || null,
        website_social: data.websiteSocial || null,
        location: data.location ? String(data.location).trim() : null,
        bio: data.bio ? String(data.bio).trim() : null,
        skills: normalizedSkills || null,
        mobile_verified: data.mobileVerified ?? true,
        email_verified: data.emailVerified ?? true,
        avatar_url: data.avatarUrl || data.avatar_url || null,
        created_at: new Date().toISOString(),
      };
      memoryUsers.push(newUser);
      return new UserInstance(newUser);
    }
  },

  /**
   * Find user by ID
   */
  async findById(id) {
    const numericId = parseInt(id, 10);

    if (db.isConnected()) {
      const result = await db.query(
        'SELECT * FROM users WHERE id = $1 LIMIT 1',
        [numericId]
      );
      if (result.rows.length > 0) {
        return new UserInstance(result.rows[0]);
      }
      return null;
    } else {
      const found = memoryUsers.find((u) => u.id === numericId);
      if (!found) return null;
      return new UserInstance(found);
    }
  },

  /**
   * Find all users ordered by newest first
   */
  async findAll(limit = 50) {
    if (db.isConnected()) {
      try {
        const result = await db.query(
          'SELECT id, member_id, account_type, name, email, mobile_number, whatsapp_number, designation, experience, company_brand, business_category, govt_id_url, created_at FROM users ORDER BY id DESC LIMIT $1',
          [limit]
        );
        return result.rows.map((row) => ({
          id: row.id,
          memberId: row.member_id,
          accountType: row.account_type,
          name: row.name,
          email: row.email,
          phone: row.mobile_number || row.whatsapp_number || '-',
          type: row.designation || row.account_type || 'Leader',
          govtIdUrl: row.govt_id_url,
          status: 'Approved',
          registeredOn: row.created_at
            ? new Date(row.created_at).toLocaleString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })
            : 'Just now',
          rawDate: row.created_at,
        }));
      } catch (err) {
        console.error('[db findAll error]', err);
        return memoryUsers.slice(-limit).reverse().map((u) => ({
          id: u.id,
          memberId: u.member_id,
          accountType: u.account_type,
          name: u.name,
          email: u.email,
          phone: u.mobile_number || u.whatsapp_number || '-',
          type: u.designation || u.account_type || 'Leader',
          status: 'Approved',
          registeredOn: u.created_at
            ? new Date(u.created_at).toLocaleString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })
            : 'Just now',
        }));
      }
    } else {
      return memoryUsers.slice(-limit).reverse().map((u) => ({
        id: u.id,
        memberId: u.member_id,
        accountType: u.account_type,
        name: u.name,
        email: u.email,
        phone: u.mobile_number || u.whatsapp_number || '-',
        type: u.designation || u.account_type || 'Leader',
        status: 'Approved',
        registeredOn: u.created_at
          ? new Date(u.created_at).toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })
          : 'Just now',
      }));
    }
  },

  /**
   * Get total real statistics from PostgreSQL
   */
  async getStats() {
    if (!db.isConnected()) {
      const total = memoryUsers.length;
      return {
        totalUsers: total,
        approvedUsers: total,
        pendingApprovals: 0,
        rejectedUsers: 0,
        totalCompanies: 0,
      };
    }

    const safeInt = async (sql, params = []) => {
      try {
        const res = await db.query(sql, params);
        return parseInt(res.rows[0]?.cnt ?? res.rows[0]?.count ?? 0, 10) || 0;
      } catch {
        return 0;
      }
    };

    const [
      totalUsers,
      approvedUsers,
      rejectedUsers,
      pendingProviders,
      pendingDeletions,
      totalGroups,
      totalProviders,
      newUsers30d,
      prevUsers30d,
      newCompanies30d,
      prevCompanies30d,
    ] = await Promise.all([
      safeInt('SELECT COUNT(*)::int AS cnt FROM users'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE role IS DISTINCT FROM 'suspended'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'suspended'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM service_providers WHERE status = 'pending'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM account_deletion_requests WHERE status = 'pending'"),
      safeInt('SELECT COUNT(*)::int AS cnt FROM groups'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM service_providers'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM groups WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM groups WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
    ]);

    const calcPct = (curr, prev) => {
      if (prev > 0) return Math.round(((curr - prev) / prev) * 100);
      return curr > 0 ? 100 : 0;
    };

    return {
      totalUsers,
      approvedUsers,
      pendingApprovals: pendingProviders + pendingDeletions,
      rejectedUsers,
      totalCompanies: totalGroups + totalProviders,
      totalGroups,
      totalServiceProviders: totalProviders,
      newUsersThisMonth: newUsers30d,
      usersTrendPct: calcPct(newUsers30d, prevUsers30d),
      companiesTrendPct: calcPct(newCompanies30d, prevCompanies30d),
    };
  },

  /**
   * Update password for a user
   */
  async updatePassword(userId, hashedPassword) {
    const numericId = parseInt(userId, 10);
    if (db.isConnected()) {
      await db.query('UPDATE users SET password = $1 WHERE id = $2', [hashedPassword, numericId]);
      return true;
    } else {
      const u = memoryUsers.find((user) => user.id === numericId);
      if (u) {
        u.password = hashedPassword;
        return true;
      }
      return false;
    }
  },

  /**
   * Permanently delete user account and associated user-generated posts/comments
   */
  async deleteById(userId) {
    const numericId = parseInt(userId, 10);
    if (!numericId) return false;

    if (db.isConnected()) {
      await db.query('DELETE FROM post_comments WHERE user_id = $1', [numericId]);
      await db.query('DELETE FROM posts WHERE user_id = $1', [numericId]);
      const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING id', [numericId]);
      return result.rows.length > 0;
    } else {
      const idx = memoryUsers.findIndex((user) => Number(user.id) === numericId);
      if (idx !== -1) {
        memoryUsers.splice(idx, 1);
        return true;
      }
      return false;
    }
  },
};

module.exports = userModel;
