const WORKOUTS_API_URL = "http://localhost:5000/api/workouts";

const FOCUS_CONFIG = {
    push: {
        title: "Push Day",
        subtitle: "Chest, shoulders and triceps",
        suggestions: [
            "Bench Press (Barbell)",
            "Bench Press (Dumbbell)",
            "Overhead Press (Dumbbell)",
            "Incline Dumbbell Press",
            "Tricep Pushdowns"
        ]
    },
    pull: {
        title: "Pull Day",
        subtitle: "Back and biceps",
        suggestions: [
            "Deadlift (Barbell)",
            "Lat Pulldown",
            "Seated Cable Row",
            "Pull-Up",
            "Barbell Curl"
        ]
    },
    legs: {
        title: "Leg Day",
        subtitle: "Quads, hamstrings and calves",
        suggestions: [
            "Squat (Barbell)",
            "Leg Press",
            "Romanian Deadlift",
            "Leg Curl",
            "Calf Raise"
        ]
    },
    other: {
        title: "Workout",
        subtitle: "Core, cardio or a custom session",
        suggestions: []
    }
};

const token = localStorage.getItem("token");

if (!token) {
    window.location.href = "/frontend/html/login.html";
}

const form = document.getElementById("workoutForm");
const titleInput = document.getElementById("workoutTitle");
const focusSelect = document.getElementById("workoutFocus");
const notesInput = document.getElementById("workoutNotes");
const exerciseList = document.getElementById("exerciseList");
const exerciseSuggestions = document.getElementById("exerciseSuggestions");
const addExerciseBtn = document.getElementById("addExerciseBtn");
const saveWorkoutBtn = document.getElementById("saveWorkoutBtn");
const formMessage = document.getElementById("formMessage");
const focusHeading = document.getElementById("focusHeading");
const focusSubtitle = document.getElementById("focusSubtitle");
const workoutTimer = document.getElementById("workoutTimer");
const exerciseTemplate = document.getElementById("exerciseTemplate");
const setTemplate = document.getElementById("setTemplate");

let startedAt = Date.now();
let previousDefaultTitle = "";

function formatDuration(totalSeconds) {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return minutes + ":" + String(remainingSeconds).padStart(2, "0");
}

function updateTimer() {
    const elapsedSeconds = (Date.now() - startedAt) / 1000;
    workoutTimer.textContent = formatDuration(elapsedSeconds);
}

function getInitialFocus() {
    const params = new URLSearchParams(window.location.search);
    const requestedFocus = params.get("focus");

    if (requestedFocus && FOCUS_CONFIG[requestedFocus]) {
        return requestedFocus;
    }

    return "push";
}

function applyFocus(focus, updateTitle) {
    const config = FOCUS_CONFIG[focus];

    if (!config) {
        return;
    }

    focusHeading.textContent = config.title;
    focusSubtitle.textContent = config.subtitle;

    if (updateTitle && (!titleInput.value.trim() || titleInput.value === previousDefaultTitle)) {
        titleInput.value = config.title;
    }

    previousDefaultTitle = config.title;

    exerciseSuggestions.replaceChildren();

    config.suggestions.forEach((exerciseName) => {
        const option = document.createElement("option");
        option.value = exerciseName;
        exerciseSuggestions.appendChild(option);
    });
}

function showMessage(text, type) {
    formMessage.textContent = text;
    formMessage.className = "message " + type;
    formMessage.hidden = false;
}

function hideMessage() {
    formMessage.textContent = "";
    formMessage.hidden = true;
}

function clearInvalidFields() {
    form.querySelectorAll(".invalid").forEach((element) => {
        element.classList.remove("invalid");
    });
}

function markInvalidField(element) {
    if (!element) {
        return;
    }

    element.classList.add("invalid");
    element.focus();
}

function updateSetNumbers(card) {
    const rows = card.querySelectorAll(".set-row");

    rows.forEach((row, index) => {
        row.querySelector(".set-number").textContent = index + 1;
    });
}

function updateSetControls(card) {
    const rows = card.querySelectorAll(".set-row");
    const removeButtons = card.querySelectorAll(".remove-set-btn");

    removeButtons.forEach((button) => {
        button.disabled = rows.length <= 1;
    });
}

function updateExerciseControls() {
    const cards = exerciseList.querySelectorAll(".exercise-card");
    const removeButtons = exerciseList.querySelectorAll(".remove-exercise-btn");

    removeButtons.forEach((button) => {
        button.disabled = cards.length <= 1;
    });
}

function addSet(card) {
    const setBody = card.querySelector(".set-body");
    setBody.appendChild(setTemplate.content.cloneNode(true));

    updateSetNumbers(card);
    updateSetControls(card);
}

function addExercise(name) {
    exerciseList.appendChild(exerciseTemplate.content.cloneNode(true));

    const card = exerciseList.lastElementChild;
    const nameInput = card.querySelector(".exercise-name");

    if (name) {
        nameInput.value = name;
    }

    addSet(card);
    updateExerciseControls();

    return card;
}

