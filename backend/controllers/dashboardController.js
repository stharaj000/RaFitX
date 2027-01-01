const Workout = require("../models/Workout");
const WeightEntry = require("../models/WeightEntry");
const OnboardingProfile = require("../models/OnboardingProfile");

// GET /api/dashboard/summary
// Returns every workout, weight entry and the onboarding profile that
// belong to the authenticated user. The frontend computes calendar days,
// streaks and monthly consistency in the browser's local timezone.
const getDashboardSummary = async (req, res) => {
    try {
        // Always scope the queries to the authenticated user.
        const userId = req.user._id;

        const [workouts, weights, profile] = await Promise.all([
            Workout.find({ user: userId }).sort({ completedAt: -1, _id: -1 }),
            WeightEntry.find({ user: userId }).sort({ recordedAt: -1, createdAt: -1, _id: -1 }),
            OnboardingProfile.findOne({ userId })
        ]);

        res.status(200).json({
            success: true,
            summary: {
                // The query returns every workout for this user,
                // so the length is the real all-time workout count.
                totalWorkouts: workouts.length,
                workouts,
                weights,
                profile
            }
        });
    } catch (error) {
        console.error("Get Dashboard Summary Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

module.exports = {
    getDashboardSummary
};
