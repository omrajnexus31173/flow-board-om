import type { Request, Response } from "express";
import { orgService } from "../services/org.service.js";
import { boardService } from "../services/board.service.js";
import { cardService, type CardPatch } from "../services/card.service.js";
import { errors } from "../lib/errors.js";
import { validator, USERNAME_PATTERN } from "../lib/validate.js";
import { param } from "../lib/http.js";
import { orgRepo } from "../repositories/org.repository.js";
import { CARD_STATUSES, type CardStatus } from "../types.js";
import type { Board, Card, Member, Organization } from "../types.js";

/* ---------- DTOs: stable camelCase shapes returned to the client ---------- */

export function orgDto(o: Organization) {
  return { id: o.id, _id: o.id, orgName: o.name, name: o.name, description: o.description, createdBy: o.createdBy, createdAt: o.createdAt, updatedAt: o.updatedAt };
}

export function memberDto(m: Member) {
  return { id: m.id, _id: m.id, orgId: m.organizationId, userId: { _id: m.userId, id: m.userId, username: m.username }, username: m.username, role: m.role, createdAt: m.createdAt };
}

export function boardDto(b: Board) {
  return { id: b.id, _id: b.id, name: b.name, description: b.description, orgId: b.organizationId, createdBy: b.createdBy, createdAt: b.createdAt, updatedAt: b.updatedAt };
}

export function cardDto(c: Card) {
  return { id: c.id, _id: c.id, title: c.title, description: c.description, status: c.status, boardId: c.boardId, createdBy: c.createdBy, createdAt: c.createdAt, updatedAt: c.updatedAt };
}

/* ---------------------------- Organizations ---------------------------- */

export const orgs = {
  list(req: Request, res: Response) {
    res.json({ organizations: orgService.listForUser(req.auth!.id).map(orgDto) });
  },
  create(req: Request, res: Response) {
    const v = validator(req.body);
    const name = v.string("orgName", { max: 80 });
    const description = v.string("description", { required: false, max: 500 });
    v.check();
    res.status(201).json({ organization: orgDto(orgService.create(req.auth!.id, { name, description })) });
  },
  get(req: Request, res: Response) {
    res.json({ organization: orgDto(orgService.get(req.auth!.id, param(req, "id"))) });
  },
  summary(req: Request, res: Response) {
    res.json(orgService.summary(req.auth!.id));
  },
  update(req: Request, res: Response) {
    const v = validator(req.body);
    const patch: { name?: string; description?: string } = {};
    if (req.body?.orgName !== undefined || req.body?.name !== undefined) {
      patch.name = v.string(req.body?.orgName !== undefined ? "orgName" : "name", { max: 80 });
    }
    if (req.body?.description !== undefined) patch.description = v.string("description", { required: false, max: 500 });
    v.check();
    if (patch.name === undefined && patch.description === undefined) throw errors.badRequest("Nothing to update", "validation_failed");
    res.json({ organization: orgDto(orgService.update(req.auth!.id, param(req, "id"), patch)) });
  },
  remove(req: Request, res: Response) {
    orgService.delete(req.auth!.id, param(req, "id"));
    res.status(204).end();
  },
  members(req: Request, res: Response) {
    res.json({ members: orgService.listMembers(req.auth!.id, param(req, "id")).map(memberDto) });
  },
  invite(req: Request, res: Response) {
    const v = validator(req.body);
    const username = v.string("username", { max: 30, pattern: USERNAME_PATTERN });
    v.check();
    res.status(201).json({ member: memberDto(orgService.invite(req.auth!.id, param(req, "orgId"), username)) });
  },
  removeMember(req: Request, res: Response) {
    orgService.removeMember(req.auth!.id, param(req, "id"), param(req, "userId"));
    res.status(204).end();
  },
};

/* ------------------------------- Boards -------------------------------- */

export const boards = {
  list(req: Request, res: Response) {
    res.json({ boards: boardService.listForOrg(req.auth!.id, param(req, "orgId")).map(boardDto) });
  },
  create(req: Request, res: Response) {
    const v = validator(req.body);
    const name = v.string("name", { max: 80 });
    const description = v.string("description", { required: false, max: 500 });
    v.check();
    res.status(201).json({ board: boardDto(boardService.create(req.auth!.id, param(req, "orgId"), { name, description })) });
  },
  get(req: Request, res: Response) {
    res.json({ board: boardDto(boardService.get(req.auth!.id, param(req, "boardId"))) });
  },
  remove(req: Request, res: Response) {
    boardService.delete(req.auth!.id, param(req, "boardId"));
    res.status(204).end();
  },
};

/* -------------------------------- Cards -------------------------------- */

export const cards = {
  list(req: Request, res: Response) {
    res.json({ cards: cardService.listForBoard(req.auth!.id, param(req, "boardId")).map(cardDto) });
  },
  create(req: Request, res: Response) {
    const v = validator(req.body);
    const title = v.string("title", { max: 120 });
    const description = v.string("description", { required: false, max: 2000 });
    v.check();
    res.status(201).json({ card: cardDto(cardService.create(req.auth!.id, param(req, "boardId"), { title, description })) });
  },
  update(req: Request, res: Response) {
    const body = req.body ?? {};
    const v = validator(body);
    const patch: CardPatch = {};
    if (body.title !== undefined) patch.title = v.string("title", { max: 120 });
    if (body.description !== undefined) patch.description = v.string("description", { required: false, max: 2000 });
    if (body.status !== undefined) {
      if (!CARD_STATUSES.includes(body.status)) {
        throw errors.badRequest("status must be up_next, in_progress, or done", "validation_failed");
      }
      patch.status = body.status as CardStatus;
    }
    v.check();
    if (Object.keys(patch).length === 0) throw errors.badRequest("Nothing to update", "validation_failed");
    res.json({ card: cardDto(cardService.update(req.auth!.id, param(req, "cardId"), patch)) });
  },
  updateStatus(req: Request, res: Response) {
    const status = req.body?.status;
    if (!CARD_STATUSES.includes(status)) {
      throw errors.badRequest("status must be up_next, in_progress, or done", "validation_failed");
    }
    res.json({ card: cardDto(cardService.update(req.auth!.id, param(req, "cardId"), { status })) });
  },
  remove(req: Request, res: Response) {
    const userId = req.auth!.id;
    cardService.delete(userId, param(req, "cardId"), (orgId) => orgRepo.isAdmin(orgId, userId));
    res.status(204).end();
  },
};
