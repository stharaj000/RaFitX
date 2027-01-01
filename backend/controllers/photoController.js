const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const ProgressPhoto = require("../models/ProgressPhoto");

// cloudinary v2 reads CLOUDINARY_URL from the environment automatically.
cloudinary.config();

// Check the real file signature instead of trusting the file extension or MIME type.
// Some images are named .jpg even though their contents are actually WebP or PNG.
function detectImageFormat(buffer) {
    if (!buffer || buffer.length < 12) {
        return null;
    }

    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
        return "jpg";
    }

    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4E &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0D &&
        buffer[5] === 0x0A &&
        buffer[6] === 0x1A &&
        buffer[7] === 0x0A
    ) {
        return "png";
    }

    if (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "webp";
    }

    return null;
}

function uploadBufferToCloudinary(buffer, userId) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: "rafitx/progress-photos/" + userId,
                resource_type: "image"
            },
            (error, result) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(result);
            }
        );

        uploadStream.end(buffer);
    });
}

// POST /api/photos
const createPhoto = async (req, res) => {
    try {
        if (!req.file || !req.file.buffer || req.file.size === 0) {
            return res.status(400).json({
                success: false,
                message: "Please select an image to upload."
            });
        }

        if (req.file.size > 5 * 1024 * 1024) {
            return res.status(400).json({
                success: false,
                message: "Photo must be 5 MB or smaller."
            });
        }

        // The actual bytes decide the format, so a wrong extension or browser
        // MIME type does not block a real JPG, PNG or WebP image.
        const detectedFormat = detectImageFormat(req.file.buffer);

        if (!detectedFormat) {
            return res.status(400).json({
                success: false,
                message: "Unsupported or invalid image. Use JPG, PNG or WebP."
            });
        }

        let cloudinaryResult;

        try {
            cloudinaryResult = await uploadBufferToCloudinary(
                req.file.buffer,
                req.user._id.toString()
            );
        } catch (uploadError) {
            console.error("Cloudinary Upload Error:", uploadError);

            return res.status(502).json({
                success: false,
                message: "Could not upload the photo to image storage. Please try again."
            });
        }

        let photo;

        try {
            photo = await ProgressPhoto.create({
                user: req.user._id,
                imageUrl: cloudinaryResult.secure_url,
                publicId: cloudinaryResult.public_id,
                originalFilename: (req.file.originalname || "").slice(0, 255),
                fileSize: req.file.size,
                format: detectedFormat
            });
        } catch (databaseError) {
            console.error("Save Progress Photo Error:", databaseError);

            // Remove the uploaded image so it does not become an orphan.
            try {
                await cloudinary.uploader.destroy(cloudinaryResult.public_id, {
                    resource_type: "image"
                });
            } catch (cleanupError) {
                console.error("Cloudinary Cleanup Error:", cleanupError);
            }

            return res.status(500).json({
                success: false,
                message: "Could not save the photo. Please try again."
            });
        }

        res.status(201).json({
            success: true,
            message: "Progress photo uploaded successfully.",
            photo
        });
    } catch (error) {
        console.error("Create Progress Photo Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// GET /api/photos
const getPhotos = async (req, res) => {
    try {
        const photos = await ProgressPhoto.find({
            user: req.user._id
        }).sort({ createdAt: -1, _id: -1 });

        res.status(200).json({
            success: true,
            photos
        });
    } catch (error) {
        console.error("Get Progress Photos Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

// DELETE /api/photos/:id
const deletePhoto = async (req, res) => {
    try {
        const photoId = req.params.id;

        if (!mongoose.isValidObjectId(photoId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid photo ID."
            });
        }

        // Include the user in the query so one user cannot delete another user's photo.
        const photo = await ProgressPhoto.findOne({
            _id: photoId,
            user: req.user._id
        });

        if (!photo) {
            return res.status(404).json({
                success: false,
                message: "Progress photo not found."
            });
        }

        let destroyResult;

        try {
            destroyResult = await cloudinary.uploader.destroy(photo.publicId, {
                resource_type: "image",
                invalidate: true
            });
        } catch (cloudinaryError) {
            console.error("Cloudinary Delete Error:", cloudinaryError);

            // Keep the database record so the user can retry deleting it.
            return res.status(502).json({
                success: false,
                message: "Could not delete the photo from image storage. Please try again."
            });
        }

        const cloudinaryStatus = destroyResult && destroyResult.result;

        if (cloudinaryStatus !== "ok" && cloudinaryStatus !== "not found") {
            console.error("Unexpected Cloudinary delete result:", destroyResult);

            return res.status(502).json({
                success: false,
                message: "Could not delete the photo from image storage. Please try again."
            });
        }

        try {
            const deletedPhoto = await ProgressPhoto.findOneAndDelete({
                _id: photoId,
                user: req.user._id
            });

            if (!deletedPhoto) {
                return res.status(404).json({
                    success: false,
                    message: "Progress photo not found."
                });
            }
        } catch (databaseError) {
            console.error("Delete Progress Photo Database Error:", databaseError);

            return res.status(500).json({
                success: false,
                message: "Photo was removed from storage, but its database record could not be deleted. Please try again."
            });
        }

        res.status(200).json({
            success: true,
            message: "Progress photo deleted successfully."
        });
    } catch (error) {
        console.error("Delete Progress Photo Error:", error);

        res.status(500).json({
            success: false,
            message: "Internal Server Error."
        });
    }
};

module.exports = {
    createPhoto,
    getPhotos,
    deletePhoto
};
