import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Building2, Kanban, LayoutDashboard, Plus, Trash2, Users, UserPlus, Pencil, LogOut } from "lucide-react";
import { api, errorMessage, type Board, type DashboardSummary, type Member, type Organization } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useWorkspace } from "../../lib/workspace";
import { useDocumentTitle } from "../../lib/use-document-title";
import { Alert, Avatar, ConfirmDialog, EmptyState, Field, Modal, Skeleton, Spinner } from "../../components/ui";

const ORG_NAME_MAX = 80;
const DESC_MAX = 500;
const USERNAME_RE = /^[A-Za-z0-9_.-]+$/;

/* ------------------------------ Dashboard ------------------------------ */

export function Dashboard() {
  useDocumentTitle("Dashboard — Flow Board");
  const { user } = useAuth();
  const { orgs, loading: orgsLoading, error: orgsError, reloadOrgs, setActiveOrgId } = useWorkspace();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadSummary = useCallback(() => {
    setSummaryError(null);
    api
      .dashboardSummary()
      .then(setSummary)
      .catch((err) => setSummaryError(errorMessage(err, "Could not load your summary.")));
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const stats = [
    { label: "Organizations", value: summary?.organizations, icon: Building2 },
    { label: "Team members", value: summary?.members, icon: Users },
    { label: "Open cards", value: summary?.open, icon: Kanban },
    { label: "Completed cards", value: summary?.done, icon: LayoutDashboard },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Workspace"
        title={`Hi ${user?.username ?? "there"}, here's your flow`}
        description="A snapshot of your organizations, teammates and cards across every board."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New organization
          </button>
        }
      />

      {summaryError && (
        <div className="mb-6">
          <Alert>
            {summaryError}{" "}
            <button type="button" className="font-semibold underline" onClick={loadSummary}>Retry</button>
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card-surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">{s.label}</span>
              <s.icon className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            {s.value === undefined && !summaryError ? (
              <Skeleton className="mt-3 h-8 w-16" />
            ) : (
              <p className="mt-2 font-display text-3xl font-semibold">{s.value ?? "–"}</p>
            )}
          </div>
        ))}
      </div>

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl">Your organizations</h2>
          <Link to="/app/organizations" className="text-sm font-semibold text-primary hover:underline">View all</Link>
        </div>
        {orgsLoading ? (
          <OrgSkeleton />
        ) : orgsError ? (
          <EmptyState icon={Building2} title="Could not load organizations" description={orgsError} action={<button type="button" className="btn-secondary" onClick={reloadOrgs}>Try again</button>} />
        ) : orgs.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Create your first organization"
            description="Organizations hold your boards and team. Start one, then invite teammates by username."
            action={<button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New organization</button>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orgs.map((o) => (
              <Link
                key={o.id}
                to={`/app/organizations/${o.id}`}
                onClick={() => setActiveOrgId(o.id)}
                className="card-surface group flex flex-col p-5 transition-shadow hover:shadow-pop"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft font-semibold text-primary">{o.orgName.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 truncate font-semibold group-hover:text-primary">{o.orgName}</span>
                </div>
                <p className="mt-3 line-clamp-2 min-h-10 text-sm text-muted">{o.description || "No description yet."}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <CreateOrgModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(org) => {
          setCreateOpen(false);
          setActiveOrgId(org.id);
          reloadOrgs();
          loadSummary();
    }}
      />
    </PageContainer>
  );
}

function OrgSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading organizations">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card-surface p-5">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="mt-4 h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

/* --------------------------- Organizations --------------------------- */

export function Organizations() {
  useDocumentTitle("Organizations — Flow Board");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { orgs, loading, error, reloadOrgs, setActiveOrgId } = useWorkspace();
  const [createOpen, setCreateOpen] = useState(params.get("new") === "1");

  useEffect(() => {
    if (params.get("new") === "1") {
      setCreateOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Organizations"
        title="Your organizations"
        description="Each organization groups boards and members. Open one to manage its team and boards."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New organization
          </button>
        }
      />
      {loading ? (
        <OrgSkeleton />
      ) : error ? (
        <EmptyState icon={Building2} title="Could not load organizations" description={error} action={<button type="button" className="btn-secondary" onClick={reloadOrgs}>Try again</button>} />
      ) : orgs.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No organizations yet"
          description="Create an organization for your team or project. You will be its admin."
          action={<button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create organization</button>}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orgs.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  setActiveOrgId(o.id);
                  navigate(`/app/organizations/${o.id}`);
                }}
                className="card-surface h-full w-full p-5 text-left transition-shadow hover:shadow-pop"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft font-semibold text-primary">{o.orgName.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 truncate font-semibold">{o.orgName}</span>
                </span>
                <span className="mt-3 line-clamp-2 block min-h-10 text-sm text-muted">{o.description || "No description yet."}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <CreateOrgModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(org) => {
          setCreateOpen(false);
          setActiveOrgId(org.id);
          navigate(`/app/organizations/${org.id}`);
        }}
      />
    </PageContainer>
  );
}

function CreateOrgModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (org: Organization) => void }) {
  const { reloadOrgs } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setNameError(undefined);
      setError(null);
    }
  }, [open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setNameError("Give your organization a name.");
    if (n.length > ORG_NAME_MAX) return setNameError(`Name must be ${ORG_NAME_MAX} characters or fewer.`);
    if (description.trim().length > DESC_MAX) return setError(`Description must be ${DESC_MAX} characters or fewer.`);
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createOrg({ orgName: n, description: description.trim() });
      await reloadOrgs();
      onCreated(res.organization);
    } catch (err) {
      setError(errorMessage(err, "The organization could not be created."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New organization"
      description="You will be the admin. You can invite teammates and create boards afterwards."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="create-org-form" className="btn-primary" disabled={submitting}>
            {submitting && <Spinner />} Create organization
          </button>
        </>
      }
    >
      <form id="create-org-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field label="Name" htmlFor="org-name" error={nameError} hint={`Up to ${ORG_NAME_MAX} characters.`}>
          <input id="org-name" className="input" value={name} autoFocus aria-invalid={!!nameError} onChange={(e) => setName(e.target.value)} placeholder="e.g. Northwind Studio" />
        </Field>
        <Field label="Description" htmlFor="org-description" hint={`Optional. Up to ${DESC_MAX} characters.`}>
          <textarea id="org-description" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

/* ----------------------------- Org detail ----------------------------- */

export function OrganizationDetail() {
  const { orgId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { reloadOrgs, setActiveOrgId, bumpBoards } = useWorkspace();
  const [org, setOrg] = useState<Organization | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useDocumentTitle(org ? `${org.orgName} — Flow Board` : "Organization — Flow Board");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, b, m] = await Promise.all([api.getOrg(orgId), api.listBoards(orgId), api.listMembers(orgId)]);
      setOrg(o.organization);
      setBoards(b.boards);
      setMembers(m.members);
      setActiveOrgId(orgId);
    } catch (err) {
      setError(errorMessage(err, "This organization could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [orgId, setActiveOrgId]);

  useEffect(() => {
    load();
  }, [load]);

  const me = members.find((m) => m.userId.id === user?.id);
  const isAdmin = me?.role === "admin";

  if (loading) {
    return (
      <PageContainer>
        <div role="status" aria-label="Loading organization" className="space-y-6">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-5 w-96 max-w-full" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (error || !org) {
    return (
      <PageContainer>
        <EmptyState
          icon={Building2}
          title="Organization not found"
          description={error ?? "It may have been deleted, or you no longer have access."}
          action={<Link to="/app/organizations" className="btn-secondary">Back to organizations</Link>}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {notice && (
        <div className="mb-6">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      )}
      <PageHeader
        eyebrow="Organization"
        title={org.orgName}
        description={org.description || "No description yet."}
        actions={
          isAdmin ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
              </button>
              <button type="button" className="btn-ghost text-danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
              </button>
            </>
          ) : (
            <LeaveButton orgId={orgId} userId={user?.id ?? ""} onLeft={async () => { await reloadOrgs(); navigate("/app/organizations"); }} onError={(t) => setNotice({ tone: "error", text: t })} />
          )
        }
      />

      <div className="grid gap-8 xl:grid-cols-[1.5fr_1fr]">
        {/* Boards */}
        <section aria-labelledby="boards-heading">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="boards-heading" className="text-xl">Boards</h2>
            <button type="button" className="btn-primary btn-sm" onClick={() => setBoardOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New board
            </button>
          </div>
          {boards.length === 0 ? (
            <EmptyState icon={Kanban} title="No boards yet" description="Boards hold the cards for one project or workflow. Create the first one." action={<button type="button" className="btn-primary" onClick={() => setBoardOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Create board</button>} />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {boards.map((b) => (
                <li key={b.id} className="card-surface group relative p-5 transition-shadow hover:shadow-pop">
                  <Link to={`/app/organizations/${orgId}/boards/${b.id}`} className="block after:absolute after:inset-0 after:rounded-lg">
                    <span className="flex items-center gap-2 font-semibold group-hover:text-primary">
                      <Kanban className="h-4 w-4 text-primary" aria-hidden="true" /> {b.name}
                    </span>
                    <span className="mt-2 line-clamp-2 block min-h-10 text-sm text-muted">{b.description || "Three columns: Up Next, In Progress, Done."}</span>
                  </Link>
                  {isAdmin && (
                    <DeleteBoardButton boardId={b.id} boardName={b.name} onDone={() => { bumpBoards(); setBoards((list) => list.filter((x) => x.id !== b.id)); setNotice({ tone: "success", text: `Board “${b.name}” was deleted.` }); }} onError={(t) => setNotice({ tone: "error", text: t })} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Members */}
        <section aria-labelledby="members-heading">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="members-heading" className="text-xl">Team <span className="text-muted">({members.length})</span></h2>
          </div>
          {isAdmin && <InviteForm orgId={orgId} onInvited={(m) => { setMembers((list) => [...list, m]); setNotice({ tone: "success", text: `${m.username} joined the organization.` }); }} onError={(t) => setNotice({ tone: "error", text: t })} />}
          <ul className="card-surface mt-4 divide-y divide-line">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={m.username} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{m.username}{m.userId.id === user?.id && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}</p>
                  <p className="text-xs capitalize text-muted">{m.role === "admin" ? "Admin" : "Member"}</p>
                </div>
                {(isAdmin && m.userId.id !== user?.id) && (
                  <RemoveMemberButton orgId={orgId} member={m} onDone={() => { setMembers((list) => list.filter((x) => x.id !== m.id)); setNotice({ tone: "success", text: `${m.username} was removed.` }); }} onError={(t) => setNotice({ tone: "error", text: t })} />
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <CreateBoardModal open={boardOpen} orgId={orgId} onClose={() => setBoardOpen(false)} onCreated={(b) => { bumpBoards(); setBoards((list) => [...list, b]); setBoardOpen(false); setNotice({ tone: "success", text: `Board “${b.name}” created.` }); }} />
      <EditOrgModal open={editOpen} org={org} onClose={() => setEditOpen(false)} onSaved={(o) => { setOrg(o); setEditOpen(false); setNotice({ tone: "success", text: "Organization updated." }); reloadOrgs(); }} />
      <DeleteOrgModal open={deleteOpen} org={org} onClose={() => setDeleteOpen(false)} onDeleted={async () => { await reloadOrgs(); navigate("/app/organizations"); }} />
    </PageContainer>
  );
}

function CreateBoardModal({ open, orgId, onClose, onCreated }: { open: boolean; orgId: string; onClose: () => void; onCreated: (b: Board) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setNameError(undefined);
      setError(null);
    }
  }, [open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setNameError("Give the board a name.");
    if (n.length > 80) return setNameError("Name must be 80 characters or fewer.");
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createBoard(orgId, { name: n, description: description.trim() });
      onCreated(res.board);
    } catch (err) {
      setError(errorMessage(err, "The board could not be created."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New board"
      description="Boards have three columns: Up Next, In Progress and Done."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="create-board-form" className="btn-primary" disabled={submitting}>
            {submitting && <Spinner />} Create board
          </button>
        </>
      }
    >
      <form id="create-board-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field label="Name" htmlFor="board-name" error={nameError}>
          <input id="board-name" className="input" autoFocus value={name} aria-invalid={!!nameError} onChange={(e) => setName(e.target.value)} placeholder="e.g. Website redesign" />
        </Field>
        <Field label="Description" htmlFor="board-description" hint="Optional.">
          <textarea id="board-description" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function EditOrgModal({ open, org, onClose, onSaved }: { open: boolean; org: Organization; onClose: () => void; onSaved: (o: Organization) => void }) {
  const [name, setName] = useState(org.orgName);
  const [description, setDescription] = useState(org.description);
  const [nameError, setNameError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(org.orgName);
      setDescription(org.description);
      setNameError(undefined);
      setError(null);
    }
  }, [open, org]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setNameError("Name is required.");
    if (n.length > ORG_NAME_MAX) return setNameError(`Name must be ${ORG_NAME_MAX} characters or fewer.`);
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.updateOrg(org.id, { orgName: n, description: description.trim() });
      onSaved(res.organization);
    } catch (err) {
      setError(errorMessage(err, "The organization could not be updated."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit organization"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="edit-org-form" className="btn-primary" disabled={submitting}>
            {submitting && <Spinner />} Save
          </button>
        </>
      }
    >
      <form id="edit-org-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field label="Name" htmlFor="edit-org-name" error={nameError}>
          <input id="edit-org-name" className="input" value={name} aria-invalid={!!nameError} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="edit-org-description">
          <textarea id="edit-org-description" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function DeleteOrgModal({ open, org, onClose, onDeleted }: { open: boolean; org: Organization; onClose: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (open) {
      setConfirm("");
      setError(null);
    }
  }, [open]);

  async function onDelete() {
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteOrg(org.id);
      onDeleted();
    } catch (err) {
      setError(errorMessage(err, "The organization could not be deleted."));
      setSubmitting(false);
    }
  }

  const matches = confirm.trim() === org.orgName;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Delete organization"
      description="This permanently deletes the organization, its boards, cards and memberships. This cannot be undone."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-danger" onClick={onDelete} disabled={!matches || submitting}>
            {submitting && <Spinner />} Delete organization
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field label={`Type “${org.orgName}” to confirm`} htmlFor="delete-org-confirm">
          <input id="delete-org-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </Field>
      </div>
    </Modal>
  );
}

function InviteForm({ orgId, onInvited, onError }: { orgId: string; onInvited: (m: Member) => void; onError: (t: string) => void }) {
  const [username, setUsername] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const u = username.trim();
    if (!u) return setFieldError("Enter a username to invite.");
    if (!USERNAME_RE.test(u)) return setFieldError("Usernames use letters, numbers, dots, dashes or underscores.");
    setFieldError(undefined);
    setSubmitting(true);
    try {
      const res = await api.inviteMember(orgId, u);
      setUsername("");
      onInvited(res.member);
    } catch (err) {
      onError(errorMessage(err, "The invitation could not be sent."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="card-surface p-4" aria-label="Invite a teammate">
      <Field label="Invite by username" htmlFor="invite-username" error={fieldError} hint="The person must already have a Flow Board account.">
        <div className="flex gap-2">
          <input id="invite-username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={!!fieldError} placeholder="username" autoComplete="off" />
          <button type="submit" className="btn-primary shrink-0" disabled={submitting}>
            {submitting ? <Spinner /> : <UserPlus className="h-4 w-4" aria-hidden="true" />} Invite
          </button>
        </div>
      </Field>
    </form>
  );
}

function RemoveMemberButton({ orgId, member, onDone, onError }: { orgId: string; member: Member; onDone: () => void; onError: (t: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      await api.removeMember(orgId, member.userId.id);
      setConfirming(false);
      onDone();
    } catch (err) {
      setConfirming(false);
      onError(errorMessage(err, "The member could not be removed."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn-ghost btn-sm text-danger" aria-label={`Remove ${member.username}`} onClick={() => setConfirming(true)}>
        Remove
      </button>
      <ConfirmDialog
        open={confirming}
        title={`Remove ${member.username}?`}
        description="They will lose access to this organization and its boards and cards."
        confirmLabel="Remove member"
        busy={busy}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

function LeaveButton({ orgId, userId, onLeft, onError }: { orgId: string; userId: string; onLeft: () => void; onError: (t: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      await api.removeMember(orgId, userId);
      onLeft();
    } catch (err) {
      setConfirming(false);
      onError(errorMessage(err, "You could not leave the organization."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setConfirming(true)}>
        <LogOut className="h-4 w-4" aria-hidden="true" /> Leave
      </button>
      <ConfirmDialog
        open={confirming}
        title="Leave this organization?"
        description="You will need an invitation from an admin to rejoin."
        confirmLabel="Leave organization"
        busy={busy}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

function DeleteBoardButton({ boardId, boardName, onDone, onError }: { boardId: string; boardName: string; onDone: () => void; onError: (t: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      await api.deleteBoard(boardId);
      setConfirming(false);
      onDone();
    } catch (err) {
      setConfirming(false);
      onError(errorMessage(err, "The board could not be deleted."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        aria-label={`Delete board ${boardName}`}
        className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
      <ConfirmDialog
        open={confirming}
        title={`Delete “${boardName}”?`}
        description="The board and all of its cards will be permanently deleted."
        confirmLabel="Delete board"
        busy={busy}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

/* -------------------------------- Account ------------------------------- */

export function Account() {
  useDocumentTitle("Account — Flow Board");
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <PageContainer>
      <PageHeader eyebrow="Account" title="Your account" description="Details for the account you are signed in with." />
      <div className="card-surface max-w-2xl divide-y divide-line">
        <div className="flex items-center gap-4 p-6">
          <Avatar name={user?.username ?? "?"} />
          <div>
            <p className="font-semibold">{user?.username}</p>
            <p className="text-sm text-muted">Username is used by teammates to invite you.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-semibold">Sign out</p>
            <p className="text-sm text-muted">Ends your session on this device.</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
          </button>
        </div>
      </div>
    </PageContainer>
  );
}

/* ------------------------------ Layout bits ----------------------------- */

function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">{children}</div>;
}

function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-2xl sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
