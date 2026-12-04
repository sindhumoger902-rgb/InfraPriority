// ==========================================
// 1. CHANGE WEBSITE SECTION
// ==========================================

function showSection(sectionId) {

document.querySelectorAll(".main section").forEach(section => {
    section.classList.add("hidden");
});

const selectedSection = document.getElementById(sectionId);

if (selectedSection) {
    selectedSection.classList.remove("hidden");
}

if (sectionId === "dashboard") loadDashboard();
if (sectionId === "issues") loadIssues();

}

// ==========================================
// 2. LOAD DASHBOARD
// ==========================================

async function loadDashboard() {

try {
    const response = await fetch("/api/dashboard");
    const data = await response.json();

    document.getElementById("total").textContent = data.total;
    document.getElementById("pending").textContent = data.pending;
    document.getElementById("critical").textContent = data.critical;
    document.getElementById("resolved").textContent = data.resolved;

    const issueResponse = await fetch("/api/issues");
    const issues = await issueResponse.json();

    document.getElementById("recentIssues").innerHTML =
        issues.slice(0, 5).map(issue => `
            <div class="issue">
                <h3>${escapeHTML(issue.title)}</h3>
                <p>${escapeHTML(issue.location)}</p>
                <p>Priority: ${escapeHTML(issue.priority)}</p>
                <p>Score: ${issue.score}/100</p>
                <p>Status: ${escapeHTML(issue.status)}</p>
            </div>
        `).join("") || "<p>No issues reported yet.</p>";

} catch (error) {
    console.error("Dashboard Error:", error);
}

}

// ==========================================
// 3. SUBMIT ISSUE
// ==========================================

document.getElementById("issueForm").addEventListener("submit", async function(e) {

e.preventDefault();

const formData = new FormData(this);
const data = Object.fromEntries(formData.entries());

["severity", "safety", "people"].forEach(key => {
    data[key] = Number(data[key]);
});

try {
    const response = await fetch("/api/issues", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        alert(result.message || result.error || "Unable to submit report.");
        return;
    }

    document.getElementById("reportResult").textContent =
        result.message + (
            result.duplicate
                ? ""
                : ` Priority: ${result.priority}, Score: ${result.score}/100`
        );

    this.reset();

    document.getElementById("aiResults").classList.add("hidden");
    document.getElementById("imagePreview").classList.add("hidden");
    document.getElementById("aiStatus").textContent =
        "Waiting for image analysis.";

    loadDashboard();
    loadIssues();

} catch (error) {
    alert("Error submitting report: " + error.message);
}

});

// ==========================================
// 4. LOAD PRIORITY RANKING
// ==========================================

async function loadIssues() {

try {
    const response = await fetch("/api/issues");
    const issues = await response.json();

    document.getElementById("issueList").innerHTML =
        issues.map(issue => {

            const priorityClass = issue.priority.toLowerCase();

            return `
                <div class="issue">

                    <h3>${escapeHTML(issue.title)}</h3>

                    <p>Category: ${escapeHTML(issue.category)}</p>

                    <p>Location: ${escapeHTML(issue.location)}</p>

                    <p class="${priorityClass}">
                        Priority: ${escapeHTML(issue.priority)}
                    </p>

                    <p>Priority Score: ${issue.score}/100</p>

                    <p>Reports: ${issue.reports}</p>

                    <p>Status: ${escapeHTML(issue.status)}</p>

                    <p>
                        Why this score: Severity ${issue.severity}/5,
                        Safety ${issue.safety}/5,
                        People affected ${issue.people}/5.
                    </p>

                    <select id="status-${issue.id}">
                        <option>Reported</option>
                        <option>Assigned</option>
                        <option>In Progress</option>
                        <option>Resolved</option>
                    </select>

                    <button onclick="updateStatus(${issue.id})">
                        Update Status
                    </button>

                    <button onclick="viewHistory(${issue.id})">
                        View History
                    </button>

                </div>
            `;
        }).join("") || "<p>No issues reported.</p>";

    issues.forEach(issue => {
        document.getElementById(`status-${issue.id}`).value = issue.status;
    });

} catch (error) {
    console.error("Issue Loading Error:", error);
}

}

// ==========================================
// 5. UPDATE ISSUE STATUS
// ==========================================

