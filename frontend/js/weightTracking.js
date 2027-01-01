(function () {
    const WEIGHTS_API_URL = "http://localhost:5000/api/weights";
    const PROFILE_API_URL = "http://localhost:5000/api/onboarding/profile";
    const MIN_WEIGHT_KG = 30;
    const MAX_WEIGHT_KG = 300;

    function redirectToLogin() {
        localStorage.removeItem("token");
        window.location.href = "/frontend/html/login.html";
    }

    const token = localStorage.getItem("token");

    if (!token) {
        redirectToLogin();
        return;
    }

    // Page state
    const state = {
        entries: [],
        profile: null,
        editingId: null
    };

    // DOM references
    const weightMessage = document.getElementById("weightMessage");
    const refreshWeightBtn = document.getElementById("refreshWeightBtn");

    const currentWeightValue = document.getElementById("currentWeightValue");
    const currentWeightSub = document.getElementById("currentWeightSub");
    const previousWeightValue = document.getElementById("previousWeightValue");
    const previousWeightSub = document.getElementById("previousWeightSub");
    const totalChangeValue = document.getElementById("totalChangeValue");
    const totalChangeSub = document.getElementById("totalChangeSub");
    const latestDateValue = document.getElementById("latestDateValue");
    const latestDateSub = document.getElementById("latestDateSub");

    const form = document.getElementById("weightForm");
    const formTitle = document.getElementById("formTitle");
    const weightInput = document.getElementById("weightInput");
    const dateInput = document.getElementById("dateInput");
    const submitWeightBtn = document.getElementById("submitWeightBtn");
    const cancelEditBtn = document.getElementById("cancelEditBtn");

    const chartSummary = document.getElementById("chartSummary");
    const chartEmpty = document.getElementById("chartEmpty");
    const chartWrap = document.getElementById("chartWrap");
    const weightChart = document.getElementById("weightChart");

    const goalUnavailable = document.getElementById("goalUnavailable");
    const goalContent = document.getElementById("goalContent");
    const goalCurrentValue = document.getElementById("goalCurrentValue");
    const goalWeightValue = document.getElementById("goalWeightValue");
    const goalRemainingLabel = document.getElementById("goalRemainingLabel");
    const goalRemainingValue = document.getElementById("goalRemainingValue");
    const goalProgressWrap = document.getElementById("goalProgressWrap");
    const goalProgressBar = document.getElementById("goalProgressBar");
    const goalProgressText = document.getElementById("goalProgressText");
    const goalProgressNote = document.getElementById("goalProgressNote");
    const goalNote = document.getElementById("goalNote");

    const historyCount = document.getElementById("historyCount");
    const historyLoading = document.getElementById("historyLoading");
    const historyError = document.getElementById("historyError");
    const historyErrorText = document.getElementById("historyErrorText");
    const retryHistoryBtn = document.getElementById("retryHistoryBtn");
    const historyEmpty = document.getElementById("historyEmpty");
    const historyList = document.getElementById("historyList");
    const historyTemplate = document.getElementById("historyTemplate");

    function showMessage(text, type) {
        weightMessage.textContent = text;
        weightMessage.className = "weight-message " + type;
        weightMessage.hidden = false;
    }

    function hideMessage() {
        weightMessage.textContent = "";
        weightMessage.hidden = true;
    }

    function getTodayInputValue() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
    }

    function formatWeight(weightKg) {
        const value = Number(weightKg);

        if (!Number.isFinite(value)) {
            return "—";
        }

        return String(Number(value.toFixed(2)));
    }

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown date";
        }

        // Entries are saved as date-only values (UTC midnight), so format in UTC
        // to avoid showing the previous day in some timezones.
        return date.toLocaleDateString(undefined, {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatShortDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleDateString(undefined, {
            timeZone: "UTC",
            month: "short",
            day: "numeric"
        });
    }

    function toDateInputValue(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toISOString().slice(0, 10);
    }

    async function requestJson(url, options) {
        const headers = {
            "Authorization": "Bearer " + localStorage.getItem("token")
        };

        if (options && options.body) {
            headers["Content-Type"] = "application/json";
        }

        const response = await fetch(url, {
            method: (options && options.method) || "GET",
            headers,
            body: options && options.body ? options.body : undefined
        });

        if (response.status === 401) {
            alert("Your session has expired. Please log in again.");
            redirectToLogin();

            const authError = new Error("Session expired.");
            authError.isAuthError = true;
            throw authError;
        }

        let data = {};

        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (!response.ok || !data.success) {
            const requestError = new Error(data.message || "Request failed.");
            requestError.status = response.status;
            throw requestError;
        }

        return data;
    }

    async function loadProfile() {
        try {
            const data = await requestJson(PROFILE_API_URL, { method: "GET" });
            return data.profile || null;
        } catch (error) {
            // A missing onboarding profile is expected for some users.
            if (error.status === 404) {
                return null;
            }

            throw error;
        }
    }

    // ---------- Rendering ----------

    function getOnboardingWeight() {
        if (!state.profile) {
            return null;
        }

        const weight = Number(state.profile.currentWeight);
        return Number.isFinite(weight) ? weight : null;
    }

    function renderOverview() {
        const entries = state.entries;
        const onboardingWeight = getOnboardingWeight();

        if (entries.length === 0) {
            if (onboardingWeight !== null) {
                // Before any entries exist, both values default to the weight
                // the user selected during onboarding.
                currentWeightValue.textContent = formatWeight(onboardingWeight) + " kg";
                currentWeightSub.textContent = "From onboarding";
                previousWeightValue.textContent = formatWeight(onboardingWeight) + " kg";
                previousWeightSub.textContent = "Default starting weight";
            } else {
                currentWeightValue.textContent = "—";
                currentWeightSub.textContent = "No entries yet";
                previousWeightValue.textContent = "—";
                previousWeightSub.textContent = "No previous entry";
            }

            totalChangeValue.textContent = "—";
            totalChangeSub.textContent = "Needs at least two entries";
            latestDateValue.textContent = "—";
            latestDateSub.textContent = "No entries yet";
            return;
        }

        const latest = entries[0];
        const previous = entries.length >= 2 ? entries[1] : null;
        const earliest = entries[entries.length - 1];

        currentWeightValue.textContent = formatWeight(latest.weightKg) + " kg";
        currentWeightSub.textContent = "Recorded " + formatDate(latest.recordedAt);

        if (previous) {
            previousWeightValue.textContent = formatWeight(previous.weightKg) + " kg";
            previousWeightSub.textContent = "Recorded " + formatDate(previous.recordedAt);
        } else if (onboardingWeight !== null) {
            previousWeightValue.textContent = formatWeight(onboardingWeight) + " kg";
            previousWeightSub.textContent = "From onboarding";
        } else {
            previousWeightValue.textContent = "—";
            previousWeightSub.textContent = "Add another entry to compare";
        }

        if (entries.length >= 2) {
            const change = Number(latest.weightKg) - Number(earliest.weightKg);
            const sign = change > 0 ? "+" : "";

            totalChangeValue.textContent = sign + formatWeight(change) + " kg";

            if (change < 0) {
                totalChangeSub.textContent = "Down since first entry";
            } else if (change > 0) {
                totalChangeSub.textContent = "Up since first entry";
            } else {
                totalChangeSub.textContent = "No change since first entry";
            }
        } else {
            totalChangeValue.textContent = "—";
            totalChangeSub.textContent = "Needs at least two entries";
        }

        latestDateValue.textContent = formatDate(latest.recordedAt);
        latestDateSub.textContent = formatWeight(latest.weightKg) + " kg";
    }

    function updateHistoryCount(count) {
        if (count === 0) {
            historyCount.textContent = "No saved entries";
        } else if (count === 1) {
            historyCount.textContent = "1 saved entry";
        } else {
            historyCount.textContent = count + " saved entries";
        }
    }

    function createEntryCard(entry) {
        const fragment = historyTemplate.content.cloneNode(true);
        const card = fragment.querySelector(".entry-card");
        const weightElement = card.querySelector(".entry-weight");
        const dateElement = card.querySelector(".entry-date");
        const editButton = card.querySelector(".entry-edit-btn");
        const deleteButton = card.querySelector(".entry-delete-btn");

        card.dataset.entryId = entry._id || "";

        if (entry._id === state.editingId) {
            card.classList.add("editing");
        }

        weightElement.textContent = formatWeight(entry.weightKg) + " kg";
        dateElement.textContent = "Recorded " + formatDate(entry.recordedAt);

        editButton.addEventListener("click", () => {
            startEdit(entry);
        });

        deleteButton.addEventListener("click", () => {
            deleteEntry(entry, deleteButton);
        });

        return card;
    }

    function renderHistory() {
        historyLoading.hidden = true;
        historyError.hidden = true;
        historyList.replaceChildren();
        updateHistoryCount(state.entries.length);

        if (state.entries.length === 0) {
            historyEmpty.hidden = false;
            return;
        }

        historyEmpty.hidden = true;

        state.entries.forEach((entry) => {
            historyList.appendChild(createEntryCard(entry));
        });
    }

    function createSvgElement(tagName, attributes) {
        const svgNS = "http://www.w3.org/2000/svg";
        const element = document.createElementNS(svgNS, tagName);

        Object.keys(attributes || {}).forEach((name) => {
            element.setAttribute(name, attributes[name]);
        });

        return element;
    }

    function renderChart() {
        const entries = state.entries
            .slice()
            .sort((a, b) => {
                const dateDiff = new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime();

                if (dateDiff !== 0) {
                    return dateDiff;
                }

                return String(a._id).localeCompare(String(b._id));
            });

        weightChart.replaceChildren();

        if (entries.length === 0) {
            chartWrap.hidden = true;
            chartEmpty.hidden = false;
            chartSummary.textContent = "No weight entries yet";
            return;
        }

        chartEmpty.hidden = true;
        chartWrap.hidden = false;

        if (entries.length === 1) {
            chartSummary.textContent = "1 entry - add another to see a trend";
        } else {
            chartSummary.textContent = entries.length + " entries over time";
        }

        const width = 720;
        const height = 280;
        const padding = { top: 24, right: 24, bottom: 44, left: 54 };
        const plotWidth = width - padding.left - padding.right;
        const plotHeight = height - padding.top - padding.bottom;

        const weights = entries.map((entry) => Number(entry.weightKg));
        let minWeight = Math.min.apply(null, weights);
        let maxWeight = Math.max.apply(null, weights);

        if (maxWeight - minWeight < 1) {
            const middle = (minWeight + maxWeight) / 2;
            minWeight = middle - 2;
            maxWeight = middle + 2;
        } else {
            const weightPadding = (maxWeight - minWeight) * 0.15;
            minWeight -= weightPadding;
            maxWeight += weightPadding;
        }

        const times = entries.map((entry) => new Date(entry.recordedAt).getTime());
        const minTime = Math.min.apply(null, times);
        const maxTime = Math.max.apply(null, times);

        function xFor(index) {
            if (entries.length === 1) {
                return padding.left + plotWidth / 2;
            }

            if (maxTime === minTime) {
                return padding.left + (plotWidth * index) / (entries.length - 1);
            }

            return padding.left + ((times[index] - minTime) / (maxTime - minTime)) * plotWidth;
        }

        function yFor(weight) {
            return padding.top + (1 - (weight - minWeight) / (maxWeight - minWeight)) * plotHeight;
        }

        const svg = createSvgElement("svg", {
            viewBox: "0 0 " + width + " " + height,
            role: "img",
            "aria-label": "Weight progress chart from " + formatWeight(weights[0]) + " kg to " +
                formatWeight(weights[weights.length - 1]) + " kg"
        });

        const defs = createSvgElement("defs");
        const gradient = createSvgElement("linearGradient", {
            id: "weightChartArea",
            x1: "0",
            y1: "0",
            x2: "0",
            y2: "1"
        });
        gradient.appendChild(createSvgElement("stop", {
            offset: "0%",
            class: "chart-area-stop-top"
        }));
        gradient.appendChild(createSvgElement("stop", {
            offset: "100%",
            class: "chart-area-stop-bottom"
        }));
        defs.appendChild(gradient);
        svg.appendChild(defs);

        // Horizontal grid lines and Y-axis labels
        const tickCount = 4;

        for (let i = 0; i <= tickCount; i++) {
            const value = maxWeight - ((maxWeight - minWeight) * i) / tickCount;
            const y = yFor(value);

            svg.appendChild(createSvgElement("line", {
                x1: padding.left,
                y1: y,
                x2: width - padding.right,
                y2: y,
                class: "chart-grid"
            }));

            const label = createSvgElement("text", {
                x: padding.left - 10,
                y: y + 4,
                "text-anchor": "end",
                class: "chart-axis-label"
            });
            label.textContent = formatWeight(value);
            svg.appendChild(label);
        }

        const points = entries.map((entry, index) => ({
            x: xFor(index),
            y: yFor(Number(entry.weightKg)),
            entry
        }));

        const baseline = padding.top + plotHeight;

        if (points.length > 1) {
            // Soft area under the line
            let areaPoints = points[0].x + "," + baseline;

            points.forEach((point) => {
                areaPoints += " " + point.x + "," + point.y;
            });

            areaPoints += " " + points[points.length - 1].x + "," + baseline;

            svg.appendChild(createSvgElement("polygon", {
                points: areaPoints,
                class: "chart-area",
                fill: "url(#weightChartArea)"
            }));

            // Main line
            const linePoints = points
                .map((point) => point.x + "," + point.y)
                .join(" ");

            svg.appendChild(createSvgElement("polyline", {
                points: linePoints,
                class: "chart-line"
            }));
        }

        // Data points with hover tooltips
        points.forEach((point) => {
            const circle = createSvgElement("circle", {
                cx: point.x,
                cy: point.y,
                r: 4.5,
                class: "chart-dot"
            });

            const title = createSvgElement("title");
            title.textContent = formatWeight(point.entry.weightKg) + " kg on " +
                formatDate(point.entry.recordedAt);
            circle.appendChild(title);
            svg.appendChild(circle);
        });

        // X-axis date labels (first, middle and last dates)
        const labelIndexes = [];

        if (entries.length === 1) {
            labelIndexes.push(0);
        } else if (entries.length <= 4) {
            entries.forEach((entry, index) => labelIndexes.push(index));
        } else {
            const lastIndex = entries.length - 1;
            labelIndexes.push(0);
            labelIndexes.push(Math.round(lastIndex / 3));
            labelIndexes.push(Math.round((lastIndex * 2) / 3));
            labelIndexes.push(lastIndex);
        }

        const uniqueIndexes = Array.from(new Set(labelIndexes));

        uniqueIndexes.forEach((index) => {
            const x = points[index].x;
            const label = createSvgElement("text", {
                x: x,
                y: height - padding.bottom + 26,
                "text-anchor": "middle",
                class: "chart-axis-label"
            });
            label.textContent = formatShortDate(entries[index].recordedAt);
            svg.appendChild(label);
        });

        weightChart.appendChild(svg);
    }

    function renderGoal() {
        const profile = state.profile;

        if (!profile) {
            goalUnavailable.hidden = false;
            goalContent.hidden = true;
            return;
        }

        goalUnavailable.hidden = true;
        goalContent.hidden = false;

        const goalWeight = Number(profile.goalWeight);
        const startingWeight = Number(profile.currentWeight);
        const goalType = profile.goal || "";
        const latest = state.entries.length > 0 ? state.entries[0] : null;
        const hasEntries = Boolean(latest);

        // Until the user records an entry, use the onboarding weight as current.
        let currentWeight = hasEntries ? Number(latest.weightKg) : null;

        if (currentWeight === null && Number.isFinite(startingWeight)) {
            currentWeight = startingWeight;
        }

        goalCurrentValue.textContent = currentWeight === null
            ? "—"
            : formatWeight(currentWeight) + " kg";
        goalWeightValue.textContent = Number.isFinite(goalWeight)
            ? formatWeight(goalWeight) + " kg"
            : "—";

        // Remaining weight difference
        if (currentWeight === null || !Number.isFinite(goalWeight)) {
            goalRemainingLabel.textContent = "Remaining difference";
            goalRemainingValue.textContent = "—";
        } else {
            const difference = currentWeight - goalWeight;
            const absoluteDifference = formatWeight(Math.abs(difference)) + " kg";
            const isAtGoal = Math.abs(difference) < 0.05;

            if (goalType === "maintain_weight") {
                goalRemainingLabel.textContent = "Difference from goal";
                goalRemainingValue.textContent = isAtGoal ? "At goal" : absoluteDifference;
            } else if (isAtGoal) {
                goalRemainingLabel.textContent = "Status";
                goalRemainingValue.textContent = "Goal reached";
            } else if (difference > 0) {
                goalRemainingLabel.textContent = goalType === "weight_gain"
                    ? "Above goal by"
                    : "Remaining to lose";
                goalRemainingValue.textContent = absoluteDifference;
            } else {
                goalRemainingLabel.textContent = goalType === "weight_loss"
                    ? "Below goal by"
                    : "Remaining to gain";
                goalRemainingValue.textContent = absoluteDifference;
            }
        }

        // Progress toward goal - only shown when the calculation makes sense.
        goalProgressWrap.hidden = true;
        goalProgressBar.style.width = "0%";
        goalNote.textContent = "";

        if (currentWeight === null) {
            goalNote.textContent = "Add a weight entry to track progress toward your goal.";
            return;
        }

        if (goalType === "maintain_weight") {
            goalNote.textContent = "Your goal is to maintain your weight. Keep your entries close to your goal weight.";
            return;
        }

        const startToGoal = goalWeight - startingWeight;
        const currentChange = currentWeight - startingWeight;

        if (!Number.isFinite(startToGoal) || Math.abs(startToGoal) < 0.001) {
            goalNote.textContent = "Progress percentage is unavailable because your starting weight already matches your goal weight.";
            return;
        }

        if (
            (goalType === "weight_loss" && startToGoal >= 0) ||
            (goalType === "weight_gain" && startToGoal <= 0)
        ) {
            goalNote.textContent = "Progress percentage is unavailable because your goal weight does not match your selected goal direction.";
            return;
        }

        const rawPercent = (currentChange / startToGoal) * 100;
        const clampedPercent = Math.max(0, Math.min(100, rawPercent));

        goalProgressWrap.hidden = false;
        goalProgressBar.style.width = clampedPercent + "%";
        goalProgressText.textContent = Math.round(clampedPercent) + "%";
        goalProgressNote.textContent = goalType === "weight_loss"
            ? "Toward weight-loss goal"
            : "Toward weight-gain goal";

        if (!hasEntries) {
            goalNote.textContent = "Showing your onboarding weight. Add a weight entry to update your progress.";
        } else if (rawPercent >= 100) {
            goalNote.textContent = "You have reached your goal weight. Great work!";
        } else if (rawPercent < 0) {
            goalNote.textContent = "Your current weight has moved away from your goal. Keep going - every entry helps.";
        } else {
            goalNote.textContent = "Progress is based on your onboarding starting weight and goal weight.";
        }
    }

    function renderAll() {
        renderOverview();
        renderHistory();
        renderChart();
        renderGoal();
    }

    // ---------- Actions ----------

    function resetForm() {
        state.editingId = null;
        form.reset();
        dateInput.value = getTodayInputValue();
        weightInput.classList.remove("invalid");
        dateInput.classList.remove("invalid");
        formTitle.textContent = "Add Weight Entry";
        submitWeightBtn.textContent = "Add Entry";
        submitWeightBtn.disabled = false;
        cancelEditBtn.hidden = true;
        renderHistory();
    }

    function startEdit(entry) {
        state.editingId = entry._id;
        weightInput.value = formatWeight(entry.weightKg);
        dateInput.value = toDateInputValue(entry.recordedAt);
        weightInput.classList.remove("invalid");
        dateInput.classList.remove("invalid");
        formTitle.textContent = "Edit Weight Entry";
        submitWeightBtn.textContent = "Save Changes";
        cancelEditBtn.hidden = false;
        hideMessage();
        renderHistory();
        form.scrollIntoView({ behavior: "smooth", block: "center" });
        weightInput.focus();
    }

    async function deleteEntry(entry, deleteButton) {
        const confirmed = confirm(
            "Delete weight entry of " + formatWeight(entry.weightKg) + " kg from " +
            formatDate(entry.recordedAt) + "? This cannot be undone."
        );

        if (!confirmed) {
            return;
        }

        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";
        hideMessage();

        try {
            await requestJson(WEIGHTS_API_URL + "/" + encodeURIComponent(entry._id), {
                method: "DELETE"
            });

            if (state.editingId === entry._id) {
                resetForm();
            }

            await loadData({ showLoading: false });
            showMessage("Weight entry deleted.", "success");
        } catch (error) {
            console.error("Delete weight entry error:", error);

            if (error && error.isAuthError) {
                return;
            }

            deleteButton.disabled = false;
            deleteButton.textContent = "Delete";
            showMessage(error.message || "Could not delete weight entry.", "error");
        }
    }

    async function loadData(options) {
        const showLoading = !options || options.showLoading !== false;

        if (showLoading) {
            historyLoading.hidden = false;
            historyError.hidden = true;
            historyEmpty.hidden = true;
            historyList.replaceChildren();
            historyCount.textContent = "Loading entries...";
            refreshWeightBtn.disabled = true;
            hideMessage();
        }

        try {
            const entriesPromise = requestJson(WEIGHTS_API_URL, { method: "GET" });
            const profilePromise = loadProfile().catch((error) => {
                if (error && error.isAuthError) {
                    throw error;
                }

                console.error("Load onboarding profile error:", error);
                return null;
            });

            const results = await Promise.all([entriesPromise, profilePromise]);
            const entriesData = results[0];

            state.entries = Array.isArray(entriesData.entries) ? entriesData.entries : [];
            state.profile = results[1];
            renderAll();
        } catch (error) {
            console.error("Load weight data error:", error);

            if (error && error.isAuthError) {
                return;
            }

            historyLoading.hidden = true;
            historyCount.textContent = "Could not load weight history";
            historyErrorText.textContent = error.message || "Could not load weight history.";
            historyError.hidden = false;
        } finally {
            refreshWeightBtn.disabled = false;
        }
    }

    // ---------- Events ----------

    weightInput.addEventListener("input", () => {
        weightInput.classList.remove("invalid");
    });

    dateInput.addEventListener("input", () => {
        dateInput.classList.remove("invalid");
    });

    cancelEditBtn.addEventListener("click", () => {
        resetForm();
        hideMessage();
    });

    refreshWeightBtn.addEventListener("click", () => {
        loadData({ showLoading: true });
    });

    retryHistoryBtn.addEventListener("click", () => {
        loadData({ showLoading: true });
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideMessage();

        weightInput.classList.remove("invalid");
        dateInput.classList.remove("invalid");

        const weightText = weightInput.value.trim();
        const weightKg = Number(weightText);
        const dateValue = dateInput.value;

        if (
            !weightText ||
            !Number.isFinite(weightKg) ||
            weightKg < MIN_WEIGHT_KG ||
            weightKg > MAX_WEIGHT_KG
        ) {
            weightInput.classList.add("invalid");
            showMessage("Weight must be a number between 30 and 300 kg.", "error");
            weightInput.focus();
            return;
        }

        if (!dateValue) {
            dateInput.classList.add("invalid");
            showMessage("Please select a measurement date.", "error");
            dateInput.focus();
            return;
        }

        if (dateValue > getTodayInputValue()) {
            dateInput.classList.add("invalid");
            showMessage("Measurement date cannot be in the future.", "error");
            dateInput.focus();
            return;
        }

        const isEdit = Boolean(state.editingId);
        const url = isEdit
            ? WEIGHTS_API_URL + "/" + encodeURIComponent(state.editingId)
            : WEIGHTS_API_URL;
        const method = isEdit ? "PUT" : "POST";

        submitWeightBtn.disabled = true;
        submitWeightBtn.textContent = isEdit ? "Saving..." : "Adding...";

        try {
            await requestJson(url, {
                method,
                body: JSON.stringify({
                    weightKg,
                    recordedAt: dateValue
                })
            });

            resetForm();
            await loadData({ showLoading: false });
            showMessage(isEdit ? "Weight entry updated." : "Weight entry added.", "success");
        } catch (error) {
            console.error("Save weight entry error:", error);

            if (error && error.isAuthError) {
                return;
            }

            submitWeightBtn.disabled = false;
            submitWeightBtn.textContent = isEdit ? "Save Changes" : "Add Entry";
            showMessage(error.message || "Could not save weight entry.", "error");
        }
    });

    // Initial setup
    dateInput.value = getTodayInputValue();
    loadData({ showLoading: true });
})();
