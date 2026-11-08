# MUHub Feature Documentation

## Opportunity Closing-Date Sorting and Dark Mode

**Project:** MUHub  
**Components:** Frontend and backend

---

## Contents

1. [Opportunity Closing-Date Sorting](#1-opportunity-closing-date-sorting)
2. [Dark Mode Toggle](#2-dark-mode-toggle)
3. [Files Affected](#3-files-affected)
4. [Testing Checklist](#4-testing-checklist)
5. [Implementation Notes](#5-implementation-notes)

---

## 1. Opportunity Closing-Date Sorting

### Overview

This enhancement adds a closing date to opportunities and allows users to
sort the Opportunities Board by that date.

Users can choose:

- **Earliest closing:** soonest closing dates appear first.
- **Latest closing:** furthest closing dates appear first.

Opportunities without a closing date are placed after dated opportunities
when sorting is enabled.

### Frontend implementation

**File: `backend/public/index.html`**

The page includes a closing-date field in the opportunity form and a sorting
dropdown with *Earliest closing* and *Latest closing* options. Styling is
added for the opportunities toolbar and closing-date text.

**File: `backend/public/script.js`**

The frontend:

1. Reads the selected sorting order.
2. Requests the opportunities API with the sorting parameters.
3. Displays each opportunity's closing date.
4. Includes the date when creating an opportunity.
5. Reloads the list when the sorting selection changes.
6. Allows the closing date to be updated or cleared when editing an
   opportunity.

Dates are displayed in a user-friendly format. Opportunities without a date
display a message indicating that no closing date has been specified.

### Backend implementation

**File: `backend/src/routes/opportunities.js`**

The API supports optional sorting through these query parameters:

```http
GET /api/opportunities?sort=closingDate&order=asc
GET /api/opportunities?sort=closingDate&order=desc
```

- `sort=closingDate` requests closing-date sorting.
- `order=asc` sorts earliest to latest.
- `order=desc` sorts latest to earliest.

Sorting is optional. Requests without these parameters retain the existing
default order.

The backend validates supplied dates in `YYYY-MM-DD` format and checks that
each date is a real calendar date. Invalid dates are rejected with a `400`
response.

The closing date is stored when an opportunity is created. Existing API
clients that omit the date remain supported. The date can also be updated;
sending `null` clears it.

### Tests

**File: `backend/tests/opportunities.test.js`**

Additional tests cover:

- Ascending closing-date sorting.
- Descending closing-date sorting.
- Rejection of an invalid calendar date.
- Updating an opportunity's closing date.

### Behaviour and considerations

- Dates use `YYYY-MM-DD` for API input and storage.
- Undated opportunities appear after dated opportunities when sorting is
  enabled.
- Sorting changes the order of the returned list, not the underlying
  opportunity data.
- The feature uses the existing opportunities API and storage structure.

---

## 2. Dark Mode Toggle

### Overview

Dark Mode adds an alternative colour theme to the MUHub website. A toggle
button appears in the top-right area of the page, allowing users to switch
between dark and light appearances.

The selected theme is saved in the browser so it can be restored after a page
refresh.

### Frontend implementation

**File: `backend/public/index.html`**

The page includes:

- A theme toggle button in the top-right area.
- Dark-theme styling for the page and relevant interface elements, including
  text, forms, inputs, buttons and opportunity cards.

**File: `backend/public/script.js`**

The frontend:

1. Reads the saved theme preference from browser `localStorage`.
2. Applies the saved theme when the page loads.
3. Changes the page appearance when the toggle is clicked.
4. Updates the button label to indicate the available theme switch.
5. Saves the selected preference in `localStorage`.

When dark mode is active, the button offers the option to switch to light
mode, and vice versa.

### Preference storage

The theme preference is stored in the browser using `localStorage`. It is
retained across page refreshes in the same browser.

The preference is browser-specific; it is not stored in the MUHub backend or
associated with a user account.

### Behaviour and considerations

- The theme can be switched without navigating away from the page.
- Refreshing the page should retain the saved preference.
- Switching back to light mode updates the saved preference.
- This is a frontend feature and does not require changes to the
  opportunities API or database.

---

## 3. Files Affected

| File                                  | Feature             | Purpose                                                                                  |
| ------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| `backend/public/index.html`           | Both                | Adds the closing-date field, sorting control, theme toggle and related styling.          |
| `backend/public/script.js`            | Both                | Handles opportunity sorting and dates, plus theme switching and preference storage.      |
| `backend/src/routes/opportunities.js` | Opportunity sorting | Validates, stores, updates and sorts opportunity closing dates.                          |
| `backend/tests/opportunities.test.js` | Opportunity sorting | Tests sorting, date validation and date updates.                                         |

---

## 4. Testing Checklist

### Opportunity closing-date sorting

- [ ] Opportunities load as before.
- [ ] An opportunity can be created with a closing date.
- [ ] The closing date is displayed on the opportunity.
- [ ] *Earliest closing* places the soonest dated opportunity first.
- [ ] *Latest closing* places the latest dated opportunity first.
- [ ] Undated opportunities appear after dated opportunities when sorting is
      enabled.
- [ ] Invalid dates are rejected by the API.
- [ ] An existing opportunity's closing date can be updated.
- [ ] An existing closing date can be cleared.
- [ ] Existing opportunity functionality continues to work.

### Dark mode

- [ ] The theme toggle appears in the top-right area.
- [ ] Selecting dark mode changes the page and relevant interface colours.
- [ ] The toggle label changes to offer light mode.
- [ ] Selecting light mode restores the light appearance.
- [ ] Refreshing the page retains the selected theme.
- [ ] Forms, cards and controls remain readable in both themes.

### Automated tests

Run the backend tests from the `backend` directory:

```bash
npm test
```

If dependencies have not been installed in that directory, install them
first:

```bash
npm install
```

---

## Backend review fixes (2026-11-07)

**Files changed:** `backend/src/routes/opportunities.js`, `backend/tests/opportunities.test.js`

### What changed
- The built-in opportunities now have `closingDate: null`, so every opportunity
  the API returns has the same fields.

### New tests
| Case | Expected |
|---|---|
| Built-in opportunities | `closingDate` is `null` |
| Sorting with undated opportunities, `asc` and `desc` | Dated opportunity first |
| Create with date `11/12/2026` | `400` |
| Create with a blank date | `400` |
| Create with no date | `201`, `closingDate` is `null` |
| Update with `closingDate: null` | `200`, date cleared |
| Update with date `2026-02-30` | `400`, nothing changes |

### Decisions
- A blank closing date (`""`) is rejected. Use `null` or leave it out for no date.
- Past closing dates and invalid `order` values are still accepted, pending a team decision.

---

## 5. Implementation Notes

These enhancements extend the existing MUHub prototype. Opportunity closing
dates are handled by the existing opportunities API and storage mechanism.
Dark mode is a browser-side preference stored in `localStorage`.

This document describes the intended implementation and behaviour. Complete
the testing checklist against the current project version before considering
the features fully verified.
