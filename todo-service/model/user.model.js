const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    login: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    },
    tokenHashes: {
        type: [String],
        default: []
    },
    fullName: {
        type: String,
        default: "Workspace Member"
    },
    notificationPrefs: {
        emailEnabled: { type: Boolean, default: true },
        notify48h: { type: Boolean, default: true },
        notify24h: { type: Boolean, default: true },
        notificationEmail: { type: String, trim: true, lowercase: true, default: "" }
    }
});

userSchema.set("toJSON", {
    transform: (_doc, ret) => {
        delete ret.password;
        delete ret.tokenHashes;
        delete ret.token;
        return ret;
    }
});

const User = mongoose.model("User", userSchema);
module.exports = User;
