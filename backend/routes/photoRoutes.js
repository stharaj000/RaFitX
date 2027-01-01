const express = require("express");
const multer = require("multer");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

const {
    createPhoto,
    getPhotos,
    deletePhoto
} = require("../controllers/photoController");

const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;

// Multer reads the file into memory with a size limit.
// createPhoto checks the real file bytes to confirm it is a JPG, PNG or WebP.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_PHOTO_SIZE_BYTES,
        files: 1
    }
});

// Wrap multer so upload errors return JSON instead of crashing the request.
function uploadSinglePhoto(req, res, next) {
    upload.single("photo")(req, res, (error) => {
        if (!error) {
            next();
            return;
        }

        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Photo must be 5 MB or smaller."
            });
        }

        if (error.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).json({
                success: false,
                message: "Upload one image using the 'photo' field."
            });
        }

        res.status(error.status || 400).json({
            success: false,
            message: error.message || "Invalid image upload."
        });
    });
}

router.post("/", protect, uploadSinglePhoto, createPhoto);

router.get("/", protect, getPhotos);

router.delete("/:id", protect, deletePhoto);

module.exports = router;
