const mongoose = require("mongoose");

const progressPhotoSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        imageUrl: {
            type: String,
            required: true,
            trim: true
        },

        publicId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        originalFilename: {
            type: String,
            default: "",
            trim: true,
            maxlength: 255
        },

        fileSize: {
            type: Number,
            min: 0
        },

        format: {
            type: String,
            enum: ["jpg", "png", "webp"]
        }
    },
    {
        timestamps: true
    }
);

// Speeds up the main query: newest photos for one user.
progressPhotoSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("ProgressPhoto", progressPhotoSchema);
