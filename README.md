# Equipment Loan Tracker

A local IT equipment checkout and return application by Jarrell Warren. Track loaner laptops, phones, displays, and accessories, with employee assignments and a lasting loan history.

## Features

- Inventory with asset tags, serial numbers, category, condition, and location
- Add employees, locations, and equipment
- Check out available equipment with a due date
- Return equipment and record its condition
- Mark equipment for repair and return it to service
- Available, Assigned, Overdue, and Repair dashboard counts
- Search by asset tag, serial, device name, or borrower; filter by status
- Duplicate identifiers and double checkouts blocked by database constraints
- Persistent SQLite database and fictional starter data

## Run

Requires **Node.js 24 or newer** (uses built-in `node:sqlite`).

```sh
npm install
npm start
```

Open http://127.0.0.1:3000. No separate database server or credentials are needed. The first run creates `equipment.sqlite3` in the project folder. The demo seeds only when the locations table is empty. To start fresh, stop the app and rename the database before restarting.

Optional environment variables: `PORT` (default 3000) and `DB_PATH` (path to the SQLite file).

## Workflow

1. Add an employee and location, or use the fictional sample entries.
2. Add a device with a unique asset tag and serial number.
3. Select **Check out**, choose an employee, and set a return date.
4. Select **Return** and record the condition. “Needs repair” puts the device into Repair status.
5. Use **Complete repair** and select Good or Fair to make it available again.

Overdue means an active loan’s due date is earlier than today in UTC. A due date of today remains Assigned. The demo starts with one intentionally overdue loan. Checkout dates must be today or later; overdue entries develop as time passes.

## Stack and structure

Node.js, Express, EJS, vanilla JavaScript, CSS, and SQLite.

- `server.js`: local server and JSON API
- `store.js`: schema, validation, transactions, and loan rules
- `views/index.ejs`: dashboard template
- `public/`: browser behavior and responsive styling
- `test/`: workflow and HTTP integration checks

```sh
npm test
```

## Validation

Three automated tests passed, covering HTTP requests, checkout/return/repair rules, duplicate identifiers, invalid dates, and overdue status. Visual browser testing remains unverified because the preparation environment lacks a working browser.

## Background

Reworked from a daycare CRUD practice project into an IT operations portfolio demo. It retains the Express/EJS approach and introduces asset lifecycle workflows rather than simply renaming the original records. SQLite replaces the original cloud MySQL configuration for easy local setup. The original embedded credentials and overlapping Flask backend are not included. The practice source disclosed AI assistance; this portfolio adaptation was also developed with AI assistance and automated validation.

## Scope

This is a **local, single-operator educational demo for fictional data**. It has no user accounts, authorization, encryption at rest, or production audit log. The app binds to loopback, and a page token protects browser writes against cross-site requests; that token is not authentication. Do not expose this server publicly or use it for real employee information. A production system would need authentication, role permissions, backups, and deployment hardening.
