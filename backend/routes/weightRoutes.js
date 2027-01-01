const express = require("express");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

const {
    createWeightEntry,
    getWeightEntries,
    updateWeightEntry,
    deleteWeightEntry
} = require("../controllers/weightController");

router.post("/", protect, createWeightEntry);

router.get("/", protect, getWeightEntries);

router.put("/:id", protect, updateWeightEntry);

router.delete("/:id", protect, deleteWeightEntry);

module.exports = router;
