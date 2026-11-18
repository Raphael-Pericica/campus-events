# Opportunities Enhancements

## Overview
Extended the MUHub Opportunities feature to provide separate student and management interfaces, detailed job listings and improved editing functionality.

## Features Implemented
- **Student interface:** Browse opportunities, search by title and filter by category.
- **Management interface:** Create, edit and delete opportunities.
- **Job details:** Added descriptions, requirements, locations and application links.
- **Show Details:** Expandable dropdown displaying additional job information.
- **Edit form:** Allows multiple opportunity fields to be updated together, with Save and Cancel buttons.

## Backend Changes
Updated `src/routes/opportunities.js`:
- Extended POST and PATCH to support additional job fields.
- Added validation for optional text fields and application URLs.
- Preserved existing GET, DELETE and filtering functionality.

## Merged with closing-date sorting and dark mode (2026-11-12)
`main` gained Nicholas's closing-date sorting and dark mode while this branch was open. Both are kept:
- **Backend:** opportunities keep the new job details *and* `closingDate`. GET still supports `?sort=closingDate&order=asc|desc`, and POST/PATCH validate the closing date.
- **Dark mode:** `index.html` was replaced by the two new pages, so the dark mode toggle moved into both of them. Its code is now in `public/theme.js`, shared by both pages. The saved theme carries over between them.
- **Closing date and sorting:** the student page and the manage page both show each job's closing date and have the "Sort by closing date" dropdown. The add form has a closing date field, and the edit form can change or clear it.
- **Length limits:** title, category and location max 200 characters, description and requirements max 2000, application link max 500.

## Testing
- Manually tested creating, editing, deleting and searching opportunities.
- Verified that job details appear correctly on the student page.
- Automated tests added in `backend/tests/opportunities.test.js`:
  - job details and a closing date are saved together when creating
  - job details are optional and default to empty text
  - `javascript:`, `ftp:` and non-URL application links are rejected
  - job details that aren't text are rejected
  - descriptions over 2000 characters and titles over 200 are rejected
  - updating changes the job details and leaves other fields alone
  - a bad link on update is rejected and changes nothing
  - details and closing date can be updated in the same request


