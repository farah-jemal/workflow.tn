const crypto = require('crypto');

const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = 'scrypt';

function hashPassword(plainPassword) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(plainPassword), salt, SCRYPT_KEYLEN).toString('hex');
    return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

function isPasswordHashed(storedPassword) {
    if (typeof storedPassword !== 'string') {
        return false;
    }
    const parts = storedPassword.split('$');
    return parts.length === 3 && parts[0] === SCRYPT_PREFIX && parts[1].length >= 16 && parts[2].length === SCRYPT_KEYLEN * 2;
}

function timingSafeStringEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') {
        return false;
    }
    const digestA = crypto.createHash('sha256').update(a).digest();
    const digestB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPassword(plainPassword, storedPassword) {
    if (typeof plainPassword !== 'string' || typeof storedPassword !== 'string') {
        return false;
    }

    if (!isPasswordHashed(storedPassword)) {
        return timingSafeStringEqual(plainPassword, storedPassword);
    }

    const [, salt, expectedHex] = storedPassword.split('$');
    const actualBuf = crypto.scryptSync(plainPassword, salt, SCRYPT_KEYLEN);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) {
        return false;
    }
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function generateSessionToken() {
    return crypto.randomBytes(32).toString('hex');
}

function hashSessionToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

module.exports = {
    hashPassword,
    isPasswordHashed,
    verifyPassword,
    generateSessionToken,
    hashSessionToken,
    timingSafeStringEqual
};
