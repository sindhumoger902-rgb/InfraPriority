const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const express = require("express");
const Database = require("better-sqlite3");
const app = express();
const db = new Database("maintenance.db");

app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend")));

// DATABASE TABLES

db.exec(`
CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    category TEXT,
    location TEXT,
    description TEXT,
    severity INTEGER,
    safety INTEGER,
    people INTEGER,
    score INTEGER,
    priority TEXT,
    status TEXT DEFAULT 'Reported',
    reports INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS resources (
    id INTEGER PRIMARY KEY,
    workers INTEGER,
    vehicles INTEGER,
    equipment INTEGER
);

CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issue_id INTEGER,
    action TEXT,
    date TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

const resourceCount = db.prepare(
    "SELECT COUNT(*) AS count FROM resources"
).get();

if (resourceCount.count === 0) {
    db.prepare(
        "INSERT INTO resources VALUES (1, 30, 10, 20)"
    ).run();
}

// SMART PRIORITY CALCULATION

function calculatePriority(severity, safety, people, waiting) {

    const score =
        severity * 7 +
        safety * 6 +
        people * 4 +
        waiting * 3;

    let priority = "Low";

    if (score >= 80) priority = "Critical";
    else if (score >= 60) priority = "High";
    else if (score >= 40) priority = "Medium";

    return { score, priority };
}

// DASHBOARD

app.get("/api/dashboard", (req, res) => {

    const total = db.prepare(
        "SELECT COUNT(*) AS count FROM issues"
    ).get().count;

    const pending = db.prepare(
        "SELECT COUNT(*) AS count FROM issues WHERE status != 'Resolved'"
    ).get().count;

    const resolved = db.prepare(
        "SELECT COUNT(*) AS count FROM issues WHERE status = 'Resolved'"
    ).get().count;

    const critical = db.prepare(
        "SELECT COUNT(*) AS count FROM issues WHERE priority = 'Critical'"
    ).get().count;

    res.json({ total, pending, resolved, critical });
});

// GET ALL ISSUES

app.get("/api/issues", (req, res) => {

    const issues = db.prepare(
        "SELECT * FROM issues ORDER BY score DESC"
    ).all();

    res.json(issues);
});

// REPORT NEW ISSUE

app.post("/api/issues", (req, res) => {

    const {
        title, category, location,
        description, severity, safety, people
    } = req.body;

    if (!title || !category || !location || !description) {
        return res.status(400).json({
            message: "Please fill all required fields"
        });
    }

    const s = Number(severity);
    const r = Number(safety);
    const p = Number(people);

    if (
        !Number.isInteger(s) || s < 1 || s > 5 ||
        !Number.isInteger(r) || r < 1 || r > 5 ||
        !Number.isInteger(p) || p < 1 || p > 5
    ) {
        return res.status(400).json({
            message: "Ratings must be between 1 and 5"
        });
    }

    // DUPLICATE DETECTION

    const duplicate = db.prepare(`
        SELECT * FROM issues
        WHERE LOWER(category) = LOWER(?)
        AND LOWER(TRIM(location)) = LOWER(TRIM(?))
        AND status != 'Resolved'
    `).get(category, location);

    if (duplicate) {

        db.prepare(`
            UPDATE issues
            SET reports = reports + 1
            WHERE id = ?
        `).run(duplicate.id);

        db.prepare(`
            INSERT INTO history (issue_id, action)
            VALUES (?, ?)
        `).run(duplicate.id, "Additional duplicate report received");

        return res.json({
            message: "Possible duplicate detected. Linked to existing issue.",
            duplicate: true,
            id: duplicate.id
        });
    }

    const waiting = 1;

    const result = calculatePriority(s, r, p, waiting);

    const insert = db.prepare(`
        INSERT INTO issues
        (title, category, location, description,
        severity, safety, people, score, priority)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        title, category, location, description,
        s, r, p, result.score, result.priority
    );

    const id = insert.lastInsertRowid;

    db.prepare(`
        INSERT INTO history (issue_id, action)
        VALUES (?, ?)
    `).run(id, "Issue reported and priority calculated");

    res.json({
        message: "Issue reported successfully",
        id,
        score: result.score,
        priority: result.priority
    });
});

// UPDATE STATUS

