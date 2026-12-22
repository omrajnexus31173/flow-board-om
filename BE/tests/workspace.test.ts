import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { app, freshDb, registerUser, auth, type TestUser } from "./helpers.js";
import { getDb } from "../src/db/index.js";

beforeEach(async () => {
  await freshDb();
});

async function createOrg(user: TestUser, name = `Org ${Math.random().toString(36).slice(2, 8)}`) {
  const res = await request(app).post("/api/org/create").set(auth(user)).send({ orgName: name, description: "desc" });
  expect(res.status).toBe(201);
  return res.body.organization as { id: string; orgName: string };
}

async function createBoard(user: TestUser, orgId: string, name = "Sprint") {
  const res = await request(app).post(`/api/board/${orgId}`).set(auth(user)).send({ name, description: "" });
  expect(res.status).toBe(201);
  return res.body.board as { id: string };
}

async function createCard(user: TestUser, boardId: string, title = "Task") {
  const res = await request(app).post(`/api/card/${boardId}`).set(auth(user)).send({ title, description: "details" });
  expect(res.status).toBe(201);
  return res.body.card as { id: string; status: string };
}

describe("organizations", () => {
  it("creates an organization with the creator as admin and lists it", async () => {
    const owner = await registerUser("owner");
    const org = await createOrg(owner, "Acme");
    const list = await request(app).get("/api/org/").set(auth(owner));
    expect(list.body.organizations.map((o: any) => o.id)).toContain(org.id);
    const members = await request(app).get(`/api/org/${org.id}/members`).set(auth(owner));
    expect(members.body.members).toHaveLength(1);
    expect(members.body.members[0].role).toBe("admin");
  });

  it("returns a dashboard summary for the user", async () => {
    const owner = await registerUser("sum");
    const org = await createOrg(owner);
    const board = await createBoard(owner, org.id);
    const card = await createCard(owner, board.id);
    await request(app).patch(`/api/card/${card.id}/status`).set(auth(owner)).send({ status: "done" });
    const summary = await request(app).get("/api/org/dashboard/summary").set(auth(owner));
    expect(summary.body).toEqual({ organizations: 1, members: 1, open: 0, done: 1 });
  });

  it("invites a registered user by username and lets them see the org", async () => {
    const owner = await registerUser("boss");
    const guest = await registerUser("guest");
    const org = await createOrg(owner);
    const notYet = await request(app).get(`/api/org/${org.id}`).set(auth(guest));
    expect(notYet.status).toBe(404);

    const invite = await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: guest.username });
    expect(invite.status).toBe(201);
    expect(invite.body.member.role).toBe("user");

    const seen = await request(app).get(`/api/org/${org.id}`).set(auth(guest));
    expect(seen.status).toBe(200);
  });

  it("rejects inviting an unknown username (404) or an existing member (409)", async () => {
    const owner = await registerUser("own2");
    const guest = await registerUser("gst2");
    const org = await createOrg(owner);
    const unknown = await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: "nobody_here_123" });
    expect(unknown.status).toBe(404);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: guest.username });
    const dup = await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: guest.username });
    expect(dup.status).toBe(409);
  });

  it("prevents a regular member from inviting or removing others", async () => {
    const owner = await registerUser("own3");
    const member = await registerUser("mem3");
    const other = await registerUser("oth3");
    const org = await createOrg(owner);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: other.username });

    const invite = await request(app).post(`/api/org/${org.id}/invite`).set(auth(member)).send({ username: registerNameOf(other) });
    expect(invite.status).toBe(403);

    const removeOther = await request(app).delete(`/api/org/${org.id}/${other.id}`).set(auth(member));
    expect(removeOther.status).toBe(403);
  });

  it("removes a member when authorized and refuses to remove the last admin", async () => {
    const owner = await registerUser("own4");
    const member = await registerUser("mem4");
    const org = await createOrg(owner);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });

    const removed = await request(app).delete(`/api/org/${org.id}/${member.id}`).set(auth(owner));
    expect(removed.status).toBe(204);
    const gone = await request(app).get(`/api/org/${org.id}`).set(auth(member));
    expect(gone.status).toBe(404);

    const lastAdmin = await request(app).delete(`/api/org/${org.id}/${owner.id}`).set(auth(owner));
    expect(lastAdmin.status).toBe(409);
  });

  it("updates org details (admin only) and rejects duplicate names", async () => {
    const owner = await registerUser("own5");
    const member = await registerUser("mem5");
    const org = await createOrg(owner, "Original");
    await createOrg(owner, "Taken");
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });

    const forbidden = await request(app).patch(`/api/org/${org.id}`).set(auth(member)).send({ orgName: "Hacked" });
    expect(forbidden.status).toBe(403);
    const dup = await request(app).patch(`/api/org/${org.id}`).set(auth(owner)).send({ orgName: "Taken" });
    expect(dup.status).toBe(409);
    const ok = await request(app).patch(`/api/org/${org.id}`).set(auth(owner)).send({ orgName: "Renamed" });
    expect(ok.status).toBe(200);
    expect(ok.body.organization.orgName).toBe("Renamed");
  });

  it("scopes organization names to their creator (case-insensitive)", async () => {
    const a = await registerUser("scopeA");
    const b = await registerUser("scopeB");
    const first = await request(app).post("/api/org/create").set(auth(a)).send({ orgName: "Shared Name" });
    expect(first.status).toBe(201);
    // Another user may use the same name; the response must not reveal that it exists for someone else.
    const other = await request(app).post("/api/org/create").set(auth(b)).send({ orgName: "shared name" });
    expect(other.status).toBe(201);
    const dup = await request(app).post("/api/org/create").set(auth(a)).send({ orgName: "SHARED NAME" });
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).not.toMatch(/exists/i);
  });

  it("rejects an organization name over 80 characters", async () => {
    const owner = await registerUser("own6");
    const res = await request(app).post("/api/org/create").set(auth(owner)).send({ orgName: "x".repeat(81) });
    expect(res.status).toBe(400);
  });

  it("denies access to an organization for users outside it (cross-user isolation)", async () => {
    const owner = await registerUser("own7");
    const stranger = await registerUser("str7");
    const org = await createOrg(owner);
    const board = await createBoard(owner, org.id);
    expect((await request(app).get(`/api/org/${org.id}`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).get(`/api/org/${org.id}/members`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).post(`/api/board/${org.id}`).set(auth(stranger)).send({ name: "x" })).status).toBe(404);
    expect((await request(app).get(`/api/board/${org.id}/list`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).delete(`/api/board/${board.id}`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).delete(`/api/org/${org.id}`).set(auth(stranger))).status).toBe(404);
  });

  it("deletes an organization (admin only) and cascades to members, boards, and cards", async () => {
    const owner = await registerUser("own8");
    const member = await registerUser("mem8");
    const org = await createOrg(owner);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });
    const board = await createBoard(owner, org.id);
    await createCard(owner, board.id);

    expect((await request(app).delete(`/api/org/${org.id}`).set(auth(member))).status).toBe(403);
    expect((await request(app).delete(`/api/org/${org.id}`).set(auth(owner))).status).toBe(204);

    const db = getDb();
    const count = async (sql: string, id: string) => (await db.query<{ c: number }>(sql, [id]))[0].c;
    expect(await count("SELECT COUNT(*)::int AS c FROM organizations WHERE id = $1", org.id)).toBe(0);
    expect(await count("SELECT COUNT(*)::int AS c FROM organization_members WHERE organization_id = $1", org.id)).toBe(0);
    expect(await count("SELECT COUNT(*)::int AS c FROM boards WHERE organization_id = $1", org.id)).toBe(0);
    expect(await count("SELECT COUNT(*)::int AS c FROM cards WHERE board_id = $1", board.id)).toBe(0);
  });
});

