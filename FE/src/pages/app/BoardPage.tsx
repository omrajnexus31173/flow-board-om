import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { DndContext, type DragEndEvent, KeyboardSensor, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, DragOverlay, defaultKeyboardCoordinateGetter, type KeyboardCoordinateGetter } from "@dnd-kit/core";
import { ArrowLeft, GripVertical, Kanban, Plus, Trash2 } from "lucide-react";
import { api, errorMessage, type Board, type Card, type CardStatus, type Member } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useWorkspace } from "../../lib/workspace";
import { useDocumentTitle } from "../../lib/use-document-title";
import { Alert, EmptyState, Field, Modal, Skeleton, Spinner } from "../../components/ui";

const COLUMNS: { status: CardStatus; title: string; dot: string; hint: string }[] = [
  { status: "up_next", title: "Up Next", dot: "bg-[#a3a7b7]", hint: "Ready to be picked up" },
  { status: "in_progress", title: "In Progress", dot: "bg-[#eeb95c]", hint: "Being worked on" },
  { status: "done", title: "Done", dot: "bg-[#53bd91]", hint: "Finished" },
];

const TITLE_MAX = 120;
const DESC_MAX = 2000;

/**
 * Keyboard drag between columns. Left/right step to the neighbouring column in board order, starting
 * from the column the card is currently over. (dnd-kit's default moves 25px per press, which can never
 * reach another column in a couple of presses; geometry-based jumps are unreliable inside the
 * horizontally scrolling mobile board.) Up/down keep the default behaviour.
 */
const COLUMN_ORDER: CardStatus[] = ["up_next", "in_progress", "done"];
const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") {
    return defaultKeyboardCoordinateGetter(event, args);
  }
  const from = COLUMN_ORDER.indexOf(args.context.over?.id as CardStatus);
  if (from === -1) return undefined;
  const target = COLUMN_ORDER[from + (event.code === "ArrowRight" ? 1 : -1)];
  if (!target) return undefined;
  const rect = args.context.droppableRects.get(target);
  if (!rect) return undefined;
  return { x: rect.left + 12, y: args.currentCoordinates.y };
};

