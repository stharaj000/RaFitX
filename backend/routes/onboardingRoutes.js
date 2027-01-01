const express = require("express");

const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
    saveOnboarding,
    getOnboardingProfile
} = require("../controllers/onboardingController");


router.post(
    "/",
    protect,
    saveOnboarding
);

router.get(
    "/profile",
    protect,
    getOnboardingProfile
);


module.exports = router;