
async function searchOpportunities() {

    const title = document.getElementById("searchJobs").value;
    const category = document.getElementById("filterCategory").value;

    const params = new URLSearchParams();

    if (title.trim() !== "") {
        params.append("title", title.trim());
    }

    if (category !== "") {
        params.append("category", category);
    }

    // sort by closing date, jobs with no date go last
    params.append("sort", "closingDate");
    params.append("order", document.getElementById("sortOrder").value);

    const jobsList = document.getElementById("jobs");
    const message = document.getElementById("message");

    jobsList.replaceChildren();
    message.textContent = "";

    try {
        const response = await fetch(
            "/api/opportunities?" + params.toString()
        );

        if (!response.ok) {
            throw new Error("Could not load opportunities.");
        }

        const jobs = await response.json();

        if (jobs.length === 0) {
            message.textContent = "No opportunities found.";
            return;
        }

        for (const job of jobs) {

            const div = document.createElement("div");
            div.className = "job-card";

            const titleElement = document.createElement("h3");
            titleElement.textContent = job.title;

            const categoryElement = document.createElement("p");
            categoryElement.className = "category";
            categoryElement.textContent = job.category;


            // closing date, or a note if there isn't one
            const closingDate = document.createElement("p");
            closingDate.className = "closing-date";
            closingDate.textContent = job.closingDate
                ? `Closes: ${new Date(`${job.closingDate}T00:00:00`).toLocaleDateString()}`
                : "Closing date not specified";

            div.appendChild(titleElement);
            div.appendChild(categoryElement);
            div.appendChild(closingDate);

            // create a dropdown for the job details
            const details = document.createElement("details");

            const summary = document.createElement("summary");
            summary.textContent = "Show Details";

            details.appendChild(summary);

            // show job description
            const description = document.createElement("p");
            description.textContent =
                "Description: " + (job.description || "Not provided");

            details.appendChild(description);

            // show requirements
            const requirements = document.createElement("p");
            requirements.textContent =
                "Requirements: " + (job.requirements || "Not provided");

            details.appendChild(requirements);

            // show location
            const location = document.createElement("p");
            location.textContent =
                "Location: " + (job.location || "Not provided");

            details.appendChild(location);

            // show application link if available
            if (job.applicationLink) {
                try {
                    const url = new URL(job.applicationLink);

                    if (url.protocol === "https:" || url.protocol === "http:") {
                        const apply = document.createElement("a");

                        apply.textContent = "Apply Now";
                        apply.href = url.href;
                        apply.target = "_blank";
                        apply.rel = "noopener noreferrer";
                        apply.className = "apply-button";

                        details.appendChild(apply);
                    }
                } catch {
                    // ignore invalid application links
                }
            }

            div.appendChild(details);
            jobsList.appendChild(div);

        }

    } catch (error) {
        message.textContent = error.message;
    }
}

document.getElementById("filterButton")
    .addEventListener("click", searchOpportunities);

// reload straight away when the sort order changes
document.getElementById("sortOrder")
    .addEventListener("change", searchOpportunities);

// automatically show opportunities when the page opens
searchOpportunities();