app.patch("/api/issues/:id/status", (req, res) => {

    const { status } = req.body;

    const allowed = [
        "Reported", "Assigned", "In Progress", "Resolved"
    ];

    if (!allowed.includes(status)) {
        return res.status(400).json({
            message: "Invalid status"
        });
    }

    const result = db.prepare(`
        UPDATE issues SET status = ? WHERE id = ?
    `).run(status, req.params.id);

    if (!result.changes) {
        return res.status(404).json({
            message: "Issue not found"
        });
    }

    db.prepare(`
        INSERT INTO history (issue_id, action)
        VALUES (?, ?)
    `).run(req.params.id, "Status changed to " + status);

    res.json({ message: "Status updated successfully" });
});

// RESOURCE MANAGEMENT

app.get("/api/resources", (req, res) => {

    const resources = db.prepare(
        "SELECT * FROM resources WHERE id = 1"
    ).get();

    res.json(resources);
});

app.post("/api/resources", (req, res) => {

    const { workers, vehicles, equipment } = req.body;

    if (
        !Number.isInteger(workers) || workers < 0 ||
        !Number.isInteger(vehicles) || vehicles < 0 ||
        !Number.isInteger(equipment) || equipment < 0
    ) {
        return res.status(400).json({
            message: "Enter valid non-negative resource counts"
        });
    }

    db.prepare(`
        UPDATE resources
        SET workers = ?, vehicles = ?, equipment = ?
        WHERE id = 1
    `).run(workers, vehicles, equipment);

    res.json({ message: "Resources updated successfully" });
});

// MAINTENANCE HISTORY

app.get("/api/issues/:id/history", (req, res) => {

    const history = db.prepare(`
        SELECT * FROM history
        WHERE issue_id = ?
        ORDER BY id DESC
    `).all(req.params.id);

    res.json(history);
});
// GEMINI AI IMAGE ANALYSIS

const multer = require("multer");

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        if (!file.mimetype.startsWith("image/")) {
            return cb(new Error("Please upload an image"));
        }
        cb(null, true);
    }
});

app.post("/api/analyse", upload.single("image"), async (req, res) => {

    try {

        if (!req.file) {
            return res.status(400).json({
                error: "Please upload an image"
            });
        }

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({
                error: "Gemini API key is missing"
            });
        }

        const { GoogleGenAI } = await import("@google/genai");

        const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        const imageBase64 = req.file.buffer.toString("base64");

        const prompt = `
        Analyse this public infrastructure damage photograph.

        Identify:
        1. Visible infrastructure problem.
        2. Type of visible damage.
        3. Estimated severity from 1 to 5.
        4. Estimated safety concern from 1 to 5.
        5. Short explanation of the visible damage.

        Return ONLY valid JSON in this format:

        {
          "detectedIssue": "Problem name",
          "damageType": "Damage description",
          "confidence": "High, Medium or Low",
          "severity": 1,
          "safetyRisk": 1,
          "details": "Explanation",
          "warning": "Any limitations"
        }

        IMPORTANT:
        - Use integer ratings from 1 to 5.
        - Analyse only what is visible.
        - Do not claim that a building or structure is safe or unsafe.
        - Structural damage requires professional inspection.
        - If the image is unclear, mention that in the warning.
        `;

        const response = await ai.interactions.create({

            model: "gemini-3.8-flash",

            input: [
                {
                    type: "text",
                    text: prompt
                },
                {
                    type: "image",
                    data: imageBase64,
                    mime_type: req.file.mimetype
                }
            ]

        });

        const result = JSON.parse(response.output_text);

        if (
            !Number.isInteger(result.severity) ||
            result.severity < 1 ||
            result.severity > 5 ||
            !Number.isInteger(result.safetyRisk) ||
            result.safetyRisk < 1 ||
            result.safetyRisk > 5
        ) {
            throw new Error("Invalid AI ratings received");
        }

        res.json(result);

    } catch (error) {

        console.error("Gemini AI Error:", error);

        res.status(500).json({
            error: error.message || "Image analysis failed"
        });

    }

});
// START SERVER

app.listen(3000, () => {
    console.log("Server running at http://localhost:3000");
});
app.listen(3000, () => {
    console.log("Server running at http://localhost:3000");
});