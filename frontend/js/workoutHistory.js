(function () {
    const WORKOUTS_API_URL = "http://localhost:5000/api/workouts";
    const HISTORY_LIMIT = 50;

    const FOCUS_LABELS = {
        push: "Push",
        pull: "Pull",
        legs: "Legs",
        other: "Other"
    };

    function redirectToLogin() {
        localStorage.removeItem("token");
        window.location.href = "/frontend/html/login.html";
    }

    const token = localStorage.getItem("token");

    if (!token) {
        redirectToLogin();
        return;
    }

    const historyMessage = document.getElementById("historyMessage");
    const historyCount = document.getElementById("historyCount");
    const historyLoading = document.getElementById("historyLoading");
    const historyError = document.getElementById("historyError");
    const historyErrorText = document.getElementById("historyErrorText");
    const historyEmpty = document.getElementById("historyEmpty");
    const historyList = document.getElementById("historyList");
    const refreshHistoryBtn = document.getElementById("refreshHistoryBtn");
    const retryHistoryBtn = document.getElementById("retryHistoryBtn");
    const historyTemplate = document.getElementById("historyTemplate");

    function showMessage(text, type) {
        historyMessage.textContent = text;
        historyMessage.className = "history-message " + type;
        historyMessage.hidden = false;
    }

    function hideMessage() {
        historyMessage.textContent = "";
        historyMessage.hidden = true;
    }

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown date";
        }

        return date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatDuration(totalSeconds) {
        const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));

        if (seconds < 60) {
            return seconds + "s";
        }

        const totalMinutes = Math.floor(seconds / 60);

        if (totalMinutes < 60) {
            return totalMinutes + "m";
        }

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        return minutes > 0 ? hours + "h " + minutes + "m" : hours + "h";
    }

    function formatWeight(weightKg) {
        const weight = Number(weightKg) || 0;

        if (Number.isInteger(weight)) {
            return String(weight);
        }

        return String(Number(weight.toFixed(2)));
    }

    function formatSet(set) {
        const weightKg = Number(set.weightKg) || 0;
        const weightText = weightKg > 0 ? formatWeight(weightKg) + " kg" : "BW";
        const setText = weightText + " x " + set.reps;

        return set.isWarmup ? "W - " + setText : setText;
    }

    function updateHistoryCount(count) {
        if (count === 0) {
            historyCount.textContent = "No saved workouts";
        } else if (count === 1) {
            historyCount.textContent = "1 saved workout";
        } else {
            historyCount.textContent = count + " saved workouts";
        }
    }

    function createExerciseElement(exercise) {
        const exerciseElement = document.createElement("div");
        exerciseElement.className = "history-exercise";

        const nameElement = document.createElement("div");
        nameElement.className = "history-exercise-name";
        nameElement.textContent = exercise.name || "Exercise";
        exerciseElement.appendChild(nameElement);

        const setsElement = document.createElement("div");
        setsElement.className = "history-sets";

        const sets = Array.isArray(exercise.sets) ? exercise.sets : [];

        sets.forEach((set) => {
            const setPill = document.createElement("span");
            setPill.className = "history-set-pill";

            if (set.isWarmup) {
                setPill.classList.add("warmup");
            }

            setPill.textContent = formatSet(set);
            setsElement.appendChild(setPill);
        });

        exerciseElement.appendChild(setsElement);

        return exerciseElement;
    }

    function deleteWorkout(workout, card, deleteButton) {
        const workoutId = workout._id;

        if (!workoutId) {
            showMessage("This workout cannot be deleted because its ID is missing.", "error");
            return;
        }

        const confirmed = confirm(
            'Delete "' + (workout.title || "Workout") + '"? This cannot be undone.'
        );

        if (!confirmed) {
            return;
        }

        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";
        hideMessage();

        fetch(WORKOUTS_API_URL + "/" + encodeURIComponent(workoutId), {
            method: "DELETE",
            headers: {
                "Authorization": "Bearer " + localStorage.getItem("token")
            }
        })
            .then(async (response) => {
                if (response.status === 401) {
                    alert("Your session has expired. Please log in again.");
                    redirectToLogin();
                    return;
                }

                let data = {};

                try {
                    data = await response.json();
                } catch (error) {
                    data = {};
                }

                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Could not delete workout.");
                }

                card.remove();

                const remaining = historyList.querySelectorAll(".history-card").length;
                updateHistoryCount(remaining);

                if (remaining === 0) {
                    historyEmpty.hidden = false;
                }

                showMessage("Workout deleted.", "success");
            })
            .catch((error) => {
                console.error("Delete workout error:", error);
                deleteButton.disabled = false;
                deleteButton.textContent = "Delete";
                showMessage(error.message || "Could not delete workout.", "error");
            });
    }

    function createHistoryCard(workout) {
        const fragment = historyTemplate.content.cloneNode(true);
        const card = fragment.querySelector(".history-card");
        const titleElement = card.querySelector(".history-title");
        const focusElement = card.querySelector(".history-focus");
        const dateElement = card.querySelector(".history-date");
        const durationElement = card.querySelector(".history-duration");
        const statsElement = card.querySelector(".history-stats");
        const notesElement = card.querySelector(".history-notes");
        const exercisesElement = card.querySelector(".history-exercises");
        const deleteButton = card.querySelector(".history-delete-btn");

        card.dataset.workoutId = workout._id || "";
        titleElement.textContent = workout.title || "Workout";

        const focus = workout.focus || "other";
        focusElement.textContent = FOCUS_LABELS[focus] || "Other";
        focusElement.dataset.focus = focus;

        dateElement.textContent = formatDate(workout.completedAt);
        durationElement.textContent = formatDuration(workout.durationSeconds);

        const exercises = Array.isArray(workout.exercises) ? workout.exercises : [];
        let totalSets = 0;

        exercises.forEach((exercise) => {
            const sets = Array.isArray(exercise.sets) ? exercise.sets : [];
            totalSets += sets.length;
            exercisesElement.appendChild(createExerciseElement(exercise));
        });

        statsElement.textContent =
            exercises.length + (exercises.length === 1 ? " exercise" : " exercises") +
            " - " +
            totalSets + (totalSets === 1 ? " set" : " sets");

        if (typeof workout.notes === "string" && workout.notes.trim()) {
            notesElement.textContent = workout.notes;
            notesElement.hidden = false;
        }

        deleteButton.addEventListener("click", () => {
            deleteWorkout(workout, card, deleteButton);
        });

        return card;
    }

    function renderHistory(workouts) {
        historyList.replaceChildren();
        historyEmpty.hidden = true;
        updateHistoryCount(workouts.length);

        if (workouts.length === 0) {
            historyEmpty.hidden = false;
            return;
        }

        workouts.forEach((workout) => {
            historyList.appendChild(createHistoryCard(workout));
        });
    }

    async function loadHistory() {
        historyLoading.hidden = false;
        historyError.hidden = true;
        historyEmpty.hidden = true;
        historyList.replaceChildren();
        historyCount.textContent = "Loading workouts...";
        refreshHistoryBtn.disabled = true;
        hideMessage();

        try {
            const response = await fetch(WORKOUTS_API_URL + "?limit=" + HISTORY_LIMIT, {
                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            });

            if (response.status === 401) {
                alert("Your session has expired. Please log in again.");
                redirectToLogin();
                return;
            }

            let data = {};

            try {
                data = await response.json();
            } catch (error) {
                data = {};
            }

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Could not load workout history.");
            }

            const workouts = Array.isArray(data.workouts) ? data.workouts : [];
            renderHistory(workouts);
        } catch (error) {
            console.error("Load workout history error:", error);
            historyCount.textContent = "Could not load history";
            historyErrorText.textContent = error.message || "Could not load workout history.";
            historyError.hidden = false;
        } finally {
            historyLoading.hidden = true;
            refreshHistoryBtn.disabled = false;
        }
    }

    refreshHistoryBtn.addEventListener("click", loadHistory);
    retryHistoryBtn.addEventListener("click", loadHistory);

    loadHistory();
})();
