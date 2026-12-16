import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { testDb } from "./helpers/db.js";
import { listen } from "./helpers/listen.js";
import createApp from "../src/app.js";
import * as User from "../src/models/user.js";
import * as Area from "../src/models/area.js";
import { hashPassword } from "../src/utils/password.js";
import { todayString } from "../src/utils/validation.js";

const db = testDb("area_calendar");
let app;
let server;
let staff;
let areaId;
const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
const month = day.slice(0, 7);

async function send(agent, action, fields) {
    const page = await agent.get("/staff/areas");
    const _csrf = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
    return agent.post(action).type("form").send({ _csrf, ...fields });
}

async function login(roleName) {
    const agent = request.agent(server);
    const email = `${roleName}@example.com`;
    await User.create(db.pool, { companyId: 1, email, passwordHash: await hashPassword("longenough"), roleName });
    const page = await agent.get("/login");
    const _csrf = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
    await agent.post("/login").type("form").send({ email, password: "longenough", _csrf });
    return agent;
}

beforeEach(async () => {
    server?.close();
    app?.locals.sessionStore.close();
    await db.reset();
    app = createApp({ pool: db.pool, sessionSecret: "calendar-test-secret" });
    server = await listen(app);
    areaId = await Area.create(db.pool, 1, "North <Bench>");
    staff = await login("dispatcher");
});

after(async () => {
    server?.close();
    app?.locals.sessionStore.close();
    await db.close();
});

test("month shows all areas stacked on the same day, escaped names and contextual links above the table", async () => {
    const second = await Area.create(db.pool, 1, "South");
    await Area.addDays(db.pool, 1, areaId, [day]);
    await Area.addDays(db.pool, 1, second, [day]);
    const page = await staff.get(`/staff/areas?month=${month}`);
    assert.equal(page.status, 200);
    assert.match(page.text, /<details class="area-calendar areas-section">/);
    assert.ok(page.text.includes("calendar=open#calendar-heading"));
    assert.ok(page.text.indexOf("Area Calendar") < page.text.indexOf("Area Details"));
    assert.ok(page.text.includes(`href="/staff/day-board?day=${day}"`));
    assert.ok(page.text.includes(`href="/staff/areas/${areaId}"`));
    const cell = page.text.split(`<time datetime="${day}">`)[1].split('</ul>')[0];
    assert.match(cell, /North &lt;Bench&gt;/);
    assert.match(cell, /South/);
    assert.doesNotMatch(cell, /North <Bench>/);
    const [year, monthNumber] = month.split("-").map(Number);
    const expectedDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    assert.equal((page.text.match(/class="calendar-day[ "]/g) ?? []).length, expectedDays);
});

test("calendar adds once and removes only the selected assignment, retaining month and rebooking context", async () => {
    const second = await Area.create(db.pool, 1, "South");
    await Area.addDays(db.pool, 1, second, [day]);
    const fields = { areaId, day, month, rebookingYear: day.slice(0, 4), rebookingArea: "all" };
    const action = "/staff/areas/calendar/days";
    const owner = await login("owner");
    for (const agent of [staff, owner]) {
        const added = await send(agent, action, { ...fields, operation: "add" });
        assert.equal(added.status, 303);
        assert.equal(added.headers.location,
            `/staff/areas?rebookingYear=${day.slice(0, 4)}&rebookingArea=all&month=${month}&calendar=open#calendar-heading`);
        const returned = await agent.get(added.headers.location.split("#")[0]);
        assert.match(returned.text, /<details class="area-calendar areas-section" open>/);
        assert.doesNotMatch(returned.text, /<details class="areas-section" open>/);
    }
    assert.deepEqual(await Area.upcomingDays(db.pool, 1, areaId, todayString()), [day]);
    const removed = await send(staff, action, { ...fields, operation: "remove" });
    assert.equal(removed.status, 303);
    const returned = await staff.get(removed.headers.location.split("#")[0]);
    assert.match(returned.text, /<details class="area-calendar areas-section" open>/);
    assert.doesNotMatch(returned.text, /<details class="areas-section" open>/);
    assert.deepEqual(await Area.upcomingDays(db.pool, 1, areaId, todayString()), []);
    assert.deepEqual(await Area.upcomingDays(db.pool, 1, second, todayString()), [day]);
    const stale = await send(staff, action, { ...fields, operation: "remove" });
    assert.equal(stale.status, 400);
    assert.match(stale.text, /<details class="area-calendar areas-section" open>/);
});

