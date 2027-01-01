const mongoose = require("mongoose");
const Workout = require("../models/Workout");

const ALLOWED_FOCUSES = ["push", "pull", "legs", "other"];
const MAX_WORKOUT_DURATION_SECONDS = 86400;

// Validate and clean the exercises array before it reaches Mongoose.
function validateExercises(exercises) {
    if (!Array.isArray(exercises) || exercises.length === 0) {
        return { error: "At least one exercise is required." };
    }

    if (exercises.length > 50) {
        return { error: "A workout cannot have more than 50 exercises." };
    }

    const cleanedExercises = [];

    for (const exercise of exercises) {
        if (!exercise || typeof exercise !== "object" || Array.isArray(exercise)) {
            return { error: "Each exercise must be a valid object." };
        }

        if (typeof exercise.name !== "string" || !exercise.name.trim()) {
            return { error: "Every exercise must have a name." };
        }

        const exerciseName = exercise.name.trim();

        if (exerciseName.length > 100) {
            return { error: "Exercise names cannot exceed 100 characters." };
        }

        if (!Array.isArray(exercise.sets) || exercise.sets.length === 0) {
            return { error: "Every exercise must have at least one set." };
        }

        if (exercise.sets.length > 20) {
            return { error: "An exercise cannot have more than 20 sets." };
        }

        const cleanedSets = [];

        for (const set of exercise.sets) {
            if (!set || typeof set !== "object" || Array.isArray(set)) {
                return { error: "Each set must be a valid object." };
            }

            const weightKg = set.weightKg === undefined ? 0 : set.weightKg;

            if (
                typeof weightKg !== "number" ||
                !Number.isFinite(weightKg) ||
                weightKg < 0 ||
                weightKg > 1000
            ) {
                return { error: "Weight must be a number between 0 and 1000 kg." };
            }

            if (
                typeof set.reps !== "number" ||
                !Number.isInteger(set.reps) ||
                set.reps < 1 ||
                set.reps > 1000
            ) {
                return { error: "Reps must be a whole number between 1 and 1000." };
            }

            const isWarmup = set.isWarmup === undefined ? false : set.isWarmup;

            if (typeof isWarmup !== "boolean") {
                return { error: "isWarmup must be true or false." };
            }

            cleanedSets.push({
                weightKg,
                reps: set.reps,
                isWarmup
            });
        }

        cleanedExercises.push({
            name: exerciseName,
            sets: cleanedSets
        });
    }

    return { exercises: cleanedExercises };
}

// Shared by create and update.
function validateWorkoutDetails(body) {
    const {
        title,
        focus,
        notes,
        exercises
    } = body || {};

    if (typeof title !== "string" || !title.trim()) {
        return { error: "Workout title is required." };
    }

    const cleanTitle = title.trim();

    if (cleanTitle.length > 100) {
        return { error: "Workout title cannot exceed 100 characters." };
    }

    if (typeof focus !== "string" || !ALLOWED_FOCUSES.includes(focus)) {
        return { error: "Focus must be push, pull, legs or other." };
    }

    let cleanNotes = "";

    if (notes !== undefined && notes !== null) {
        if (typeof notes !== "string") {
            return { error: "Notes must be text." };
        }

        cleanNotes = notes;

        if (cleanNotes.length > 2000) {
            return { error: "Notes cannot exceed 2000 characters." };
        }
    }

    const exerciseResult = validateExercises(exercises);

    if (exerciseResult.error) {
        return { error: exerciseResult.error };
    }

    return {
        title: cleanTitle,
        focus,
        notes: cleanNotes,
        exercises: exerciseResult.exercises
    };
}