function collectWorkout() {
    clearInvalidFields();

    const title = titleInput.value.trim();

    if (!title) {
        return {
            error: "Please enter a workout title.",
            element: titleInput
        };
    }

    if (title.length > 100) {
        return {
            error: "Workout title cannot exceed 100 characters.",
            element: titleInput
        };
    }

    const focus = focusSelect.value;

    if (!FOCUS_CONFIG[focus]) {
        return {
            error: "Please choose a valid workout focus.",
            element: focusSelect
        };
    }

    const notes = notesInput.value;

    if (notes.length > 2000) {
        return {
            error: "Notes cannot exceed 2000 characters.",
            element: notesInput
        };
    }

    const cards = exerciseList.querySelectorAll(".exercise-card");

    if (cards.length === 0) {
        return {
            error: "Add at least one exercise."
        };
    }

    const exercises = [];

    for (const card of cards) {
        const nameInput = card.querySelector(".exercise-name");
        const exerciseName = nameInput.value.trim();

        if (!exerciseName) {
            return {
                error: "Every exercise needs a name.",
                element: nameInput
            };
        }

        if (exerciseName.length > 100) {
            return {
                error: "Exercise names cannot exceed 100 characters.",
                element: nameInput
            };
        }

        const rows = card.querySelectorAll(".set-row");

        if (rows.length === 0) {
            return {
                error: "Every exercise needs at least one set."
            };
        }

        const sets = [];

        for (const row of rows) {
            const weightInput = row.querySelector(".set-weight");
            const repsInput = row.querySelector(".set-reps");
            const warmupInput = row.querySelector(".set-warmup");

            const weightText = weightInput.value.trim();
            const weightKg = weightText === "" ? 0 : Number(weightText);

            if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 1000) {
                return {
                    error: "Weight must be a number between 0 and 1000 kg.",
                    element: weightInput
                };
            }

            const repsText = repsInput.value.trim();
            const reps = Number(repsText);

            if (
                repsText === "" ||
                !Number.isInteger(reps) ||
                reps < 1 ||
                reps > 1000
            ) {
                return {
                    error: "Reps must be a whole number between 1 and 1000.",
                    element: repsInput
                };
            }

            sets.push({
                weightKg,
                reps,
                isWarmup: warmupInput.checked
            });
        }

        exercises.push({
            name: exerciseName,
            sets
        });
    }

    return {
        workout: {
            title,
            focus,
            notes,
            startedAt: new Date(startedAt).toISOString(),
            exercises
        }
    };
}

function setSaving(isSaving) {
    saveWorkoutBtn.disabled = isSaving;
    saveWorkoutBtn.textContent = isSaving ? "Saving..." : "Save Workout";
    window.location.href = "http://127.0.0.1:3000/frontend/html/Workout/workoutPage.html"
}

function resetFormForNewWorkout() {
    const currentFocus = focusSelect.value;

    titleInput.value = "";
    notesInput.value = "";
    exerciseList.replaceChildren();

    focusSelect.value = currentFocus;
    applyFocus(currentFocus, true);
    addExercise();

    startedAt = Date.now();
    updateTimer();
}

focusSelect.addEventListener("change", () => {
    applyFocus(focusSelect.value, true);
});

addExerciseBtn.addEventListener("click", () => {
    const card = addExercise();
    card.querySelector(".exercise-name").focus();
});

exerciseList.addEventListener("click", (event) => {
    const card = event.target.closest(".exercise-card");

    if (!card) {
        return;
    }

    if (event.target.closest(".add-set-btn")) {
        addSet(card);
        return;
    }

    if (event.target.closest(".remove-set-btn")) {
        const rows = card.querySelectorAll(".set-row");

        if (rows.length <= 1) {
            return;
        }

        event.target.closest(".set-row").remove();
        updateSetNumbers(card);
        updateSetControls(card);
        return;
    }

    if (event.target.closest(".remove-exercise-btn")) {
        const cards = exerciseList.querySelectorAll(".exercise-card");

        if (cards.length <= 1) {
            return;
        }

        card.remove();
        updateExerciseControls();
    }
});

form.addEventListener("input", (event) => {
    event.target.classList.remove("invalid");
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideMessage();

    if (!localStorage.getItem("token")) {
        window.location.href = "/frontend/html/login.html";
        return;
    }

    const result = collectWorkout();

    if (result.error) {
        showMessage(result.error, "error");
        markInvalidField(result.element);
        return;
    }

    setSaving(true);

    try {
        const response = await fetch(WORKOUTS_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify(result.workout)
        });

        let data = {};

        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (response.status === 401) {
            localStorage.removeItem("token");
            alert("Your session has expired. Please log in again.");
            window.location.href = "/frontend/html/login.html";
            return;
        }

        if (!response.ok || !data.success) {
            showMessage(data.message || "Could not save workout.", "error");
            return;
        }

        resetFormForNewWorkout();
        showMessage("Workout saved successfully.", "success");
    } catch (error) {
        console.error("Save workout error:", error);
        showMessage("Could not reach the server. Please try again.", "error");
    } finally {
        setSaving(false);
    }
});

function init() {
    const initialFocus = getInitialFocus();

    focusSelect.value = initialFocus;
    applyFocus(initialFocus, true);
    addExercise();

    updateTimer();
    setInterval(updateTimer, 1000);
}

init();
