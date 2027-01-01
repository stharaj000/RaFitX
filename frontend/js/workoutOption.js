const finishButton = document.getElementById("finishButton");

finishButton.addEventListener("click", () => {
    const selectedOption = document.querySelector('input[name="option"]:checked');

    if (!selectedOption) {
        alert("Please select a muscle group.");
        return;
    }

    window.location.href =
        "/frontend/html/Workout/logWorkout/workoutForm.html?focus=" +
        encodeURIComponent(selectedOption.value);
});
