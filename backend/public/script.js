let editingJobId = null;

//only organisers can add, edit or delete (the backend checks this too with requireRole)
//so for everyone else we hide the buttons instead of letting them fail
let canManage = false;

//asks the backend who is logged in then shows the add form or a notice
async function checkAccess() {

    const notice = document.getElementById("accessNotice");

    try {
        const response = await fetch("/api/auth/me");

        if (!response.ok) {
            //401 means nobody is logged in
            notice.textContent = "Log in with an organiser account to add, edit or delete opportunities.";
        } else {
            const data = await response.json();
            canManage = data.user.role === "organiser";

            if (!canManage) {
                notice.textContent = "Only organisers can add, edit or delete opportunities. You can still see them below.";
            }
        }

    } catch (error) {
        //couldnt reach the server so leave editing turned off
        canManage = false;
        notice.textContent = "Couldn't check your account, so editing is turned off. Try refreshing the page.";
    }

    //show the add form for organisers, otherwise show the notice
    document.getElementById("addSection").hidden = !canManage;
    notice.hidden = canManage;
}
 // load all opportunities
async function loadOpportunities() {

    const jobsList = document.getElementById("jobs");
    const message = document.getElementById("message");

    jobsList.replaceChildren();
    message.textContent = ""; // clear "No opportunities available." from an earlier load

    try {
        // sort by closing date, jobs with no date go last
        const sortOrder = document.getElementById("sortOrder").value;
        const response = await fetch(`/api/opportunities?sort=closingDate&order=${sortOrder}`);

        if (!response.ok) {
            throw new Error("Could not load opportunities.");
        }

        const jobs = await response.json();

        if (jobs.length === 0) {
            message.textContent = "No opportunities available.";
            return;
        }

        for (const job of jobs) {

            const div = document.createElement("div");
            div.className = "job-card";

            const title = document.createElement("h3");
            title.textContent = job.title;

            const category = document.createElement("p");
            category.textContent = job.category;

            // closing date, or a note if there isn't one
            const closingDate = document.createElement("p");
            closingDate.className = "closing-date";
            closingDate.textContent = job.closingDate
                ? `Closes: ${new Date(`${job.closingDate}T00:00:00`).toLocaleDateString()}`
                : "Closing date not specified";

            // edit button
            const editButton = document.createElement("button");
            editButton.textContent = "Edit";

            editButton.addEventListener("click", () => {
                editOpportunity(job);
            });

            // delete button
            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-button";

            deleteButton.addEventListener("click", () => {
                deleteOpportunity(job.id);
            });

            div.appendChild(title);
            div.appendChild(category);
            div.appendChild(closingDate);
            //edit and delete only for organisers
            if (canManage) {
                div.appendChild(editButton);
                div.appendChild(deleteButton);
            }

            jobsList.appendChild(div);
        }

    } catch (error) {
        message.textContent = error.message;
    }
}


// create a new opportunity
document.getElementById("jobForm")
    .addEventListener("submit", async function(event) {

        event.preventDefault();

        const title = document.getElementById("title").value;
        const category = document.getElementById("category").value;
        const description = document.getElementById("description").value;
        const requirements = document.getElementById("requirements").value;
        const location = document.getElementById("location").value;
        const applicationLink = document.getElementById("applicationLink").value;
        const closingDate = document.getElementById("closingDate").value;

        try {
            const response = await fetch("/api/opportunities", {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    title: title,
                    category: category,
                    description: description,
                    requirements: requirements,
                    location: location,
                    applicationLink: applicationLink,
                    closingDate: closingDate
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Could not add opportunity.");
            }

            document.getElementById("message").textContent =
                "Opportunity added successfully!";

            document.getElementById("jobForm").reset();

            await loadOpportunities();

        } catch (error) {
            alert(error.message);
        }
    });


function editOpportunity(job) {

    // remember which opportunity we are editing
    editingJobId = job.id;

    // fill the edit form with the current details
    document.getElementById("editTitle").value = job.title;
    document.getElementById("editCategory").value = job.category;
    document.getElementById("editDescription").value =
        job.description || "";

    document.getElementById("editRequirements").value =
        job.requirements || "";

    document.getElementById("editLocation").value =
        job.location || "";

    document.getElementById("editApplicationLink").value =
        job.applicationLink || "";

    document.getElementById("editClosingDate").value =
        job.closingDate || "";

    // show the edit form
    document.getElementById("editSection").hidden = false;

    document.getElementById("editSection").scrollIntoView({
        behavior: "smooth"
    });
}


// delete an opportunity
async function deleteOpportunity(id) {

    const confirmed = confirm(
        "Are you sure you want to delete this opportunity?"
    );

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch("/api/opportunities/" + id, {
            method: "DELETE"
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || "Could not delete opportunity.");
        }

        document.getElementById("message").textContent =
            "Opportunity deleted successfully!";

        await loadOpportunities();

    } catch (error) {
        alert(error.message);
    }
}


// save the edited opportunity
document.getElementById("editForm")
    .addEventListener("submit", async function(event) {

        event.preventDefault();

        if (editingJobId === null) return;

        const updatedJob = {
            title: document.getElementById("editTitle").value.trim(),
            category: document.getElementById("editCategory").value,
            description: document.getElementById("editDescription").value.trim(),
            requirements: document.getElementById("editRequirements").value.trim(),
            location: document.getElementById("editLocation").value.trim(),
            applicationLink: document.getElementById("editApplicationLink").value.trim(),
            // an empty date box means "no closing date"
            closingDate: document.getElementById("editClosingDate").value || null
        };

        try {
            const response = await fetch(
                "/api/opportunities/" + editingJobId,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(updatedJob)
                }
            );

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Could not update opportunity.");
            }

            document.getElementById("message").textContent =
                "Opportunity updated successfully!";

            // close the edit form
            document.getElementById("editSection").hidden = true;
            editingJobId = null;

            await loadOpportunities();

        } catch (error) {
            alert(error.message);
        }
    });

// cancel editing without saving
document.getElementById("cancelEdit")
    .addEventListener("click", function() {

        document.getElementById("editSection").hidden = true;
        editingJobId = null;
    });


// reload straight away when the sort order changes
document.getElementById("sortOrder")
    .addEventListener("change", loadOpportunities);

//check who is logged in first then load opportunities when page opens
checkAccess().then(loadOpportunities);