describe("boards", () => {
  it("creates multiple boards and lists them for the organization", async () => {
    const owner = await registerUser("bd1");
    const org = await createOrg(owner);
    await createBoard(owner, org.id, "Alpha");
    await createBoard(owner, org.id, "Beta");
    const list = await request(app).get(`/api/board/${org.id}/list`).set(auth(owner));
    expect(list.status).toBe(200);
    expect(list.body.boards.map((b: any) => b.name).sort()).toEqual(["Alpha", "Beta"]);
  });

  it("lets members view boards but only admins delete them", async () => {
    const owner = await registerUser("bd2");
    const member = await registerUser("bm2");
    const org = await createOrg(owner);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });
    const board = await createBoard(owner, org.id);
    expect((await request(app).get(`/api/board/${org.id}/list`).set(auth(member))).status).toBe(200);
    expect((await request(app).delete(`/api/board/${board.id}`).set(auth(member))).status).toBe(403);
    expect((await request(app).delete(`/api/board/${board.id}`).set(auth(owner))).status).toBe(204);
    const list = await request(app).get(`/api/board/${org.id}/list`).set(auth(owner));
    expect(list.body.boards).toHaveLength(0);
  });

  it("rejects cross-organization access to boards", async () => {
    const a = await registerUser("bdA");
    const b = await registerUser("bdB");
    const orgA = await createOrg(a);
    const orgB = await createOrg(b);
    const boardA = await createBoard(a, orgA.id);
    // B tries to read A's board list, create a board in A, read a board of A, and delete it.
    expect((await request(app).get(`/api/board/${orgA.id}/list`).set(auth(b))).status).toBe(404);
    expect((await request(app).post(`/api/board/${orgA.id}`).set(auth(b)).send({ name: "x" })).status).toBe(404);
    expect((await request(app).get(`/api/board/item/${boardA.id}`).set(auth(b))).status).toBe(404);
    expect((await request(app).delete(`/api/board/${boardA.id}`).set(auth(b))).status).toBe(404);
    // B's own org still works.
    expect((await request(app).get(`/api/board/${orgB.id}/list`).set(auth(b))).status).toBe(200);
  });
});

