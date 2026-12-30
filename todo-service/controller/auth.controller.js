const express = require('express');
const router = express.Router();
const User = require('../model/user.model');
const { requireAuth } = require('../middleware/auth.middleware');
const {
    hashPassword,
    isPasswordHashed,
    verifyPassword,
    generateSessionToken,
    hashSessionToken
} = require('../utils/security');

const MAX_ACTIVE_SESSIONS = 10;

async function issueSessionToken(user) {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const existingHashes = Array.isArray(user.tokenHashes) ? user.tokenHashes : [];
    user.tokenHashes = [...existingHashes.slice(-(MAX_ACTIVE_SESSIONS - 1)), tokenHash];
    await user.save();
    return rawToken;
}

// Seed default user with scrypt-hashed password and migrate any legacy plaintext passwords/tokens
async function ensureDefaultUserAndMigrate() {
    try {
        const existing = await User.findOne({ login: 'mail@gmail.com' });
        if (!existing) {
            await User.create({
                login: 'mail@gmail.com',
                password: hashPassword('bingo'),
                tokenHashes: [],
                fullName: 'Test User'
            });
            console.log('Seeded default user (mail@gmail.com)');
        }

        const allUsers = await User.find();
        let migratedPasswords = 0;
        for (const user of allUsers) {
            if (user.password && !isPasswordHashed(user.password)) {
                user.password = hashPassword(user.password);
                await user.save();
                migratedPasswords += 1;
            }
        }

        // Remove any legacy plaintext token fields stored on user documents
        const unsetResult = await User.collection.updateMany(
            { token: { $exists: true } },
            { $unset: { token: '' } }
        );

        if (migratedPasswords > 0 || unsetResult.modifiedCount > 0) {
            console.log(
                `Security migration complete: ${migratedPasswords} password(s) hashed, ${unsetResult.modifiedCount} legacy token(s) cleared.`
            );
        }
    } catch (err) {
        console.error('Error during user security migration:', err.message);
    }
}

const migrationReady = ensureDefaultUserAndMigrate();

// Authenticate user against MongoDB users collection
router.post('/login', async (req, res) => {
    try {
        await migrationReady;
        const login = (req.body.login || '').trim().toLowerCase();
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (!login || !password) {
            return res.status(400).json({ message: 'Login and password are required' });
        }

        const user = await User.findOne({ login });
        if (!user || !verifyPassword(password, user.password)) {
            return res.status(401).json({ message: 'Invalid login or password' });
        }

        if (!isPasswordHashed(user.password)) {
            user.password = hashPassword(password);
        }

        const token = await issueSessionToken(user);

        res.json({
            _id: user._id,
            login: user.login,
            token,
            fullName: user.fullName
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Register a new user into MongoDB users collection
router.post('/register', async (req, res) => {
    try {
        await migrationReady;
        const login = (req.body.login || '').trim().toLowerCase();
        const password = typeof req.body.password === 'string' ? req.body.password : '';
        const fullName = (req.body.fullName || '').trim() || login.split('@')[0] || 'Workspace Member';

        if (!login || login.length < 3 || !password || password.length < 3) {
            return res.status(400).json({
                message: 'Valid login and password (minimum 3 characters) are required'
            });
        }

        const existing = await User.findOne({ login });
        if (existing) {
            return res.status(409).json({ message: 'An account with this login already exists' });
        }

        const rawToken = generateSessionToken();
        const user = await User.create({
            login,
            password: hashPassword(password),
            tokenHashes: [hashSessionToken(rawToken)],
            fullName
        });

        res.status(201).json({
            _id: user._id,
            login: user.login,
            token: rawToken,
            fullName: user.fullName
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Revoke current session token on logout
router.post('/logout', requireAuth, async (req, res) => {
    try {
        const existingHashes = Array.isArray(req.user.tokenHashes) ? req.user.tokenHashes : [];
        req.user.tokenHashes = existingHashes.filter((h) => h !== req.tokenHash);
        await req.user.save();
        res.json({ message: 'Logged out successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Fetch current authenticated user profile (without password or token hashes)
router.get('/me', requireAuth, (req, res) => {
    res.json({
        _id: req.user._id,
        login: req.user.login,
        fullName: req.user.fullName,
        notificationPrefs: req.user.notificationPrefs
    });
});

module.exports = router;
module.exports.migrationReady = migrationReady;
