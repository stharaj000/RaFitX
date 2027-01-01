const mongoose = require("mongoose");

const workoutSetSchema = new mongoose.Schema(
    {
        weightKg: {
            type: Number,
            default: 0,
            min: 0,
            max: 1000
        },

        reps: {
            type: Number,
            required: true,
            min: 1,
            max: 1000,
            validate: {
                validator: Number.isInteger,
                message: "Reps must be a whole number."
            }
        },

        isWarmup: {
            type: Boolean,
            default: false
        }
    },
    {
        _id: false
    }
);

const workoutExerciseSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        sets: {
            type: [workoutSetSchema],
            required: true,
            validate: {
                validator: (sets) => sets.length > 0 && sets.length <= 20,
                message: "An exercise must have between 1 and 20 sets."
            }
        }
    },
    {
        _id: false
    }
);

const workoutSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        focus: {
            type: String,
            required: true,
            enum: ["push", "pull", "legs", "other"]
        },

        notes: {
            type: String,
            default: "",
            maxlength: 2000
        },

        startedAt: {
            type: Date,
            required: true
        },

        completedAt: {
            type: Date,
            default: Date.now
        },

        durationSeconds: {
            type: Number,
            required: true,
            min: 0,
            max: 86400
        },

        exercises: {
            type: [workoutExerciseSchema],
            required: true,
            validate: {
                validator: (exercises) => exercises.length > 0 && exercises.length <= 50,
                message: "A workout must have between 1 and 50 exercises."
            }
        }
    },
    {
        timestamps: true
    }
);

// Speeds up the main query: newest workouts for one user.
workoutSchema.index({ user: 1, completedAt: -1 });

module.exports = mongoose.model("Workout", workoutSchema);