test("calendar refuses invalid dates, past dates, the date horizon, invalid actions and a different rebooking year", async () => {
    const action = "/staff/areas/calendar/days";
    const fields = { areaId, day, month, operation: "add" };
    const past = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const far = new Date(Date.now() + 368 * 86400000).toISOString().slice(0, 10);
    for (const changed of [
        { day: "2027-02-30" }, { day: "bad" }, { day: "" }, { day: past }, { day: far },
        { operation: "unknown" }, { rebookingYear: String(Number(day.slice(0, 4)) + 1), rebookingArea: "all" },
    ]) {
        const result = await send(staff, action, { ...fields, ...changed });
        assert.equal(result.status, 400);
        assert.match(result.text, /<details class="area-calendar areas-section" open>/);
    }
    assert.deepEqual(await Area.upcomingDays(db.pool, 1, areaId, todayString()), []);
});

test("calendar bounds its query to one month and company and rejects cross-company edits", async () => {
    await db.pool.query("INSERT INTO companies (id, name, slug) VALUES (2, 'Other Company', 'other')");
    const foreign = await Area.create(db.pool, 2, "Private Foreign Area");
    const nextMonth = new Date(`${month}-01T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const outside = nextMonth.toISOString().slice(0, 10);
    await Area.addDays(db.pool, 2, foreign, [day]);
    await Area.addDays(db.pool, 1, areaId, [day, outside]);
    const rows = await Area.daysInMonth(db.pool, 1, `${month}-01`, outside);
    assert.deepEqual(rows, [{ id: areaId, name: "North <Bench>", day }]);
    const page = await staff.get(`/staff/areas?month=${month}`);
    assert.doesNotMatch(page.text, /Private Foreign Area/);
    for (const operation of ["add", "remove"]) {
        assert.equal((await send(staff, "/staff/areas/calendar/days", {
            areaId: foreign, day, month, operation,
        })).status, 404);
    }
    assert.deepEqual(await Area.upcomingDays(db.pool, 2, foreign, todayString()), [day]);
});

test("calendar browsing handles empty, past and malformed months; rebooking context survives navigation", async () => {
    const pastDay = "2020-02-29";
    await Area.addDays(db.pool, 1, areaId, [pastDay]);
    const past = await staff.get("/staff/areas?month=2020-02");
    assert.equal(past.status, 200);
    assert.match(past.text, /February 2020/);
    assert.match(past.text, /North &lt;Bench&gt;/);
    assert.doesNotMatch(past.text, /name="operation" value="remove"/);
    const empty = await staff.get("/staff/areas?month=2020-03");
    assert.match(empty.text, /No areas assigned this month/);
    for (const query of ["month=bad", "month=2026-13", "month=2026-02&month=2026-03"]) {
        assert.equal((await staff.get(`/staff/areas?${query}`)).status, 200);
    }
    const year = Number(todayString().slice(0, 4)) + 1;
    const setup = await staff.get(`/staff/areas?rebookingYear=${year}&rebookingArea=all`);
    assert.ok(setup.text.includes(`January ${year}`));
    assert.ok(setup.text.includes(`rebookingYear=${year}&amp;rebookingArea=all&amp;month=${year}-02`));
});

test("calendar edits require staff authentication and a valid CSRF token", async () => {
    const fields = { areaId, day, month, operation: "add" };
    const action = "/staff/areas/calendar/days";
    assert.equal((await staff.post(action).type("form").send(fields)).status, 403);
    const customer = await login("customer");
    const page = await customer.get("/requests");
    const _csrf = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
    assert.equal((await customer.post(action).type("form").send({ _csrf, ...fields })).status, 403);
    assert.deepEqual(await Area.upcomingDays(db.pool, 1, areaId, todayString()), []);
});

const ASSIGN = "/staff/areas/calendar/assign";
const later = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
const daysOf = (id) => {
    return Area.upcomingDays(db.pool, 1, id, todayString());
};

test("several areas are assigned to one day in one post, and repeats are harmless", async () => {
    const second = await Area.create(db.pool, 1, "South");
    await Area.addDays(db.pool, 1, second, [day]);

    const res = await send(staff, ASSIGN, { areaIds: [String(areaId), String(second)], day, month });

    assert.equal(res.status, 303);
    assert.ok(res.headers.location.includes(`month=${month}`) && res.headers.location.includes("calendar=open"));
    assert.deepEqual(await daysOf(areaId), [day]);
    assert.deepEqual(await daysOf(second), [day]);
});

test("dragging assignments to another day moves them together and leaves other days alone", async () => {
    const second = await Area.create(db.pool, 1, "South");
    await Area.addDays(db.pool, 1, areaId, [day, later]);
    await Area.addDays(db.pool, 1, second, [day]);

    const res = await send(staff, ASSIGN, {
        areaIds: [String(areaId), String(second)], fromDay: day, day: later, month,
    });

    assert.equal(res.status, 303);
    assert.deepEqual(await daysOf(areaId), [later]);
    assert.deepEqual(await daysOf(second), [later]);
});

test("a move of areas not assigned to the old day changes nothing and says so", async () => {
    const res = await send(staff, ASSIGN, { areaIds: String(areaId), fromDay: day, day: later, month });

    assert.equal(res.status, 400);
    assert.match(res.text, /no longer assigned/);
    assert.deepEqual(await daysOf(areaId), []);
});

test("bad input assigns nothing: no areas, past or same day, another company's area, a customer", async () => {
    const other = await db.pool.query(
        "INSERT INTO companies (name, slug) VALUES ('Other Co', 'other-co') RETURNING id",
    );
    const foreign = await Area.create(db.pool, other.rows[0].id, "Foreign");
    await Area.addDays(db.pool, 1, areaId, [day]);

    const none = await send(staff, ASSIGN, { day, month });
    const past = await send(staff, ASSIGN, { areaIds: String(areaId), day: "2020-01-01", month });
    const same = await send(staff, ASSIGN, { areaIds: String(areaId), fromDay: day, day, month });
    const foreignAdd = await send(staff, ASSIGN, { areaIds: String(foreign), day, month });
    assert.equal(foreignAdd.status, 400);
    assert.match(foreignAdd.text, /could not be assigned/);

    assert.deepEqual([none.status, past.status, same.status], [400, 400, 400]);
    assert.deepEqual(await Area.upcomingDays(db.pool, other.rows[0].id, foreign, todayString()), []);
    assert.deepEqual(await daysOf(areaId), [day]);
    const customer = request.agent(server);
    assert.notEqual((await customer.post(ASSIGN).type("form").send({ areaIds: String(areaId), day })).status, 303);
});

test("the page offers the assign form, drop targets for editable days and a drag handle for assigned ones", async () => {
    await Area.addDays(db.pool, 1, areaId, [day]);

    const page = await staff.get(`/staff/areas?month=${month}`);

    assert.match(page.text, /action="\/staff\/areas\/calendar\/assign"/);
    assert.match(page.text, /name="areaIds" value="\d+"/);
    assert.ok(page.text.includes(`data-drop-day="${day}"`));
    assert.ok(page.text.includes(`data-from-day="${day}"`));
    assert.ok(page.text.includes(`data-move-day="${day}"`));
    assert.ok(page.text.includes('src="/js/areaCalendarDrag.js"'));
    assert.ok(!page.text.includes('data-drop-day="2020-01-01"'));
});

test("a refused assign keeps the ticked areas and the form open", async () => {
    const res = await send(staff, ASSIGN, { areaIds: String(areaId), day: "2020-01-01", month });

    assert.equal(res.status, 400);
    assert.match(res.text, new RegExp(`name="areaIds" value="${areaId}" checked`));
    assert.match(res.text, /<summary>Assign Several Areas/);
});

test("assigning areas that already have the day is a harmless repeat, not an error", async () => {
    await Area.addDays(db.pool, 1, areaId, [day]);

    const res = await send(staff, ASSIGN, { areaIds: String(areaId), day, month });

    assert.equal(res.status, 303);
    assert.deepEqual(await daysOf(areaId), [day]);
});

// The group a chip sits in is the cue for whether the area already has a day in the displayed month.
function groupOf(html, id) {
    const sections = html.split('<section class="area-chip-group"').slice(1);
    const hit = sections.find((section) => {
        return section.includes(`name="areaIds" value="${id}"`);
    });
    return hit?.match(/<h4[^>]*>([^<]+)<\/h4>/)?.[1];
}

test("areas with a day in the displayed month sit under Assigned, the rest under Not Yet Assigned", async () => {
    const other = await Area.create(db.pool, 1, "South");
    await Area.addDays(db.pool, 1, areaId, [day]);

    const page = await staff.get(`/staff/areas?month=${month}`);

    assert.equal(groupOf(page.text, areaId), "Assigned This Month");
    assert.equal(groupOf(page.text, other), "Not Yet Assigned This Month");
});

test("the groups follow the displayed month, and an empty group says so", async () => {
    await Area.addDays(db.pool, 1, areaId, [day]);
    const [year, monthNumber] = month.split("-").map(Number);
    const elsewhere = new Date(Date.UTC(year, monthNumber - 1 + 2, 1)).toISOString().slice(0, 7);

    const page = await staff.get(`/staff/areas?month=${elsewhere}`);

    assert.equal(groupOf(page.text, areaId), "Not Yet Assigned This Month");
    assert.match(page.text, /No areas assigned this month\./);
    assert.ok(page.text.includes('src="/js/keepPageState.js"'));
});

test("the filter box is offered but hidden until the script runs, and is never submitted", async () => {
    const page = await staff.get(`/staff/areas?month=${month}`);

    assert.match(page.text, /<div class="area-filter" data-area-filter hidden>/);
    assert.match(page.text, /<label for="area-filter-input">Filter Areas by Name<\/label>/);
    assert.ok(!/id="area-filter-input"[^>]*name=/.test(page.text));
    assert.ok(page.text.includes('src="/js/areaChipFilter.js"'));
});

test("a day shows its first three areas and folds the rest into a show-more section", async () => {
    const names = ["Delta", "Alpha", "Echo", "Bravo", "Charlie"];
    for (const name of names) {
        await Area.addDays(db.pool, 1, await Area.create(db.pool, 1, name), [day]);
    }
    await Area.addDays(db.pool, 1, areaId, [month + "-01"]);

    const page = await staff.get(`/staff/areas?month=${month}`);
    const cell = page.text.split(`data-drop-day="${day}"`)[1].split("</ol>")[0].split('<li class="calendar-day')[0];
    const [shown, folded] = cell.split('<li class="calendar-more">');

    assert.match(shown, /Alpha[\s\S]*Bravo[\s\S]*Charlie/);
    assert.ok(!/Delta|Echo/.test(shown));
    assert.match(folded, new RegExp(`<details id="more-${day}">`));
    assert.match(folded, /Show 2 more/);
    assert.match(folded, /Delta[\s\S]*Echo/);
    assert.equal((cell.match(/data-assignment/g) ?? []).length, 5);
});

test("a day with three areas or fewer has no show-more section", async () => {
    for (const name of ["Alpha", "Bravo"]) {
        await Area.addDays(db.pool, 1, await Area.create(db.pool, 1, name), [day]);
    }
    await Area.addDays(db.pool, 1, areaId, [day]);

    const page = await staff.get(`/staff/areas?month=${month}`);

    assert.ok(!page.text.includes('class="calendar-more"'));
    assert.ok(!page.text.includes(`id="more-${day}"`));
});

const thirdDay = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);

test("several areas are assigned to several dates in one post", async () => {
    const second = await Area.create(db.pool, 1, "South");

    const res = await send(staff, ASSIGN, {
        areaIds: [String(areaId), String(second)], days: [thirdDay, day, day], month,
    });

    assert.equal(res.status, 303);
    assert.ok(res.headers.location.includes(`month=${day.slice(0, 7)}`));
    assert.deepEqual(await daysOf(areaId), [day, thirdDay].sort());
    assert.deepEqual(await daysOf(second), [day, thirdDay].sort());
});

test("the single date field still works alone, and joins the list when both are sent", async () => {
    const second = await Area.create(db.pool, 1, "South");

    await send(staff, ASSIGN, { areaIds: String(areaId), day, month });
    await send(staff, ASSIGN, { areaIds: String(second), days: [thirdDay], day, month });

    assert.deepEqual(await daysOf(areaId), [day]);
    assert.deepEqual(await daysOf(second), [day, thirdDay].sort());
});

test("adding one area to several dates adds each once, and removing still takes exactly one date", async () => {
    const action = "/staff/areas/calendar/days";

    const added = await send(staff, action, { areaId, days: [day, thirdDay], month, operation: "add" });
    assert.equal(added.status, 303);
    assert.deepEqual(await daysOf(areaId), [day, thirdDay].sort());

    const refused = await send(staff, action, { areaId, days: [day, thirdDay], month, operation: "remove" });
    assert.equal(refused.status, 400);
    assert.match(refused.text, /Choose one date to remove\./);
    assert.deepEqual(await daysOf(areaId), [day, thirdDay].sort());

    const removed = await send(staff, action, { areaId, day: thirdDay, month, operation: "remove" });
    assert.equal(removed.status, 303);
    assert.deepEqual(await daysOf(areaId), [day]);
});

test("one bad date refuses the whole submit, names the date, and keeps the list on the page", async () => {
    const second = await Area.create(db.pool, 1, "South");

    for (const [action, fields] of [
        [ASSIGN, { areaIds: [String(areaId), String(second)] }],
        ["/staff/areas/calendar/days", { areaId, operation: "add" }],
    ]) {
        const res = await send(staff, action, { ...fields, days: [day, "2020-01-01", thirdDay], month });

        assert.equal(res.status, 400);
        assert.match(res.text, /2020-01-01: Choose a date that is today or later\./);
        assert.ok(res.text.includes(`name="days" value="${thirdDay}"`));
    }

    assert.deepEqual(await daysOf(areaId), []);
    assert.deepEqual(await daysOf(second), []);
});

test("a move still takes exactly one day, and too many dates or assignments are refused", async () => {
    await Area.addDays(db.pool, 1, areaId, [day]);

    const move = await send(staff, ASSIGN, { areaIds: String(areaId), fromDay: day, days: [later, thirdDay], month });
    assert.equal(move.status, 400);
    assert.match(move.text, /Choose one day to move to\./);
    assert.deepEqual(await daysOf(areaId), [day]);

    const manyDates = Array.from({ length: 32 }, (_, index) => {
        return new Date(Date.now() + (index + 1) * 86400000).toISOString().slice(0, 10);
    });
    const tooManyDates = await send(staff, ASSIGN, { areaIds: String(areaId), days: manyDates, month });
    assert.equal(tooManyDates.status, 400);
    assert.match(tooManyDates.text, /at most 31 dates/);

    const manyAreas = Array.from({ length: 40 }, (_, index) => {
        return String(index + 1);
    });
    const tooManyPairs = await send(staff, ASSIGN, { areaIds: manyAreas, days: manyDates.slice(0, 30), month });
    assert.equal(tooManyPairs.status, 400);
    assert.match(tooManyPairs.text, /at most 1000 assignments/);
});

test("both forms offer the date list and load its script", async () => {
    const page = await staff.get(`/staff/areas?month=${month}`);

    assert.equal((page.text.match(/data-date-list/g) ?? []).length, 2);
    assert.ok(page.text.includes('src="/js/dateList.js"'));
});
