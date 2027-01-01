(function () {
    const PHOTOS_API_URL = "http://localhost:5000/api/photos";
    const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
    const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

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
        photos: [],
        selectedFile: null,
        previewUrl: null,
        isUploading: false,
        compareFirstId: null,
        compareSecondId: null
    };

    let lastFocusedElement = null;

    // DOM references
    const photoMessage = document.getElementById("photoMessage");
    const refreshPhotosBtn = document.getElementById("refreshPhotosBtn");

    const totalPhotosValue = document.getElementById("totalPhotosValue");
    const totalPhotosSub = document.getElementById("totalPhotosSub");
    const latestUploadValue = document.getElementById("latestUploadValue");
    const latestUploadSub = document.getElementById("latestUploadSub");

    const photoInput = document.getElementById("photoInput");
    const choosePhotoBtn = document.getElementById("choosePhotoBtn");
    const emptyChooseBtn = document.getElementById("emptyChooseBtn");
    const uploadPreview = document.getElementById("uploadPreview");
    const previewImage = document.getElementById("previewImage");
    const previewName = document.getElementById("previewName");
    const previewMeta = document.getElementById("previewMeta");
    const uploadPhotoBtn = document.getElementById("uploadPhotoBtn");
    const cancelUploadBtn = document.getElementById("cancelUploadBtn");
    const uploadProgress = document.getElementById("uploadProgress");

    const compareUnavailable = document.getElementById("compareUnavailable");
    const compareContent = document.getElementById("compareContent");

    const compareDropdowns = {
        first: {
            key: "first",
            root: document.getElementById("compareFirstDropdown"),
            trigger: document.getElementById("compareFirstTrigger"),
            thumb: document.getElementById("compareFirstThumb"),
            name: document.getElementById("compareFirstTriggerName"),
            date: document.getElementById("compareFirstTriggerDate"),
            menu: document.getElementById("compareFirstMenu")
        },
        second: {
            key: "second",
            root: document.getElementById("compareSecondDropdown"),
            trigger: document.getElementById("compareSecondTrigger"),
            thumb: document.getElementById("compareSecondThumb"),
            name: document.getElementById("compareSecondTriggerName"),
            date: document.getElementById("compareSecondTriggerDate"),
            menu: document.getElementById("compareSecondMenu")
        }
    };

    const compareFirstImage = document.getElementById("compareFirstImage");
    const compareSecondImage = document.getElementById("compareSecondImage");
    const compareFirstDate = document.getElementById("compareFirstDate");
    const compareSecondDate = document.getElementById("compareSecondDate");
    const compareFirstMeta = document.getElementById("compareFirstMeta");
    const compareSecondMeta = document.getElementById("compareSecondMeta");

    const galleryCount = document.getElementById("galleryCount");
    const galleryLoading = document.getElementById("galleryLoading");
    const galleryError = document.getElementById("galleryError");
    const galleryErrorText = document.getElementById("galleryErrorText");
    const retryPhotosBtn = document.getElementById("retryPhotosBtn");
    const galleryEmpty = document.getElementById("galleryEmpty");
    const galleryGroups = document.getElementById("galleryGroups");

    const photoModal = document.getElementById("photoModal");
    const closeModalBtn = document.getElementById("closeModalBtn");
    const modalImage = document.getElementById("modalImage");
    const modalMeta = document.getElementById("modalMeta");

    // ---------- Formatting helpers ----------

    function showMessage(text, type) {
        photoMessage.textContent = text;
        photoMessage.className = "photo-message " + type;
        photoMessage.hidden = false;
    }

    function hideMessage() {
        photoMessage.textContent = "";
        photoMessage.hidden = true;
    }

    function formatDateOnly(value) {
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

    function formatDateTime(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown date";
        }

        return date.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function formatTime(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return date.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function formatFileSize(bytes) {
        const size = Number(bytes);

        if (!Number.isFinite(size) || size < 0) {
            return "";
        }

        if (size < 1024) {
            return size + " B";
        }

        if (size < 1024 * 1024) {
            return (size / 1024).toFixed(1) + " KB";
        }

        return (size / (1024 * 1024)).toFixed(2) + " MB";
    }

    function getDateGroupKey(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "unknown";
        }

        return date.getFullYear() + "-" + date.getMonth() + "-" + date.getDate();
    }

    function buildPhotoDetails(photo) {
        const parts = ["Uploaded " + formatDateTime(photo.createdAt)];

        if (photo.originalFilename) {
            parts.push(photo.originalFilename);
        }

        if (photo.fileSize !== undefined && photo.fileSize !== null) {
            const sizeText = formatFileSize(photo.fileSize);

            if (sizeText) {
                parts.push(sizeText);
            }
        }

        return parts.join(" • ");
    }

    // ---------- API helper ----------

    async function requestJson(url, options) {
        const settings = options || {};
        const headers = {
            "Authorization": "Bearer " + localStorage.getItem("token")
        };

        // Do not set Content-Type for FormData - the browser sets the boundary.
        const response = await fetch(url, {
            method: settings.method || "GET",
            headers,
            body: settings.body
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

    // ---------- Rendering ----------

    function renderOverview() {
        const photos = state.photos;

        totalPhotosValue.textContent = String(photos.length);

        if (photos.length === 0) {
            totalPhotosSub.textContent = "No photos uploaded yet";
            latestUploadValue.textContent = "—";
            latestUploadSub.textContent = "Upload your first photo";
            return;
        }

        totalPhotosSub.textContent = photos.length === 1
            ? "1 photo in your journey"
            : photos.length + " photos in your journey";

        const latest = photos[0];

        latestUploadValue.textContent = formatDateOnly(latest.createdAt);
        latestUploadSub.textContent = "Uploaded at " + formatTime(latest.createdAt);
    }

    function openModal(photo) {
        modalImage.src = photo.imageUrl;
        modalImage.alt = "Progress photo uploaded " + formatDateTime(photo.createdAt);
        modalMeta.textContent = buildPhotoDetails(photo);

        lastFocusedElement = document.activeElement;
        photoModal.hidden = false;
        document.body.classList.add("modal-open");
        closeModalBtn.focus();
    }

    function closeModal() {
        if (photoModal.hidden) {
            return;
        }

        photoModal.hidden = true;
        document.body.classList.remove("modal-open");
        modalImage.removeAttribute("src");
        modalImage.alt = "";

        if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
            lastFocusedElement.focus();
        }

        lastFocusedElement = null;
    }

    async function deletePhoto(photo, deleteButton) {
        const confirmed = confirm(
            "Delete this progress photo from " + formatDateOnly(photo.createdAt) +
            "? This cannot be undone."
        );

        if (!confirmed) {
            return;
        }

        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";
        hideMessage();

        try {
            await requestJson(PHOTOS_API_URL + "/" + encodeURIComponent(photo._id), {
                method: "DELETE"
            });

            await loadPhotos({ showLoading: false });
            showMessage("Progress photo deleted.", "success");
        } catch (error) {
            console.error("Delete progress photo error:", error);

            if (error && error.isAuthError) {
                return;
            }

            deleteButton.disabled = false;
            deleteButton.textContent = "Delete";
            showMessage(error.message || "Could not delete photo.", "error");
        }
    }

    function createPhotoCard(photo) {
        const card = document.createElement("article");
        card.className = "photo-card";
        card.dataset.photoId = photo._id || "";

        const openButton = document.createElement("button");
        openButton.type = "button";
        openButton.className = "photo-open";
        openButton.setAttribute("aria-label", "View larger photo from " + formatDateOnly(photo.createdAt));

        const image = document.createElement("img");
        image.src = photo.imageUrl;
        image.alt = "Progress photo uploaded " + formatDateOnly(photo.createdAt);
        image.loading = "lazy";

        openButton.appendChild(image);
        openButton.addEventListener("click", () => {
            openModal(photo);
        });

        const footer = document.createElement("div");
        footer.className = "photo-card-footer";

        const dateElement = document.createElement("span");
        dateElement.className = "photo-card-date";
        dateElement.textContent = formatTime(photo.createdAt) || formatDateOnly(photo.createdAt);

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-btn photo-delete-btn";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => {
            deletePhoto(photo, deleteButton);
        });

        footer.append(dateElement, deleteButton);
        card.append(openButton, footer);

        return card;
    }

    function renderGallery() {
        galleryLoading.hidden = true;
        galleryError.hidden = true;
        galleryGroups.replaceChildren();

        const photos = state.photos;

        if (photos.length === 0) {
            galleryCount.textContent = "No saved photos";
            galleryEmpty.hidden = false;
            return;
        }

        galleryEmpty.hidden = true;
        galleryCount.textContent = photos.length === 1
            ? "1 saved photo"
            : photos.length + " saved photos";

        // Group photos by upload date, keeping newest-first order from the API.
        const groups = new Map();

        photos.forEach((photo) => {
            const key = getDateGroupKey(photo.createdAt);
            const label = formatDateOnly(photo.createdAt);

            if (!groups.has(key)) {
                groups.set(key, { label, photos: [] });
            }

            groups.get(key).photos.push(photo);
        });

        groups.forEach((group) => {
            const section = document.createElement("section");
            section.className = "gallery-group";

            const heading = document.createElement("h3");
            heading.className = "gallery-date";
            heading.textContent = group.label;

            const count = document.createElement("span");
            count.className = "gallery-date-count";
            count.textContent = group.photos.length === 1
                ? "1 photo"
                : group.photos.length + " photos";
            heading.appendChild(count);

            const grid = document.createElement("div");
            grid.className = "photo-grid";

            group.photos.forEach((photo) => {
                grid.appendChild(createPhotoCard(photo));
            });

            section.append(heading, grid);
            galleryGroups.appendChild(section);
        });
    }

    function setCompareCard(photo, imageElement, dateElement, metaElement) {
        if (!photo) {
            imageElement.removeAttribute("src");
            imageElement.alt = "";
            dateElement.textContent = "";
            metaElement.textContent = "";
            return;
        }

        imageElement.src = photo.imageUrl;
        imageElement.alt = "Progress photo from " + formatDateOnly(photo.createdAt);
        dateElement.textContent = formatDateTime(photo.createdAt);

        const metaParts = [];

        if (photo.originalFilename) {
            metaParts.push(photo.originalFilename);
        }

        if (photo.fileSize !== undefined && photo.fileSize !== null) {
            const sizeText = formatFileSize(photo.fileSize);

            if (sizeText) {
                metaParts.push(sizeText);
            }
        }

        metaElement.textContent = metaParts.join(" • ");
    }

    function getPhotoDisplayName(photo) {
        return photo.originalFilename || "Progress photo";
    }

    function createPhotoThumb(photo, className) {
        const image = document.createElement("img");
        image.className = className;
        image.src = photo.imageUrl;
        image.alt = "";
        return image;
    }

    function setDropdownSelection(dropdown, photo) {
        if (!photo) {
            dropdown.thumb.removeAttribute("src");
            dropdown.name.textContent = "";
            dropdown.date.textContent = "";
            return;
        }

        dropdown.thumb.src = photo.imageUrl;
        dropdown.name.textContent = getPhotoDisplayName(photo);
        dropdown.date.textContent = formatDateTime(photo.createdAt);
    }

    function closePhotoDropdown(dropdown) {
        dropdown.menu.hidden = true;
        dropdown.root.classList.remove("is-open");
        dropdown.trigger.setAttribute("aria-expanded", "false");
    }

    function closeAllPhotoDropdowns(exceptKey) {
        Object.keys(compareDropdowns).forEach((key) => {
            if (key !== exceptKey) {
                closePhotoDropdown(compareDropdowns[key]);
            }
        });
    }

    function openPhotoDropdown(dropdown) {
        closeAllPhotoDropdowns(dropdown.key);
        dropdown.root.classList.add("is-open");
        dropdown.menu.hidden = false;
        dropdown.trigger.setAttribute("aria-expanded", "true");

        const selectedOption = dropdown.menu.querySelector('[aria-selected="true"]');
        const focusTarget = selectedOption || dropdown.menu.querySelector(".photo-select-option");

        if (focusTarget) {
            focusTarget.focus();
        }
    }

    function clearPhotoDropdown(dropdown) {
        closePhotoDropdown(dropdown);
        setDropdownSelection(dropdown, null);
        dropdown.menu.replaceChildren();
    }

    function createPhotoOption(dropdown, photo, isSelected) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "photo-select-option";
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", isSelected ? "true" : "false");
        option.dataset.photoId = photo._id;

        const textWrap = document.createElement("span");
        textWrap.className = "photo-select-option-text";

        const name = document.createElement("span");
        name.className = "photo-select-option-name";
        name.textContent = getPhotoDisplayName(photo);

        const date = document.createElement("span");
        date.className = "photo-select-option-date";
        date.textContent = formatDateTime(photo.createdAt);

        textWrap.append(name, date);
        option.append(createPhotoThumb(photo, "photo-select-thumb"), textWrap);

        option.addEventListener("click", () => {
            selectComparePhoto(dropdown.key, photo._id);
        });

        return option;
    }

    function renderPhotoDropdown(dropdown, photos, selectedId) {
        const selectedPhoto = photos.find((photo) => photo._id === selectedId) || photos[0];

        setDropdownSelection(dropdown, selectedPhoto);
        dropdown.menu.replaceChildren();

        photos.forEach((photo) => {
            dropdown.menu.appendChild(
                createPhotoOption(dropdown, photo, photo._id === selectedPhoto._id)
            );
        });

        closePhotoDropdown(dropdown);
        return selectedPhoto._id;
    }

    function selectComparePhoto(key, photoId) {
        const dropdown = compareDropdowns[key];
        const photo = state.photos.find((item) => item._id === photoId);

        if (!dropdown || !photo) {
            return;
        }

        if (key === "first") {
            state.compareFirstId = photoId;
        } else {
            state.compareSecondId = photoId;
        }

        setDropdownSelection(dropdown, photo);

        Array.from(dropdown.menu.children).forEach((option) => {
            option.setAttribute(
                "aria-selected",
                option.dataset.photoId === photoId ? "true" : "false"
            );
        });

        closePhotoDropdown(dropdown);
        updateComparePreview();
        dropdown.trigger.focus();
    }

    function updateComparePreview() {
        const firstPhoto = state.photos.find((photo) => photo._id === state.compareFirstId);
        const secondPhoto = state.photos.find((photo) => photo._id === state.compareSecondId);

        setCompareCard(firstPhoto, compareFirstImage, compareFirstDate, compareFirstMeta);
        setCompareCard(secondPhoto, compareSecondImage, compareSecondDate, compareSecondMeta);
    }

    function renderCompare() {
        const photos = state.photos;

        if (photos.length < 2) {
            compareUnavailable.hidden = false;
            compareContent.hidden = true;
            state.compareFirstId = null;
            state.compareSecondId = null;
            clearPhotoDropdown(compareDropdowns.first);
            clearPhotoDropdown(compareDropdowns.second);
            setCompareCard(null, compareFirstImage, compareFirstDate, compareFirstMeta);
            setCompareCard(null, compareSecondImage, compareSecondDate, compareSecondMeta);
            return;
        }

        compareUnavailable.hidden = true;
        compareContent.hidden = false;

        const firstStillExists = photos.some((photo) => photo._id === state.compareFirstId);
        const secondStillExists = photos.some((photo) => photo._id === state.compareSecondId);

        // Default to newest vs oldest for a useful comparison.
        state.compareFirstId = firstStillExists ? state.compareFirstId : photos[0]._id;
        state.compareSecondId = secondStillExists ? state.compareSecondId : photos[photos.length - 1]._id;

        state.compareFirstId = renderPhotoDropdown(
            compareDropdowns.first,
            photos,
            state.compareFirstId
        );
        state.compareSecondId = renderPhotoDropdown(
            compareDropdowns.second,
            photos,
            state.compareSecondId
        );

        updateComparePreview();
    }

    function renderAll() {
        renderOverview();
        renderGallery();
        renderCompare();
    }

    // ---------- Upload handling ----------

    function clearSelection(resetInput) {
        if (state.previewUrl) {
            URL.revokeObjectURL(state.previewUrl);
            state.previewUrl = null;
        }

        state.selectedFile = null;
        previewImage.removeAttribute("src");
        previewImage.alt = "";
        previewName.textContent = "";
        previewMeta.textContent = "";
        uploadPreview.hidden = true;
        uploadProgress.hidden = true;
        uploadPhotoBtn.disabled = false;
        uploadPhotoBtn.textContent = "Upload Photo";
        cancelUploadBtn.disabled = false;

        if (resetInput !== false) {
            photoInput.value = "";
        }
    }

    function hasAllowedImageExtension(filename) {
        const parts = String(filename || "").toLowerCase().split(".");

        if (parts.length < 2) {
            return false;
        }

        return ALLOWED_IMAGE_EXTENSIONS.includes(parts.pop());
    }

    function validateSelectedFile(file) {
        if (!file) {
            return "Please select an image to upload.";
        }

        if (file.size === 0) {
            return "The selected file is empty. Please choose another image.";
        }

        // Browsers sometimes report an empty or unexpected type, so also check
        // the extension here. The backend still checks the real file bytes.
        const typeLooksAllowed = ALLOWED_IMAGE_TYPES.includes(file.type);
        const extensionLooksAllowed = hasAllowedImageExtension(file.name);

        if (!typeLooksAllowed && !extensionLooksAllowed) {
            return "Unsupported image format. Use JPG, PNG or WebP.";
        }

        if (file.size > MAX_PHOTO_SIZE_BYTES) {
            return "Photo must be 5 MB or smaller.";
        }

        return "";
    }

    function handleFileSelected(file) {
        hideMessage();

        if (!file) {
            return;
        }

        const validationError = validateSelectedFile(file);

        if (validationError) {
            clearSelection(true);
            showMessage(validationError, "error");
            return;
        }

        clearSelection(false);

        state.selectedFile = file;
        state.previewUrl = URL.createObjectURL(file);

        previewImage.src = state.previewUrl;
        previewImage.alt = "Preview of " + file.name;
        previewName.textContent = file.name;
        previewMeta.textContent = formatFileSize(file.size) + " • " + file.type;
        uploadPreview.hidden = false;
        uploadProgress.hidden = true;
        uploadPhotoBtn.disabled = false;
        uploadPhotoBtn.textContent = "Upload Photo";
        cancelUploadBtn.disabled = false;
    }

    async function uploadSelectedPhoto() {
        if (!state.selectedFile || state.isUploading) {
            return;
        }

        hideMessage();

        state.isUploading = true;
        choosePhotoBtn.disabled = true;
        uploadPhotoBtn.disabled = true;
        cancelUploadBtn.disabled = true;
        uploadPhotoBtn.textContent = "Uploading...";
        uploadProgress.hidden = false;

        const formData = new FormData();
        formData.append("photo", state.selectedFile);

        try {
            await requestJson(PHOTOS_API_URL, {
                method: "POST",
                body: formData
            });

            state.isUploading = false;
            choosePhotoBtn.disabled = false;
            clearSelection(true);

            await loadPhotos({ showLoading: false });
            showMessage("Progress photo uploaded successfully.", "success");
        } catch (error) {
            console.error("Upload progress photo error:", error);
            state.isUploading = false;

            if (error && error.isAuthError) {
                return;
            }

            choosePhotoBtn.disabled = false;
            uploadPhotoBtn.disabled = false;
            cancelUploadBtn.disabled = false;
            uploadPhotoBtn.textContent = "Upload Photo";
            uploadProgress.hidden = true;
            showMessage(error.message || "Could not upload photo.", "error");
        }
    }

    async function loadPhotos(options) {
        const showLoading = !options || options.showLoading !== false;

        if (showLoading) {
            galleryLoading.hidden = false;
            galleryError.hidden = true;
            galleryEmpty.hidden = true;
            galleryGroups.replaceChildren();
            galleryCount.textContent = "Loading photos...";
            refreshPhotosBtn.disabled = true;
            hideMessage();
        }

        try {
            const data = await requestJson(PHOTOS_API_URL, { method: "GET" });
            state.photos = Array.isArray(data.photos) ? data.photos : [];
            renderAll();
        } catch (error) {
            console.error("Load progress photos error:", error);

            if (error && error.isAuthError) {
                return;
            }

            galleryLoading.hidden = true;
            galleryCount.textContent = "Could not load photos";
            galleryErrorText.textContent = error.message || "Could not load photos.";
            galleryError.hidden = false;
        } finally {
            refreshPhotosBtn.disabled = false;
        }
    }

    // ---------- Events ----------

    choosePhotoBtn.addEventListener("click", () => {
        photoInput.click();
    });

    emptyChooseBtn.addEventListener("click", () => {
        photoInput.click();
    });

    photoInput.addEventListener("change", () => {
        const file = photoInput.files && photoInput.files[0];
        handleFileSelected(file);
    });

    cancelUploadBtn.addEventListener("click", () => {
        if (state.isUploading) {
            return;
        }

        clearSelection(true);
        hideMessage();
    });

    uploadPhotoBtn.addEventListener("click", () => {
        uploadSelectedPhoto();
    });

    refreshPhotosBtn.addEventListener("click", () => {
        loadPhotos({ showLoading: true });
    });

    retryPhotosBtn.addEventListener("click", () => {
        loadPhotos({ showLoading: true });
    });

    function moveOptionFocus(dropdown, direction) {
        const options = Array.from(dropdown.menu.querySelectorAll(".photo-select-option"));

        if (options.length === 0) {
            return;
        }

        const currentIndex = options.indexOf(document.activeElement);
        const nextIndex = (currentIndex + direction + options.length) % options.length;
        options[nextIndex].focus();
    }

    Object.keys(compareDropdowns).forEach((key) => {
        const dropdown = compareDropdowns[key];

        dropdown.trigger.addEventListener("click", () => {
            if (dropdown.menu.hidden) {
                openPhotoDropdown(dropdown);
            } else {
                closePhotoDropdown(dropdown);
            }
        });

        dropdown.trigger.addEventListener("keydown", (event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();

                if (dropdown.menu.hidden) {
                    openPhotoDropdown(dropdown);
                }
            }
        });

        dropdown.menu.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                event.stopPropagation();
                closePhotoDropdown(dropdown);
                dropdown.trigger.focus();
                return;
            }

            if (event.key === "ArrowDown") {
                event.preventDefault();
                moveOptionFocus(dropdown, 1);
            }

            if (event.key === "ArrowUp") {
                event.preventDefault();
                moveOptionFocus(dropdown, -1);
            }
        });
    });

    // Close open photo dropdowns when clicking somewhere else on the page.
    document.addEventListener("click", (event) => {
        Object.values(compareDropdowns).forEach((dropdown) => {
            if (!dropdown.root.contains(event.target)) {
                closePhotoDropdown(dropdown);
            }
        });
    });

    closeModalBtn.addEventListener("click", closeModal);

    photoModal.addEventListener("click", (event) => {
        if (event.target.hasAttribute("data-close-modal")) {
            closeModal();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeModal();
        }
    });

    // Initial load
    loadPhotos({ showLoading: true });
})();