async function updateStatus(id) {

const status = document.getElementById(`status-${id}`).value;

try {
    const response = await fetch(`/api/issues/${id}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ status })
    });

    const result = await response.json();

    if (!response.ok) {
        alert(result.message || result.error);
        return;
    }

    alert(result.message);

    loadIssues();
    loadDashboard();

} catch (error) {
    alert("Error updating status: " + error.message);
}

}

// ==========================================
// 6. LOAD RESOURCES
// ==========================================

async function loadResources() {

try {
    const response = await fetch("/api/resources");
    const data = await response.json();

    document.getElementById("workers").textContent = data.workers;
    document.getElementById("vehicles").textContent = data.vehicles;
    document.getElementById("equipment").textContent = data.equipment;

} catch (error) {
    console.error("Resource Loading Error:", error);
}

}

// ==========================================
// 7. UPDATE RESOURCES
// ==========================================

document.getElementById("resourceForm")?.addEventListener("submit", async function(e) {

e.preventDefault();

const formData = new FormData(this);
const data = Object.fromEntries(formData.entries());

["workers", "vehicles", "equipment"].forEach(key => {
    data[key] = Number(data[key]);
});

try {
    const response = await fetch("/api/resources", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        alert(result.message || result.error);
        return;
    }

    alert(result.message);

    this.reset();
    loadResources();

} catch (error) {
    alert("Resource Error: " + error.message);
}

});

// ==========================================
// 8. MAINTENANCE HISTORY
// ==========================================

async function viewHistory(id) {

showSection("history");

try {
    const response = await fetch(`/api/issues/${id}/history`);
    const history = await response.json();

    document.getElementById("historyList").innerHTML =
        `<h3>History of Issue #${id}</h3>` +
        history.map(item => `
            <div class="issue">
                <p>${escapeHTML(item.action)}</p>
                <p>${escapeHTML(item.date)}</p>
            </div>
        `).join("") || "<p>No history available.</p>";

} catch (error) {
    document.getElementById("historyList").textContent =
        "Unable to load maintenance history.";
}

}

// ==========================================
// 9. HTML OUTPUT PROTECTION
// ==========================================

function escapeHTML(value) {

return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
})[char]);

}

// ==========================================
// 10. IMAGE PREVIEW
// ==========================================

const imageInput = document.getElementById("imageInput");

imageInput.addEventListener("change", function() {

const imagePreview = document.getElementById("imagePreview");
const imageStatus = document.getElementById("imageStatus");

if (this.files && this.files[0]) {

    imagePreview.src = URL.createObjectURL(this.files[0]);
    imagePreview.classList.remove("hidden");

    imageStatus.textContent = "Image selected successfully.";

} else {

    imagePreview.classList.add("hidden");
    imageStatus.textContent = "Upload a photograph of the infrastructure issue.";
}

});

// ==========================================
// 11. GEMINI AI IMAGE ANALYSIS
// ==========================================

const analyseButton = document.getElementById("analyseAI");

analyseButton.addEventListener("click", async function() {

const photoInput = document.getElementById("imageInput");
const aiStatus = document.getElementById("aiStatus");
const aiResults = document.getElementById("aiResults");

if (!photoInput.files || !photoInput.files[0]) {
    aiStatus.textContent = "Please upload an image first.";
    return;
}

const formData = new FormData();
formData.append("image", photoInput.files[0]);

aiStatus.textContent = "Gemini AI is analysing your image. Please wait...";

aiResults.classList.add("hidden");
analyseButton.disabled = true;

try {

    const response = await fetch("/api/analyse", {
        method: "POST",
        body: formData
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Image analysis failed.");
    }

    document.getElementById("detectedIssue").textContent =
        data.detectedIssue || "Not identified";

    document.getElementById("confidence").textContent =
        data.confidence ?? "Not available";

    document.getElementById("damageType").textContent =
        data.damageType || "Not identified";

    document.getElementById("aiSeverity").textContent =
        data.severity + "/5";

    document.getElementById("aiSafety").textContent =
        data.safetyRisk + "/5";

    document.getElementById("detectionDetails").textContent =
        data.details || "No details available";

    document.getElementById("aiWarning").textContent =
        data.warning || "Visual estimate only. Professional inspection may be required.";

    document.getElementById("severity").value = data.severity;
    document.getElementById("safety").value = data.safetyRisk;

    aiResults.classList.remove("hidden");

    aiStatus.textContent = "Gemini AI analysis completed successfully!";

} catch (error) {

    aiStatus.textContent = "Error: " + error.message;

} finally {

    analyseButton.disabled = false;
}

});

// ==========================================
// 12. INITIAL DASHBOARD LOAD
// ==========================================

loadDashboard();

// ==========================================
// 13. AUTOMATIC CURRENT LOCATION
// ==========================================

document.getElementById("getLocation").addEventListener("click", function() {

const locationStatus = document.getElementById("locationStatus");

if (!navigator.geolocation) {
    locationStatus.textContent = "Geolocation is not supported by this browser.";
    return;
}

locationStatus.textContent = "Detecting your location...";

navigator.geolocation.getCurrentPosition(

    position => {

        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const coordinates = latitude + ", " + longitude;

        document.getElementById("location").value = coordinates;

        locationStatus.textContent =
            "Location detected successfully: " + coordinates;
    },

    error => {

        locationStatus.textContent =
            "Unable to detect location: " + error.message;
    }
);

});