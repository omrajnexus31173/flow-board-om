import crypto from "node:crypto";
import { getDb } from "../db/index.js";
import type { Organization, Member, MemberRole } from "../types.js";

interface OrgRow {
  id: string;
  name: string;
  description: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface MemberRow {
  id: string;
  organization_id: string;
  user_id: string;
  username: string;
  role: MemberRole;
  created_at: string;
}

const MEMBER_SELECT = `
  SELECT m.id, m.organization_id, m.user_id, u.username, m.role, m.created_at
  FROM organization_members m
  JOIN users u ON u.id = m.user_id`;

function mapOrg(row: OrgRow): Organization {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMember(row: MemberRow): Member {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    createdAt: row.created_at,
  };
}

export const orgRepo = {
  /** Creates the organization and makes the creator its first admin, atomically. */
  create(input: { id: string; name: string; description: string; createdBy: string }): Organization {
    const db = getDb();
    db.transaction(() => {
      db.prepare("INSERT INTO organizations (id, name, description, created_by) VALUES (?, ?, ?, ?)").run(
        input.id,
        input.name,
        input.description,
        input.createdBy,
      );
      db.prepare(
        "INSERT INTO organization_members (id, organization_id, user_id, role) VALUES (?, ?, ?, 'admin')",
      ).run(crypto.randomUUID(), input.id, input.createdBy);
    })();
    return this.findById(input.id)!;
  },

  /** Case-insensitive name lookup among organizations created by one user. */
  findByNameForOwner(name: string, ownerId: string): Organization | null {
    const row = getDb()
      .prepare("SELECT * FROM organizations WHERE created_by = ? AND lower(name) = lower(?)")
      .get(ownerId, name) as OrgRow | undefined;
    return row ? mapOrg(row) : null;
  },

  findById(id: string): Organization | null {
    const row = getDb().prepare("SELECT * FROM organizations WHERE id = ?").get(id) as OrgRow | undefined;
    return row ? mapOrg(row) : null;
  },

  /** Organizations the user is a member of. */
  listForUser(userId: string): Organization[] {
    const rows = getDb()
      .prepare(
        `SELECT o.* FROM organizations o
         JOIN organization_members m ON m.organization_id = o.id
         WHERE m.user_id = ? ORDER BY o.created_at DESC`,
      )
      .all(userId) as OrgRow[];
    return rows.map(mapOrg);
  },

  update(id: string, name: string, description: string): Organization | null {
    getDb()
      .prepare("UPDATE organizations SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?")
      .run(name, description, id);
    return this.findById(id);
  },

  delete(id: string): void {
    getDb().prepare("DELETE FROM organizations WHERE id = ?").run(id);
  },

  // --- members ---
  findMembership(orgId: string, userId: string): Member | null {
    const row = getDb()
      .prepare(`${MEMBER_SELECT} WHERE m.organization_id = ? AND m.user_id = ?`)
      .get(orgId, userId) as MemberRow | undefined;
    return row ? mapMember(row) : null;
  },

  listMembers(orgId: string): Member[] {
    const rows = getDb()
      .prepare(`${MEMBER_SELECT} WHERE m.organization_id = ? ORDER BY m.role DESC, m.created_at ASC`)
      .all(orgId) as MemberRow[];
    return rows.map(mapMember);
  },

  isAdmin(orgId: string, userId: string): boolean {
    return Boolean(
      getDb()
        .prepare("SELECT 1 FROM organization_members WHERE organization_id = ? AND user_id = ? AND role = 'admin'")
        .get(orgId, userId),
    );
  },

  countAdmins(orgId: string): number {
    const row = getDb()
      .prepare("SELECT COUNT(*) AS c FROM organization_members WHERE organization_id = ? AND role = 'admin'")
      .get(orgId) as { c: number };
    return row.c;
  },

  addMember(input: { id: string; orgId: string; userId: string; role: MemberRole }): Member {
    getDb()
      .prepare("INSERT INTO organization_members (id, organization_id, user_id, role) VALUES (?, ?, ?, ?)")
      .run(input.id, input.orgId, input.userId, input.role);
    return this.findMembership(input.orgId, input.userId)!;
  },

  removeMember(orgId: string, userId: string): void {
    getDb()
      .prepare("DELETE FROM organization_members WHERE organization_id = ? AND user_id = ?")
      .run(orgId, userId);
  },

  /** Aggregate stats across all organizations a user belongs to. */
  summaryForUser(userId: string): { organizations: number; members: number; open: number; done: number } {
    const db = getDb();
    const orgIds = (
      db.prepare("SELECT organization_id FROM organization_members WHERE user_id = ?").all(userId) as {
        organization_id: string;
      }[]
    ).map((o) => o.organization_id);
    if (orgIds.length === 0) return { organizations: 0, members: 0, open: 0, done: 0 };

    const orgPh = orgIds.map(() => "?").join(",");
    const memberCount = db
      .prepare(`SELECT COUNT(DISTINCT user_id) AS c FROM organization_members WHERE organization_id IN (${orgPh})`)
      .get(...orgIds) as { c: number };

    const boardIds = (
      db.prepare(`SELECT id FROM boards WHERE organization_id IN (${orgPh})`).all(...orgIds) as { id: string }[]
    ).map((b) => b.id);

    let open = 0;
    let done = 0;
    if (boardIds.length) {
      const boardPh = boardIds.map(() => "?").join(",");
      const counts = db
        .prepare(`SELECT status, COUNT(*) AS c FROM cards WHERE board_id IN (${boardPh}) GROUP BY status`)
        .all(...boardIds) as { status: string; c: number }[];
      for (const row of counts) {
        if (row.status === "done") done += row.c;
        else open += row.c;
      }
    }

    return { organizations: orgIds.length, members: memberCount.c, open, done };
  },
};
