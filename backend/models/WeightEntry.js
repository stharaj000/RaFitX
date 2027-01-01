const mongoose = require("mongoose");

const weightEntrySchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        weightKg: {
            type: Number,
            required: true,
            min: 30,
            max: 300
        },

        recordedAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Speeds up the main query: newest weight entries for one user.
weightEntrySchema.index({ user: 1, recordedAt: -1, createdAt: -1 });

module.exports = mongoose.model("WeightEntry", weightEntrySchema);
