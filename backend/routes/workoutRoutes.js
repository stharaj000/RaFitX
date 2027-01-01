const express = require("express");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

const {
    createWorkout,
    getWorkouts,
    getWorkoutById,
    updateWorkout,
    deleteWorkout
} = require("../controllers/workoutController");

router.post("/", protect, createWorkout);

router.get("/", protect, getWorkouts);

router.get("/:id", protect, getWorkoutById);

router.put("/:id", protect, updateWorkout);

router.delete("/:id", protect, deleteWorkout);

module.exports = router;
