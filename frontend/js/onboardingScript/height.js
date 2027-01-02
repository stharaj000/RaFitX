const picker = document.getElementById('heightPicker');
const badge = document.getElementById('heightBadge');
const ftBtn = document.getElementById('ftBtn');
const cmBtn = document.getElementById('cmBtn');

const ITEM_HEIGHT = 52;

// cm range
const CM_MIN = 120;
const CM_MAX = 220;

// feet range (stored as total inches): 4' 0" to 7' 11"
const FT_MIN_INCHES = 48;
const FT_MAX_INCHES = 95;

// Default height: 5 feet 7 inches
const DEFAULT_INCHES = 67;

// ft/in is the primary mode, cm is the secondary mode.
let mode = 'ft';
let selectedInches = DEFAULT_INCHES;
let selectedCm = inchesToCm(DEFAULT_INCHES);

function inchesToCm(inches) {
    return Math.round(inches * 2.54);
}

function cmToInches(cm) {
    return Math.round(cm / 2.54);
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function formatFeetInches(totalInches) {
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    return feet + "' " + inches + '"';
}

function buildPicker() {
    picker.innerHTML = '';
    picker.scrollTop = 0;

    let minValue;
    let maxValue;
    let selectedValue;

    if (mode === 'ft') {
        minValue = FT_MIN_INCHES;
        maxValue = FT_MAX_INCHES;
        selectedValue = selectedInches;
    } else {
        minValue = CM_MIN;
        maxValue = CM_MAX;
        selectedValue = selectedCm;
    }

    for (let value = minValue; value <= maxValue; value++) {
        const div = document.createElement('div');
        div.className = 'picker-item';
        div.dataset.value = value;
        div.textContent = mode === 'ft' ? formatFeetInches(value) : value;
        picker.appendChild(div);
    }

    const index = selectedValue - minValue;
    picker.scrollTop = Math.max(0, (index - 2) * ITEM_HEIGHT);
    updateSelection(selectedValue);
}

function updateSelection(value) {
    if (mode === 'ft') {
        selectedInches = value;
        selectedCm = inchesToCm(value);
    } else {
        selectedCm = value;
        selectedInches = cmToInches(value);
    }

    picker.querySelectorAll('.picker-item').forEach(item => {
        const itemValue = Number(item.dataset.value);
        const isSelected = itemValue === value;

        item.classList.toggle('selected', isSelected);

        if (mode === 'ft') {
            item.textContent = formatFeetInches(itemValue);
        } else {
            item.innerHTML = itemValue + (isSelected ? ' <span class="unit">cm</span>' : '');
        }
    });

    if (mode === 'ft') {
        badge.textContent = "Selected: " + formatFeetInches(selectedInches) + " (" + selectedCm + " cm)";
    } else {
        badge.textContent = "Selected: " + selectedCm + " cm (" + formatFeetInches(selectedInches) + ")";
    }
}

let t;
picker.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
        const index = Math.round(picker.scrollTop / ITEM_HEIGHT + 2);

        if (mode === 'ft') {
            const totalInches = FT_MIN_INCHES + index;

            if (totalInches >= FT_MIN_INCHES && totalInches <= FT_MAX_INCHES) {
                updateSelection(totalInches);
            }
        } else {
            const cm = CM_MIN + index;

            if (cm >= CM_MIN && cm <= CM_MAX) {
                updateSelection(cm);
            }
        }
    }, 0);
});

function setMode(nextMode) {
    if (nextMode === mode) {
        return;
    }

    mode = nextMode;

    ftBtn.classList.toggle('active', mode === 'ft');
    cmBtn.classList.toggle('active', mode === 'cm');

    // Convert the current selection to the new unit before rebuilding.
    if (mode === 'cm') {
        selectedCm = clamp(inchesToCm(selectedInches), CM_MIN, CM_MAX);
    } else {
        selectedInches = clamp(cmToInches(selectedCm), FT_MIN_INCHES, FT_MAX_INCHES);
    }

    buildPicker();
}

ftBtn.addEventListener('click', () => setMode('ft'));
cmBtn.addEventListener('click', () => setMode('cm'));

buildPicker();

const continueButton = document.getElementById("continueButtonn");

continueButton.addEventListener('click', () => {
    const onboardingData = JSON.parse(
        localStorage.getItem('onboardingData')
    ) || {};

    // The backend stores height in cm.
    onboardingData.height = selectedCm;

    localStorage.setItem(
        'onboardingData',
        JSON.stringify(onboardingData)
    );

    window.location.href = 'goal.html';
});
