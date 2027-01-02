// Shared sidebar behavior for the main RaFitX pages.
(function () {
    const signOutBtn = document.getElementById("signOutBtn");

    if (!signOutBtn) {
        return;
    }

    signOutBtn.addEventListener("click", () => {
        // Remove the stored JWT so the browser is no longer authenticated.
        localStorage.removeItem("token");

        // Send the user back to the login page.
        window.location.href = "/frontend/html/login.html";
    });
})();
