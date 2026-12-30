const User = require('../model/user.model');
const { hashSessionToken } = require('../utils/security');

function extractToken(req) {
    const authHeader = req.headers['authorization'] || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    return (req.headers['x-auth-token'] || bearerToken || '').toString().trim();
}

async function authenticateRequest(req) {
    const rawToken = extractToken(req);
    if (!rawToken) {
        return null;
    }
    const tokenHash = hashSessionToken(rawToken);
    const user = await User.findOne({ tokenHashes: tokenHash });
    if (!user) {
        return null;
    }
    return { user, tokenHash };
}

async function requireAuth(req, res, next) {
    try {
        const auth = await authenticateRequest(req);
        if (!auth) {
            return res.status(401).json({ message: 'Authentication required' });
        }
        req.user = auth.user;
        req.tokenHash = auth.tokenHash;
        next();
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
}

module.exports = {
    extractToken,
    authenticateRequest,
    requireAuth
};
