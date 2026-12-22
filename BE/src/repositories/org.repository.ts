import { getDb } from "../db/index.js";
import { isUuid, iso } from "../db/values.js";
import type { Organization, Member, MemberRole } from "../types.js";

interface OrgRow {
  id: string;
  name: string;
  description: string;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface MemberRow {
  id: string;
  organization_id: string;
  user_id: string;
  username: string;
  role: MemberRole;
  created_at: Date | string;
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
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapMember(row: MemberRow): Member {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    createdAt: iso(row.created_at),
  };
}

export const orgRepo = {
  /** Creates the organization and makes the creator its first admin, in one transaction. */
  async create(input: { id: string; name: string; description: string; createdBy: string }): Promise<Organization> {
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.query("INSERT INTO organizations (id, name, description, created_by) VALUES ($1, $2, $3, $4)", [
        input.id,
        input.name,
        input.description,
        input.createdBy,
      ]);
      await tx.query(
        "INSERT INTO organization_members (id, organization_id, user_id, role) VALUES (gen_random_uuid(), $1, $2, 'admin')",
        [input.id, input.createdBy],
      );
    });
    return (await this.findById(input.id))!;
  },

  /** Case-insensitive name lookup among organizations created by one user. */
  async findByNameForOwner(name: string, ownerId: string): Promise<Organization | null> {
    if (!isUuid(ownerId)) return null;
    const rows = await getDb().query<OrgRow>(
      "SELECT * FROM organizations WHERE created_by = $1 AND lower(name) = lower($2)",
      [ownerId, name],
    );
    return rows[0] ? mapOrg(rows[0]) : null;
  },

  async findById(id: string): Promise<Organization | null> {
    if (!isUuid(id)) return null;
    const rows = await getDb().query<OrgRow>("SELECT * FROM organizations WHERE id = $1", [id]);
    return rows[0] ? mapOrg(rows[0]) : null;
  },

  /** Organizations the user is a member of. */
  async listForUser(userId: string): Promise<Organization[]> {
    if (!isUuid(userId)) return [];
    const rows = await getDb().query<OrgRow>(
      `SELECT o.* FROM organizations o
       JOIN organization_members m ON m.organization_id = o.id
       WHERE m.user_id = $1 ORDER BY o.created_at DESC`,
      [userId],
    );
    return rows.map(mapOrg);
  },

  async update(id: string, name: string, description: string): Promise<Organization | null> {
    await getDb().query("UPDATE organizations SET name = $1, description = $2, updated_at = now() WHERE id = $3", [
      name,
      description,
      id,
    ]);
    return this.findById(id);
  },

  async delete(id: string): Promise<void> {
    await getDb().query("DELETE FROM organizations WHERE id = $1", [id]);
  },

  // --- members ---
  async findMembership(orgId: string, userId: string): Promise<Member | null> {
    if (!isUuid(orgId) || !isUuid(userId)) return null;
    const rows = await getDb().query<MemberRow>(`${MEMBER_SELECT} WHERE m.organization_id = $1 AND m.user_id = $2`, [
      orgId,
      userId,
    ]);
    return rows[0] ? mapMember(rows[0]) : null;
  },

  async listMembers(orgId: string): Promise<Member[]> {
    const rows = await getDb().query<MemberRow>(
      `${MEMBER_SELECT} WHERE m.organization_id = $1 ORDER BY m.role DESC, m.created_at ASC`,
      [orgId],
    );
    return rows.map(mapMember);
  },

  async isAdmin(orgId: string, userId: string): Promise<boolean> {
    if (!isUuid(orgId) || !isUuid(userId)) return false;
    const rows = await getDb().query(
      "SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id = $2 AND role = 'admin'",
      [orgId, userId],
    );
    return rows.length > 0;
  },

  async countAdmins(orgId: string): Promise<number> {
    const rows = await getDb().query<{ c: number }>(
      "SELECT COUNT(*)::int AS c FROM organization_members WHERE organization_id = $1 AND role = 'admin'",
      [orgId],
    );
    return rows[0].c;
  },

  async addMember(input: { id: string; orgId: string; userId: string; role: MemberRole }): Promise<Member> {
    await getDb().query(
      "INSERT INTO organization_members (id, organization_id, user_id, role) VALUES ($1, $2, $3, $4)",
      [input.id, input.orgId, input.userId, input.role],
    );
    return (await this.findMembership(input.orgId, input.userId))!;
  },

  async removeMember(orgId: string, userId: string): Promise<void> {
    await getDb().query("DELETE FROM organization_members WHERE organization_id = $1 AND user_id = $2", [orgId, userId]);
  },

  /** Aggregate stats across all organizations a user belongs to. */
  async summaryForUser(userId: string): Promise<{ organizations: number; members: number; open: number; done: number }> {
    const db = getDb();
    if (!isUuid(userId)) return { organizations: 0, members: 0, open: 0, done: 0 };
    const orgRows = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM organization_members WHERE user_id = $1",
      [userId],
    );
    const orgIds = orgRows.map((o) => o.organization_id);
    if (orgIds.length === 0) return { organizations: 0, members: 0, open: 0, done: 0 };

    const members = await db.query<{ c: number }>(
      "SELECT COUNT(DISTINCT user_id)::int AS c FROM organization_members WHERE organization_id = ANY($1::uuid[])",
      [orgIds],
    );
    const boards = await db.query<{ id: string }>("SELECT id FROM boards WHERE organization_id = ANY($1::uuid[])", [orgIds]);
    const boardIds = boards.map((b) => b.id);

    let open = 0;
    let done = 0;
    if (boardIds.length) {
      const counts = await db.query<{ status: string; c: number }>(
        "SELECT status, COUNT(*)::int AS c FROM cards WHERE board_id = ANY($1::uuid[]) GROUP BY status",
        [boardIds],
      );
      for (const row of counts) {
        if (row.status === "done") done += row.c;
        else open += row.c;
      }
    }

    return { organizations: orgIds.length, members: members[0].c, open, done };
  },
};
