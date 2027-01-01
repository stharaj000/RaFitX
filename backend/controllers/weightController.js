const mongoose = require("mongoose");
const WeightEntry = require("../models/WeightEntry");

const MIN_WEIGHT_KG = 30;
const MAX_WEIGHT_KG = 300;

// Shared by create and update.
function validateWeightEntry(body) {
    const { weightKg, recordedAt } = body || {};

    if (
        typeof weightKg !== "number" ||
        !Number.isFinite(weightKg) ||
        weightKg < MIN_WEIGHT_KG ||
        weightKg > MAX_WEIGHT_KG
    ) {
        return {
            error: "Weight must be a number between 30 and 300 kg."
        };
    }

    if (!recordedAt) {
        return { error: "Measurement date is required." };
    }

    const recordedDate = new Date(recordedAt);

    if (Number.isNaN(recordedDate.getTime())) {
        return { error: "Measurement date is not a valid date." };
    }

    // Allow today's date in any timezone, but reject future dates.
    const now = new Date();
    const startOfTomorrowUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    );

    if (recordedDate >= startOfTomorrowUtc) {
        return { error: "Measurement date cannot be in the future." };
    }

    return {
        weightKg,
        recordedAt: recordedDate
    };
}

// POST /api/weights
const createWeightEntry = async (req, res) => {
    try {
        const entryResult = validateWeightEntry(req.body);

        if (entryResult.error) {
            return res.status(400).json({
                success: false,
                message: entryResult.error
            });
        }

        const entry = await WeightEntry.create({
            user: req.user._id,
            weightKg: entryResult.weightKg,
            recordedAt: entryResult.recordedAt
        });

        res.status(201).json({
            success: true,
            message: "Weight entry added successfully.",
            entry
        });
    } catch (error) {
        console.error("Create Weight Entry Error:", error);

        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0];

            return res.status(400).json({
                success: false,
                message: firstError ? firstError.message : "Invalid weight data."
            });
        }

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// GET /api/weights
const getWeightEntries = async (req, res) => {
    try {
        const entries = await WeightEntry.find({
            user: req.user._id
        }).sort({ recordedAt: -1, createdAt: -1, _id: -1 });

        res.status(200).json({
            success: true,
            entries
        });
    } catch (error) {
        console.error("Get Weight Entries Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// PUT /api/weights/:id
const updateWeightEntry = async (req, res) => {
    try {
        const entryId = req.params.id;

        if (!mongoose.isValidObjectId(entryId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid weight entry ID."
            });
        }

        const entryResult = validateWeightEntry(req.body);

        if (entryResult.error) {
            return res.status(400).json({
                success: false,
                message: entryResult.error
            });
        }

        // Include the user in the query so one user cannot edit another user's entry.
        const entry = await WeightEntry.findOneAndUpdate(
            {
                _id: entryId,
                user: req.user._id
            },
            {
                $set: {
                    weightKg: entryResult.weightKg,
                    recordedAt: entryResult.recordedAt
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!entry) {
            return res.status(404).json({
                success: false,
                message: "Weight entry not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Weight entry updated successfully.",
            entry
        });
    } catch (error) {
        console.error("Update Weight Entry Error:", error);

        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0];

            return res.status(400).json({
                success: false,
                message: firstError ? firstError.message : "Invalid weight data."
            });
        }

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// DELETE /api/weights/:id
const deleteWeightEntry = async (req, res) => {
    try {
        const entryId = req.params.id;

        if (!mongoose.isValidObjectId(entryId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid weight entry ID."
            });
        }

        // Include the user in the query so one user cannot delete another user's entry.
        const entry = await WeightEntry.findOneAndDelete({
            _id: entryId,
            user: req.user._id
        });

        if (!entry) {
            return res.status(404).json({
                success: false,
                message: "Weight entry not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Weight entry deleted successfully."
        });
    } catch (error) {
        console.error("Delete Weight Entry Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

module.exports = {
    createWeightEntry,
    getWeightEntries,
    updateWeightEntry,
    deleteWeightEntry
};
