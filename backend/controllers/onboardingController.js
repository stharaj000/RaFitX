const OnboardingProfile = require("../models/OnboardingProfile");

const saveOnboarding = async (req, res) => {

    try {

        const {
            name,
            gender,
            age,
            height,
            currentWeight,
            goalWeight,
            goal
        } = req.body;

        // Validate data
        if (
            !name ||
            !gender ||
            !age ||
            !height ||
            !currentWeight ||
            !goalWeight ||
            !goal
        ) {
            return res.status(400).json({
                success: false,
                message: "All onboarding fields are required."
            });
        }

        // Get logged-in user's ID
        const userId = req.user._id;

        // Create onboarding profile
        const profile = await OnboardingProfile.findOneAndUpdate(
            { userId },
            {
                userId,
                name,
                gender,
                age,
                height,
                currentWeight,
                goalWeight,
                goal
            },
            {
                new: true,
                upsert: true
            }
        );

        res.status(200).json({
            success: true,
            message: "Onboarding completed successfully.",
            profile
        });

    } catch (error) {

        console.error("Onboarding Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

const getOnboardingProfile = async (req, res) => {

    try {

        // Only return the profile that belongs to the logged-in user.
        const profile = await OnboardingProfile.findOne({
            userId: req.user._id
        });

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Onboarding profile not found."
            });
        }

        res.status(200).json({
            success: true,
            profile
        });

    } catch (error) {

        console.error("Get Onboarding Profile Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

module.exports = {
    saveOnboarding,
    getOnboardingProfile
};