export default function BoardPage() {
  const { orgId = "", boardId = "" } = useParams();
  const { user } = useAuth();
  const { setActiveOrgId } = useWorkspace();
  const [board, setBoard] = useState<Board | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Card | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  useDocumentTitle(board ? `${board.name} — Flow Board` : "Board — Flow Board");

  const isAdmin = useMemo(
    () => members.some((m) => m.userId.id === user?.id && m.role === "admin"),
    [members, user?.id],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [b, c, m] = await Promise.all([api.getBoard(boardId), api.listCards(boardId), api.listMembers(orgId)]);
      setBoard(b.board);
      setCards(c.cards);
      setMembers(m.members);
    } catch (err) {
      setLoadError(errorMessage(err, "This board could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [boardId, orgId]);

  useEffect(() => {
    load();
    if (orgId) setActiveOrgId(orgId);
  }, [load, orgId, setActiveOrgId]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );

  async function moveCard(cardId: string, status: CardStatus) {
    const previous = cards;
    setNotice(null);
    setCards((list) => list.map((c) => (c.id === cardId ? { ...c, status } : c)));
    try {
      const res = await api.updateCardStatus(cardId, status);
      setCards((list) => list.map((c) => (c.id === cardId ? res.card : c)));
    } catch (err) {
      setCards(previous);
      setNotice({ tone: "error", text: errorMessage(err, "The card could not be moved. Your change was reverted.") });
    }
  }

  function onDragStart(event: { active: { id: string | number } }) {
    setActiveId(String(event.active.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const cardId = String(event.active.id);
    const target = event.over?.id as CardStatus | undefined;
    const card = cards.find((c) => c.id === cardId);
    if (!card || !target || card.status === target) return;
    if (!COLUMNS.some((col) => col.status === target)) return;
    moveCard(cardId, target);
  }

  const activeCard = activeId ? cards.find((c) => c.id === activeId) ?? null : null;

  return (
    <div className="flex min-h-full flex-col">
      <div className="border-b border-line bg-surface px-4 py-5 sm:px-8">
        <Link to={`/app/organizations/${orgId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to organization
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            {loading ? (
              <Skeleton className="h-8 w-56" />
            ) : (
              <h1 className="flex items-center gap-3 text-2xl sm:text-3xl">
                <Kanban className="hidden h-6 w-6 text-primary sm:block" aria-hidden="true" />
                <span className="truncate">{board?.name ?? "Board"}</span>
              </h1>
            )}
            {board?.description && <p className="mt-1 text-sm text-muted">{board.description}</p>}
          </div>
          <button type="button" className="btn-primary" onClick={() => setCreating(true)} disabled={loading || !!loadError}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New card
          </button>
        </div>
      </div>

      <div className="flex-1 px-4 py-6 sm:px-8">
        {notice && (
          <div className="mb-4">
            <Alert tone={notice.tone}>{notice.text}</Alert>
          </div>
        )}

        {loadError ? (
          <EmptyState
            icon={Kanban}
            title="Board unavailable"
            description={loadError}
            action={
              <button type="button" className="btn-secondary" onClick={load}>
                Try again
              </button>
            }
          />
        ) : loading ? (
          <BoardSkeleton />
        ) : (
          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0">
              {COLUMNS.map((col) => (
                <Column
                  key={col.status}
                  status={col.status}
                  title={col.title}
                  dot={col.dot}
                  hint={col.hint}
                  cards={cards.filter((c) => c.status === col.status)}
                  onOpen={setEditing}
                  dragging={!!activeId}
                />
              ))}
            </div>
            <DragOverlay dropAnimation={{ duration: 150 }}>
              {activeCard ? <CardView card={activeCard} overlay /> : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      <CreateCardModal
        open={creating}
        boardId={boardId}
        onClose={() => setCreating(false)}
        onCreated={(card) => {
          setCards((list) => [...list, card]);
          setCreating(false);
          setNotice({ tone: "success", text: `Added “${card.title}” to Up Next.` });
        }}
      />

      <EditCardModal
        card={editing}
        canDelete={!!editing && (editing.createdBy === user?.id || isAdmin)}
        onClose={() => setEditing(null)}
        onSaved={(card) => {
          setCards((list) => list.map((c) => (c.id === card.id ? card : c)));
          setEditing(null);
          setNotice({ tone: "success", text: "Card saved." });
        }}
        onDeleted={(id) => {
          setCards((list) => list.filter((c) => c.id !== id));
          setEditing(null);
          setNotice({ tone: "success", text: "Card deleted." });
        }}
        onError={(text) => setNotice({ tone: "error", text })}
      />
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-3" aria-label="Loading board" role="status">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-3 rounded-lg bg-surface-2/60 p-3">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ))}
    </div>
  );
}

function Column({
  status,
  title,
  dot,
  hint,
  cards,
  onOpen,
  dragging,
}: {
  status: CardStatus;
  title: string;
  dot: string;
  hint: string;
  cards: Card[];
  onOpen: (c: Card) => void;
  dragging: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${title} column, ${cards.length} cards`}
      className={`relative flex min-h-[18rem] w-[84vw] max-w-[320px] shrink-0 snap-center flex-col rounded-lg border p-3 transition-colors sm:w-auto sm:max-w-none ${
        isOver ? "border-primary bg-primary-soft/60" : dragging ? "border-dashed border-line-strong bg-surface-2/50" : "border-line bg-surface-2/50"
      }`}
    >
      <header className="mb-3 flex items-center gap-2 px-1">
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted">{cards.length}</span>
        <span className="sr-only">{hint}</span>
      </header>
      <div className="flex flex-1 flex-col gap-2.5">
        {cards.map((card) => (
          <DraggableCard key={card.id} card={card} onOpen={onOpen} />
        ))}
        {cards.length === 0 && (
          <p className="rounded-md border border-dashed border-line-strong px-3 py-6 text-center text-xs text-muted">
            {status === "up_next" ? "Nothing queued. Add a card to get started." : "Drop cards here"}
          </p>
        )}
      </div>
    </section>
  );
}

function DraggableCard({ card, onOpen }: { card: Card; onOpen: (c: Card) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id });
  return (
    <div ref={setNodeRef} className={isDragging ? "opacity-40" : ""}>
      <CardView card={card} onOpen={onOpen} dragHandle={{ ...attributes, ...listeners }} />
    </div>
  );
}

function CardView({
  card,
  onOpen,
  dragHandle,
  overlay,
}: {
  card: Card;
  onOpen?: (c: Card) => void;
  dragHandle?: Record<string, unknown>;
  overlay?: boolean;
}) {
  return (
    <article
      className={`group flex items-start gap-2 rounded-md border border-line bg-surface p-3 shadow-sm transition-shadow ${
        overlay ? "rotate-1 shadow-pop" : "hover:shadow-card"
      }`}
    >
      <button
        type="button"
        aria-label={`Drag ${card.title}. Press space to pick up, arrow keys to move.`}
        className="touch-none -ml-1 -mt-0.5 flex h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink active:cursor-grabbing"
        {...(dragHandle ?? {})}
      >
        <GripVertical className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onOpen?.(card)}
        disabled={!onOpen}
        className="min-w-0 flex-1 rounded text-left"
      >
        <span className="block break-words text-sm font-semibold text-ink">{card.title}</span>
        {card.description && <span className="mt-1 line-clamp-2 block break-words text-xs text-muted">{card.description}</span>}
      </button>
    </article>
  );
}

function CreateCardModal({
  open,
  boardId,
  onClose,
  onCreated,
}: {
  open: boolean;
  boardId: string;
  onClose: () => void;
  onCreated: (card: Card) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle("");
      setDescription("");
      setError(null);
      setTitleError(undefined);
    }
  }, [open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return setTitleError("Give the card a title.");
    if (t.length > TITLE_MAX) return setTitleError(`Title must be ${TITLE_MAX} characters or fewer.`);
    setTitleError(undefined);
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createCard(boardId, { title: t, description: description.trim() });
      onCreated(res.card);
    } catch (err) {
      setError(errorMessage(err, "The card could not be created."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New card"
      description="Cards start in Up Next. Drag them across columns as work moves."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="create-card-form" className="btn-primary" disabled={submitting}>
            {submitting && <Spinner />} Create card
          </button>
        </>
      }
    >
      <form id="create-card-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field label="Title" htmlFor="card-title" error={titleError}>
          <input id="card-title" className="input" value={title} maxLength={TITLE_MAX + 20} aria-invalid={!!titleError} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Draft release notes" />
        </Field>
        <Field label="Description" htmlFor="card-description" hint={`Optional. Up to ${DESC_MAX} characters.`}>
          <textarea id="card-description" className="textarea" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function EditCardModal({
  card,
  canDelete,
  onClose,
  onSaved,
  onDeleted,
  onError,
}: {
  card: Card | null;
  canDelete: boolean;
  onClose: () => void;
  onSaved: (card: Card) => void;
  onDeleted: (id: string) => void;
  onError: (text: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<CardStatus>("up_next");
  const [titleError, setTitleError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (card) {
      setTitle(card.title);
      setDescription(card.description);
      setStatus(card.status);
      setTitleError(undefined);
      setConfirmDelete(false);
    }
  }, [card]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!card) return;
    const t = title.trim();
    if (!t) return setTitleError("Title is required.");
    if (t.length > TITLE_MAX) return setTitleError(`Title must be ${TITLE_MAX} characters or fewer.`);
    setSubmitting(true);
    try {
      let latest: Card = card;
      if (t !== card.title || description.trim() !== card.description) {
        latest = (await api.updateCard(card.id, { title: t, description: description.trim() })).card;
      }
      if (status !== card.status) {
        latest = (await api.updateCardStatus(card.id, status)).card;
      }
      onSaved(latest);
    } catch (err) {
      onError(errorMessage(err, "The card could not be saved."));
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  async function onDelete() {
    if (!card) return;
    setDeleting(true);
    try {
      await api.deleteCard(card.id);
      onDeleted(card.id);
    } catch (err) {
      onError(errorMessage(err, "The card could not be deleted."));
      onClose();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal
      open={!!card}
      onClose={onClose}
      title="Edit card"
      description={card ? `Created ${new Date(card.createdAt.replace(" ", "T") + "Z").toLocaleDateString()}` : undefined}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {canDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted">Delete this card?</span>
                <button type="button" className="btn-danger btn-sm" onClick={onDelete} disabled={deleting}>
                  {deleting && <Spinner />} Yes, delete
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>Keep</button>
              </div>
            ) : (
              <button type="button" className="btn-ghost text-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete card
              </button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" form="edit-card-form" className="btn-primary" disabled={submitting}>
              {submitting && <Spinner />} Save changes
            </button>
          </div>
        </div>
      }
    >
      <form id="edit-card-form" onSubmit={onSave} noValidate className="grid gap-5 sm:grid-cols-[1fr_200px]">
        <div className="space-y-5 sm:col-span-1">
          <Field label="Title" htmlFor="edit-card-title" error={titleError}>
            <input id="edit-card-title" className="input" value={title} aria-invalid={!!titleError} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Description" htmlFor="edit-card-description">
            <textarea id="edit-card-description" className="textarea" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <div>
          <Field label="Status" htmlFor="edit-card-status" hint="Same as dragging the card between columns.">
            <select id="edit-card-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as CardStatus)}>
              {COLUMNS.map((c) => (
                <option key={c.status} value={c.status}>{c.title}</option>
              ))}
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}
