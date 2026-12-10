import mongoose from 'mongoose'

const tokenBlacklistSchema = new mongoose.Schema({
    token: {
        type: String,
        required: [true, "Token is required for blacklisting"],
        unique: [true, "Token is already blacklisted"],
    },
} , {timestamps: true});

tokenBlacklistSchema.index({ createdAt: 1 } , {
    expires: 60 * 60 * 24 * 7, // Token will be automatically removed from the blacklist after 7 days
});

const TokenBlacklistModel = mongoose.model("token-blacklist", tokenBlacklistSchema);

export default TokenBlacklistModel;