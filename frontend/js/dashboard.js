(function () {
    const DASHBOARD_SUMMARY_API_URL = "http://localhost:5000/api/dashboard/summary";
    const MAX_ACTIVITIES = 8;

    const FOCUS_LABELS = {
        push: "Push",
        pull: "Pull",
        legs: "Legs",
        other: "Other"
    };

    const CHART_RANGES = {
        "3M": 3,
        "6M": 6,
        "1Y": 12
    };

    // Inline SVG icons (Lucide-style strokes).
    const ACTIVITY_ICONS = {
        workout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M6 7v10" /><path d="M18 7v10" /><path d="M3 9v6" /><path d="M21 9v6" /><path d="M6 12h12" />' +
            '</svg>',
        weight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" />' +
            '</svg>'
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

    // ---------- Formatting helpers ----------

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

        return date.toLocaleDateString(undefined, {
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
            month: "short",
            day: "numeric"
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

    // ---------- Date helpers (browser local timezone) ----------

    function dayKey(year, month, day) {
        return year + "-" + (month + 1) + "-" + day;
    }

    // A workout is active on its effective date: completedAt, or
    // startedAt only when completedAt is missing.
    function workoutDate(workout) {
        if (workout.completedAt) {
            const date = new Date(workout.completedAt);

            if (!Number.isNaN(date.getTime())) {
                return date;
            }
        }

        return new Date(workout.startedAt);
    }

    function buildActiveDays(workouts) {
        const days = new Set();

        workouts.forEach((workout) => {
            const date = workoutDate(workout);

            if (!Number.isNaN(date.getTime())) {
                days.add(dayKey(date.getFullYear(), date.getMonth(), date.getDate()));
            }
        });

        return days;
    }

    function computeStreak(activeDays) {
        const now = new Date();
        const todayKey = dayKey(now.getFullYear(), now.getMonth(), now.getDate());

        // If today has no workout yet, the streak may still be visible
        // up to yesterday.
        let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (!activeDays.has(todayKey)) {
            cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
        }

        let streak = 0;

        while (activeDays.has(dayKey(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()))) {
            streak++;
            cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
        }

        return streak;
    }

    function getMonthInfo(year, month) {
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const now = new Date();
        const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
        let denominator = daysInMonth;

        if (isCurrentMonth) {
            // For the current month, use the days elapsed through today.
            denominator = now.getDate();
        }

        const monthName = new Date(year, month, 1).toLocaleDateString(undefined, { month: "long" });
        const label = monthName + " " + year;

        return {
            year,
            month,
            daysInMonth,
            isCurrentMonth,
            denominator,
            label
        };
    }

    function getMonthStats(info, activeDays, workouts) {
        let activeCount = 0;

        for (let day = 1; day <= info.daysInMonth; day++) {
            if (activeDays.has(dayKey(info.year, info.month, day))) {
                activeCount++;
            }
        }

        const totalWorkoutsInMonth = workouts.filter((workout) => {
            const date = workoutDate(workout);

            return date.getFullYear() === info.year && date.getMonth() === info.month;
        }).length;

        const percent = info.denominator > 0 ? Math.round((activeCount / info.denominator) * 100) : 0;

        return {
            activeCount,
            totalWorkoutsInMonth,
            percent,
            denominator: info.denominator
        };
    }

    function currentMonthState() {
        const now = new Date();

        return {
            year: now.getFullYear(),
            month: now.getMonth()
        };
    }

    // ---------- Request helper ----------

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

    // ---------- Page state ----------

    const state = {
        summary: null,
        month: currentMonthState(),
        chartRange: "3M"
    };

    // DOM references
    const greetingTitle = document.getElementById("greetingTitle");
    const greetingSub = document.getElementById("greetingSub");
    const totalWorkoutsValue = document.getElementById("totalWorkoutsValue");
    const totalWorkoutsSub = document.getElementById("totalWorkoutsSub");
    const currentWeightValue = document.getElementById("currentWeightValue");
    const currentWeightSub = document.getElementById("currentWeightSub");
    const streakValue = document.getElementById("streakValue");
    const streakSub = document.getElementById("streakSub");
    const monthlyConsistencyValue = document.getElementById("monthlyConsistencyValue");
    const monthlyConsistencySub = document.getElementById("monthlyConsistencySub");
    const chartSummary = document.getElementById("chartSummary");
    const chartLoading = document.getElementById("chartLoading");
    const chartEmpty = document.getElementById("chartEmpty");
    const chartWrap = document.getElementById("chartWrap");
    const weightChart = document.getElementById("weightChart");
    const calLoading = document.getElementById("calLoading");
    const calGrid = document.getElementById("calGrid");
    const monthlySummary = document.getElementById("monthlySummary");
    const activitiesCount = document.getElementById("activitiesCount");
    const activitiesLoading = document.getElementById("activitiesLoading");
    const activitiesEmpty = document.getElementById("activitiesEmpty");
    const activitiesList = document.getElementById("activitiesList");
    const dashboardError = document.getElementById("dashboardError");
    const dashboardErrorText = document.getElementById("dashboardErrorText");
    const retryDashboardBtn = document.getElementById("retryDashboardBtn");
    const refreshDashboardBtn = document.getElementById("refreshDashboardBtn");
    const prevMonthBtn = document.getElementById("prevMonthBtn");
    const nextMonthBtn = document.getElementById("nextMonthBtn");
    const chartTabs = document.querySelectorAll("#chartTabs button");

    // ---------- Rendering: greeting and stat cards ----------

    function renderGreeting() {
        const profile = state.summary ? state.summary.profile : null;
        const hour = new Date().getHours();
        const part = hour < 12 ? "Good morning" : (hour < 18 ? "Good afternoon" : "Good evening");

        if (profile && profile.name) {
            greetingTitle.textContent = part + ", " + profile.name + ".";
        } else {
            greetingTitle.textContent = part + ", welcome back.";
        }

        greetingSub.textContent = "Your workouts and weight at a glance.";
    }

    function renderStats() {
        const workouts = state.summary.workouts;
        const weights = state.summary.weights;
        const totalWorkouts = workouts.length;

        totalWorkoutsValue.textContent = String(totalWorkouts);
        totalWorkoutsSub.textContent = "All time";

        // Current weight comes from the latest weight entry.
        // Without entries, the onboarding weight is only shown as the
        // starting weight.
        const latest = weights.length > 0 ? weights[0] : null;
        const profile = state.summary.profile;

        if (latest) {
            currentWeightValue.textContent = formatWeight(latest.weightKg) + " kg";
            currentWeightSub.textContent = "Recorded " + formatDate(latest.recordedAt);
        } else if (profile && Number.isFinite(Number(profile.currentWeight))) {
            currentWeightValue.textContent = formatWeight(profile.currentWeight) + " kg";
            currentWeightSub.textContent = "Starting weight (onboarding)";
        } else {
            currentWeightValue.textContent = "—";
            currentWeightSub.textContent = "No weight entries";
        }

        // Streak: consecutive active days (a day is active when it has
        // at least one workout with an effective date on that day).
        const activeDays = buildActiveDays(workouts);
        const streak = computeStreak(activeDays);

        streakValue.textContent = String(streak);
        streakSub.textContent = streak > 0 ? "Current streak" : "No active days";

        // Monthly consistency for the currently selected month.
        const info = getMonthInfo(state.month.year, state.month.month);
        const monthStats = getMonthStats(info, activeDays, workouts);

        monthlyConsistencyValue.textContent = monthStats.percent + "%";
        monthlyConsistencySub.textContent = info.isCurrentMonth
            ? "Month to date"
            : info.label + " consistency";
    }

    // ---------- Weight progress chart ----------

    function getEntriesForRange(range) {
        const months = CHART_RANGES[range];
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - (months - 1));

        return state.summary.weights
            .slice()
            .filter((entry) => new Date(entry.recordedAt).getTime() >= cutoff.getTime())
            .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
    }

    function createSvgElement(tagName, attributes) {
        const svgNS = "http://www.w3.org/2000/svg";
        const element = document.createElementNS(svgNS, tagName);

        Object.keys(attributes || {}).forEach((name) => {
            element.setAttribute(name, attributes[name]);
        });

        return element;
    }

    function drawWeightChart(entries) {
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
            "aria-label": "Weight progress chart"
        });

        // Area gradient
        const defs = createSvgElement("defs");
        const gradient = createSvgElement("linearGradient", {
            id: "dashboardWeightChartArea",
            x1: "0",
            y1: "0",
            x2: "0",
            y2: "1"
        });
        gradient.appendChild(createSvgElement("stop", { offset: "0%", class: "chart-area-stop-top" }));
        gradient.appendChild(createSvgElement("stop", { offset: "100%", class: "chart-area-stop-bottom" }));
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
            // Area under the line
            let areaPoints = points[0].x + "," + baseline;

            points.forEach((point) => {
                areaPoints += " " + point.x + "," + point.y;
            });

            areaPoints += " " + points[points.length - 1].x + "," + baseline;

            svg.appendChild(createSvgElement("polygon", {
                points: areaPoints,
                class: "chart-area",
                fill: "url(#dashboardWeightChartArea)"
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

        // Data points with titles
        points.forEach((point) => {
            const circle = createSvgElement("circle", {
                cx: point.x,
                cy: point.y,
                r: 4.5,
                class: "chart-dot"
            });
            const title = createSvgElement("title");
            title.textContent = formatWeight(point.entry.weightKg) + " kg on " + formatShortDate(point.entry.recordedAt);
            circle.appendChild(title);
            svg.appendChild(circle);
        });

        // X-axis date labels (first, middle and last)
        const labelIndexes = [];

        if (entries.length === 1) {
            labelIndexes.push(0);
        } else if (entries.length <= 4) {
            entries.forEach((entry, index) => labelIndexes.push(index));
        } else {
            labelIndexes.push(0);
            labelIndexes.push(Math.round((entries.length - 1) / 2));
            labelIndexes.push(entries.length - 1);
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

        weightChart.replaceChildren();
        weightChart.appendChild(svg);
    }

    function renderChart() {
        const entries = getEntriesForRange(state.chartRange);

        if (!entries || entries.length === 0) {
            chartEmpty.hidden = false;
            chartWrap.hidden = true;
            chartSummary.textContent = "No weight entries in this period.";
            return;
        }

        chartEmpty.hidden = true;
        chartWrap.hidden = false;
        chartSummary.textContent = entries.length + (entries.length === 1 ? " entry" : " entries") + " in this period";
        drawWeightChart(entries);
    }

    // ---------- Consistency tracker ----------

    function renderCalendar() {
        const year = state.month.year;
        const month = state.month.month;
        const info = getMonthInfo(year, month);
        const activeDays = buildActiveDays(state.summary.workouts);

        calGrid.replaceChildren();

        const weekdayLabels = ["S", "M", "T", "W", "T", "F", "S"];

        weekdayLabels.forEach((label) => {
            const labelEl = document.createElement("div");
            labelEl.className = "cal-dow";
            labelEl.textContent = label;
            calGrid.appendChild(labelEl);
        });

        // Blank cells for the days before the first day of the month.
        const firstWeekday = new Date(year, month, 1).getDay();

        for (let i = 0; i < firstWeekday; i++) {
            const blank = document.createElement("div");
            blank.className = "cal-day";
            calGrid.appendChild(blank);
        }

        for (let day = 1; day <= info.daysInMonth; day++) {
            const cell = document.createElement("div");
            cell.className = "cal-day";
            cell.textContent = String(day);

            if (activeDays.has(dayKey(year, month, day))) {
                cell.classList.add("logged");
            }

            calGrid.appendChild(cell);
        }

        calGrid.hidden = false;
        renderMonthlySummary(info, activeDays);
    }

    function renderMonthlySummary(info, activeDays) {
        const workouts = state.summary.workouts;
        const monthStats = getMonthStats(info, activeDays, workouts);

        monthlySummary.replaceChildren();

        const title = document.createElement("div");
        title.className = "monthly-summary-title";
        title.textContent = info.label;

        const rows = [
            monthStats.activeCount + " of " + info.denominator + " days active",
            monthStats.totalWorkoutsInMonth + (monthStats.totalWorkoutsInMonth === 1 ? " workout" : " workouts") + " in " + info.label,
            monthStats.percent + "% consistency"
        ];

        rows.forEach((text) => {
            const row = document.createElement("div");
            row.className = "monthly-summary-row";
            row.textContent = text;
            monthlySummary.appendChild(row);
        });

        const note = document.createElement("div");
        note.className = "monthly-summary-note";
        note.textContent = info.isCurrentMonth ? "Month to date (days elapsed through today)" : "Completed month";
        monthlySummary.appendChild(note);

        monthlySummary.hidden = false;
    }

    function shiftMonth(delta) {
        const date = new Date(state.month.year, state.month.month + delta, 1);
        state.month = { year: date.getFullYear(), month: date.getMonth() };

        renderCalendar();
        // The monthly consistency stat follows the selected month.
        renderStats();
    }

    prevMonthBtn.addEventListener("click", () => shiftMonth(-1));

    nextMonthBtn.addEventListener("click", () => {
        const now = new Date();

        // Do not navigate into a future month.
        if (
            state.month.year > now.getFullYear() ||
            (state.month.year === now.getFullYear() && state.month.month >= now.getMonth())
        ) {
            return;
        }

        shiftMonth(1);
    });

    Array.from(chartTabs).forEach((button) => {
        button.addEventListener("click", () => {
            Array.from(chartTabs).forEach((other) => other.classList.remove("active"));
            button.classList.add("active");
            state.chartRange = button.getAttribute("data-range");
            renderChart();
        });
    });

    // ---------- Recent activities ----------

    function buildActivities() {
        const items = [];

        state.summary.workouts.forEach((workout) => {
            const date = workoutDate(workout);

            if (Number.isNaN(date.getTime())) {
                return;
            }

            items.push({
                id: "workout-" + workout._id,
                kind: "workout",
                title: workout.title || "Workout",
                detail: formatDuration(workout.durationSeconds) + " • " + (FOCUS_LABELS[workout.focus] || "Other"),
                date: date
            });
        });

        state.summary.weights.forEach((entry) => {
            items.push({
                id: "weight-" + entry._id,
                kind: "weight",
                title: formatWeight(entry.weightKg) + " kg",
                detail: "Weight entry",
                date: new Date(entry.recordedAt)
            });
        });

        // Sort by effective date, newest first.
        items.sort((a, b) => b.date.getTime() - a.date.getTime());

        return items.slice(0, MAX_ACTIVITIES);
    }

    function renderActivities() {
        const activities = buildActivities();

        activitiesCount.textContent = activities.length + (activities.length === 1 ? " activity" : " activities");

        if (activities.length === 0) {
            activitiesLoading.hidden = true;
            activitiesEmpty.hidden = false;
            activitiesList.replaceChildren();
            return;
        }

        activitiesEmpty.hidden = true;
        activitiesLoading.hidden = true;
        activitiesList.replaceChildren();

        activities.forEach((activity) => {
            const card = document.createElement("div");
            card.className = "act-card";

            const iconBox = document.createElement("div");
            iconBox.className = "act-icon";
            iconBox.innerHTML = ACTIVITY_ICONS[activity.kind];

            const info = document.createElement("div");
            info.className = "act-info";
            const title = document.createElement("h4");
            title.textContent = activity.title;
            const sub = document.createElement("p");
            sub.textContent = activity.detail;
            info.appendChild(title);
            info.appendChild(sub);

            const dateEl = document.createElement("div");
            dateEl.className = "act-date";
            dateEl.textContent = formatShortDate(activity.date);

            card.appendChild(iconBox);
            card.appendChild(info);
            card.appendChild(dateEl);

            activitiesList.appendChild(card);
        });
    }

    // ---------- Loading and data loading ----------

    function showDashboardLoading() {
        totalWorkoutsValue.textContent = "Loading...";
        totalWorkoutsSub.textContent = "Loading...";
        currentWeightValue.textContent = "Loading...";
        currentWeightSub.textContent = "Loading...";
        streakValue.textContent = "Loading...";
        streakSub.textContent = "Loading...";
        monthlyConsistencyValue.textContent = "Loading...";
        monthlyConsistencySub.textContent = "Loading...";

        chartLoading.hidden = false;
        chartEmpty.hidden = true;
        chartWrap.hidden = true;

        calLoading.hidden = false;
        calGrid.hidden = true;
        monthlySummary.hidden = true;

        activitiesLoading.hidden = false;
        activitiesEmpty.hidden = true;
        activitiesList.replaceChildren();
    }

    function hideDashboardLoading() {
        chartLoading.hidden = true;
        calLoading.hidden = true;
        activitiesLoading.hidden = true;
    }

    async function loadDashboard() {
        showDashboardLoading();

        try {
            const data = await requestJson(DASHBOARD_SUMMARY_API_URL, { method: "GET" });
            state.summary = data.summary || { totalWorkouts: 0, workouts: [], weights: [], profile: null };

            if (!Array.isArray(state.summary.workouts)) {
                state.summary.workouts = [];
            }

            if (!Array.isArray(state.summary.weights)) {
                state.summary.weights = [];
            }

            if (!state.summary.profile) {
                state.summary.profile = null;
            }

            renderGreeting();
            renderStats();
            renderChart();
            renderCalendar();
            renderActivities();

            hideDashboardLoading();
            dashboardError.hidden = true;
        } catch (error) {
            console.error("Load dashboard error:", error);

            if (error && error.isAuthError) {
                return;
            }

            dashboardErrorText.textContent = error.message || "Could not load the dashboard.";
            dashboardError.hidden = false;
            hideDashboardLoading();
        }
    }

    // ---------- Events ----------

    refreshDashboardBtn.addEventListener("click", loadDashboard);
    retryDashboardBtn.addEventListener("click", loadDashboard);

    // Initial setup
    loadDashboard();
})();