// POST /api/workouts
const createWorkout = async (req, res) => {
    try {
        const detailsResult = validateWorkoutDetails(req.body);

        if (detailsResult.error) {
            return res.status(400).json({
                success: false,
                message: detailsResult.error
            });
        }

        const { startedAt } = req.body || {};

        if (!startedAt) {
            return res.status(400).json({
                success: false,
                message: "Workout start time is required."
            });
        }

        const startedDate = new Date(startedAt);

        if (Number.isNaN(startedDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Workout start time is not a valid date."
            });
        }

        // The server owns the finish time and calculates duration.
        const completedDate = new Date();
        const durationSeconds = Math.round(
            (completedDate.getTime() - startedDate.getTime()) / 1000
        );

        if (durationSeconds < 0) {
            return res.status(400).json({
                success: false,
                message: "Workout start time cannot be in the future."
            });
        }

        if (durationSeconds > MAX_WORKOUT_DURATION_SECONDS) {
            return res.status(400).json({
                success: false,
                message: "Workout duration cannot exceed 24 hours."
            });
        }

        const workout = await Workout.create({
            user: req.user._id,
            title: detailsResult.title,
            focus: detailsResult.focus,
            notes: detailsResult.notes,
            startedAt: startedDate,
            completedAt: completedDate,
            durationSeconds,
            exercises: detailsResult.exercises
        });

        res.status(201).json({
            success: true,
            message: "Workout saved successfully.",
            workout
        });
    } catch (error) {
        console.error("Create Workout Error:", error);

        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0];

            return res.status(400).json({
                success: false,
                message: firstError ? firstError.message : "Invalid workout data."
            });
        }

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// GET /api/workouts
const getWorkouts = async (req, res) => {
    try {
        const { limit, focus } = req.query;

        let parsedLimit = 20;

        if (limit !== undefined) {
            if (typeof limit !== "string" || !/^\d+$/.test(limit)) {
                return res.status(400).json({
                    success: false,
                    message: "Limit must be a whole number between 1 and 50."
                });
            }

            parsedLimit = Number(limit);

            if (parsedLimit < 1 || parsedLimit > 50) {
                return res.status(400).json({
                    success: false,
                    message: "Limit must be between 1 and 50."
                });
            }
        }

        const filter = {
            user: req.user._id
        };

        if (focus !== undefined) {
            if (typeof focus !== "string" || !ALLOWED_FOCUSES.includes(focus)) {
                return res.status(400).json({
                    success: false,
                    message: "Focus must be push, pull, legs or other."
                });
            }

            filter.focus = focus;
        }

        const workouts = await Workout.find(filter)
            .sort({ completedAt: -1, _id: -1 })
            .limit(parsedLimit);

        res.status(200).json({
            success: true,
            workouts
        });
    } catch (error) {
        console.error("Get Workouts Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// GET /api/workouts/:id
const getWorkoutById = async (req, res) => {
    try {
        const workoutId = req.params.id;

        if (!mongoose.isValidObjectId(workoutId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid workout ID."
            });
        }

        // Include the user in the query so one user cannot read another user's workout.
        const workout = await Workout.findOne({
            _id: workoutId,
            user: req.user._id
        });

        if (!workout) {
            return res.status(404).json({
                success: false,
                message: "Workout not found."
            });
        }

        res.status(200).json({
            success: true,
            workout
        });
    } catch (error) {
        console.error("Get Workout Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// PUT /api/workouts/:id
const updateWorkout = async (req, res) => {
    try {
        const workoutId = req.params.id;

        if (!mongoose.isValidObjectId(workoutId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid workout ID."
            });
        }

        const detailsResult = validateWorkoutDetails(req.body);

        if (detailsResult.error) {
            return res.status(400).json({
                success: false,
                message: detailsResult.error
            });
        }

        // Include the user in the query so one user cannot edit another user's workout.
        const workout = await Workout.findOneAndUpdate(
            {
                _id: workoutId,
                user: req.user._id
            },
            {
                $set: {
                    title: detailsResult.title,
                    focus: detailsResult.focus,
                    notes: detailsResult.notes,
                    exercises: detailsResult.exercises
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!workout) {
            return res.status(404).json({
                success: false,
                message: "Workout not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Workout updated successfully.",
            workout
        });
    } catch (error) {
        console.error("Update Workout Error:", error);

        if (error.name === "ValidationError") {
            const firstError = Object.values(error.errors)[0];

            return res.status(400).json({
                success: false,
                message: firstError ? firstError.message : "Invalid workout data."
            });
        }

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// DELETE /api/workouts/:id
const deleteWorkout = async (req, res) => {
    try {
        const workoutId = req.params.id;

        if (!mongoose.isValidObjectId(workoutId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid workout ID."
            });
        }

        // Include the user in the query so one user cannot delete another user's workout.
        const workout = await Workout.findOneAndDelete({
            _id: workoutId,
            user: req.user._id
        });

        if (!workout) {
            return res.status(404).json({
                success: false,
                message: "Workout not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Workout deleted successfully."
        });
    } catch (error) {
        console.error("Delete Workout Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

module.exports = {
    createWorkout,
    getWorkouts,
    getWorkoutById,
    updateWorkout,
    deleteWorkout
};