describe("cards", () => {
  it("creates a card in Up Next, edits it, changes status, and deletes it", async () => {
    const owner = await registerUser("cd1");
    const org = await createOrg(owner);
    const board = await createBoard(owner, org.id);
    const card = await createCard(owner, board.id, "Write spec");
    expect(card.status).toBe("up_next");

    const edit = await request(app).patch(`/api/card/${card.id}`).set(auth(owner)).send({ title: "Write final spec", description: "updated" });
    expect(edit.status).toBe(200);
    expect(edit.body.card.title).toBe("Write final spec");
    expect(edit.body.card.description).toBe("updated");

    const move = await request(app).patch(`/api/card/${card.id}/status`).set(auth(owner)).send({ status: "in_progress" });
    expect(move.status).toBe(200);
    expect(move.body.card.status).toBe("in_progress");

    const bad = await request(app).patch(`/api/card/${card.id}/status`).set(auth(owner)).send({ status: "blocked" });
    expect(bad.status).toBe(400);

    const list = await request(app).get(`/api/card/${board.id}/list`).set(auth(owner));
    expect(list.body.cards).toHaveLength(1);
    expect(list.body.cards[0].status).toBe("in_progress");

    expect((await request(app).delete(`/api/card/${card.id}`).set(auth(owner))).status).toBe(204);
    const after = await request(app).get(`/api/card/${board.id}/list`).set(auth(owner));
    expect(after.body.cards).toHaveLength(0);
  });

  it("lets members create and move cards but only the creator or an admin can delete", async () => {
    const owner = await registerUser("cd2");
    const member = await registerUser("cm2");
    const other = await registerUser("co2");
    const org = await createOrg(owner);
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: member.username });
    await request(app).post(`/api/org/${org.id}/invite`).set(auth(owner)).send({ username: other.username });
    const board = await createBoard(owner, org.id);

    const card = await createCard(member, board.id, "Member card");
    expect((await request(app).patch(`/api/card/${card.id}/status`).set(auth(owner)).send({ status: "done" })).status).toBe(200);
    expect((await request(app).delete(`/api/card/${card.id}`).set(auth(other))).status).toBe(403);
    expect((await request(app).delete(`/api/card/${card.id}`).set(auth(member))).status).toBe(204);
  });

  it("denies card operations to users outside the board's organization", async () => {
    const owner = await registerUser("cd3");
    const stranger = await registerUser("cs3");
    const org = await createOrg(owner);
    const board = await createBoard(owner, org.id);
    const card = await createCard(owner, board.id);
    expect((await request(app).get(`/api/card/${board.id}/list`).set(auth(stranger))).status).toBe(404);
    expect((await request(app).post(`/api/card/${board.id}`).set(auth(stranger)).send({ title: "x" })).status).toBe(404);
    expect((await request(app).patch(`/api/card/${card.id}/status`).set(auth(stranger)).send({ status: "done" })).status).toBe(404);
    expect((await request(app).delete(`/api/card/${card.id}`).set(auth(stranger))).status).toBe(404);
  });

  it("cascades card deletion when the board is deleted", async () => {
    const owner = await registerUser("cd4");
    const org = await createOrg(owner);
    const board = await createBoard(owner, org.id);
    const card = await createCard(owner, board.id);
    expect((await request(app).delete(`/api/board/${board.id}`).set(auth(owner))).status).toBe(204);
    const [row] = await getDb().query("SELECT id FROM cards WHERE id = $1", [card.id]);
    expect(row).toBeUndefined();
  });

  it("returns structured errors with a stable shape", async () => {
    const owner = await registerUser("cd5");
    const res = await request(app).post("/api/card/does-not-exist").set(auth(owner)).send({ title: "x" });
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: "not_found", message: expect.any(String) });
  });
});

function registerNameOf(u: TestUser) {
  return u.username;
}
