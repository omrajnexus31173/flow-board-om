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
  async list(req: Request, res: Response) {
    res.json({ organizations: (await orgService.listForUser(req.auth!.id)).map(orgDto) });
  },
  async create(req: Request, res: Response) {
    const v = validator(req.body);
    const name = v.string("orgName", { max: 80 });
    const description = v.string("description", { required: false, max: 500 });
    v.check();
    res.status(201).json({ organization: orgDto(await orgService.create(req.auth!.id, { name, description })) });
  },
  async get(req: Request, res: Response) {
    res.json({ organization: orgDto(await orgService.get(req.auth!.id, param(req, "id"))) });
  },
  async summary(req: Request, res: Response) {
    res.json(await orgService.summary(req.auth!.id));
  },
  async update(req: Request, res: Response) {
    const v = validator(req.body);
    const patch: { name?: string; description?: string } = {};
    if (req.body?.orgName !== undefined || req.body?.name !== undefined) {
      patch.name = v.string(req.body?.orgName !== undefined ? "orgName" : "name", { max: 80 });
    }
    if (req.body?.description !== undefined) patch.description = v.string("description", { required: false, max: 500 });
    v.check();
    if (patch.name === undefined && patch.description === undefined) throw errors.badRequest("Nothing to update", "validation_failed");
    res.json({ organization: orgDto(await orgService.update(req.auth!.id, param(req, "id"), patch)) });
  },
  async remove(req: Request, res: Response) {
    await orgService.delete(req.auth!.id, param(req, "id"));
    res.status(204).end();
  },
  async members(req: Request, res: Response) {
    res.json({ members: (await orgService.listMembers(req.auth!.id, param(req, "id"))).map(memberDto) });
  },
  async invite(req: Request, res: Response) {
    const v = validator(req.body);
    const username = v.string("username", { max: 30, pattern: USERNAME_PATTERN });
    v.check();
    res.status(201).json({ member: memberDto(await orgService.invite(req.auth!.id, param(req, "orgId"), username)) });
  },
  async removeMember(req: Request, res: Response) {
    await orgService.removeMember(req.auth!.id, param(req, "id"), param(req, "userId"));
    res.status(204).end();
  },
};

/* ------------------------------- Boards -------------------------------- */

export const boards = {
  async list(req: Request, res: Response) {
    res.json({ boards: (await boardService.listForOrg(req.auth!.id, param(req, "orgId"))).map(boardDto) });
  },
  async create(req: Request, res: Response) {
    const v = validator(req.body);
    const name = v.string("name", { max: 80 });
    const description = v.string("description", { required: false, max: 500 });
    v.check();
    res.status(201).json({ board: boardDto(await boardService.create(req.auth!.id, param(req, "orgId"), { name, description })) });
  },
  async get(req: Request, res: Response) {
    res.json({ board: boardDto(await boardService.get(req.auth!.id, param(req, "boardId"))) });
  },
  async remove(req: Request, res: Response) {
    await boardService.delete(req.auth!.id, param(req, "boardId"));
    res.status(204).end();
  },
};

/* -------------------------------- Cards -------------------------------- */

export const cards = {
  async list(req: Request, res: Response) {
    res.json({ cards: (await cardService.listForBoard(req.auth!.id, param(req, "boardId"))).map(cardDto) });
  },
  async create(req: Request, res: Response) {
    const v = validator(req.body);
    const title = v.string("title", { max: 120 });
    const description = v.string("description", { required: false, max: 2000 });
    v.check();
    res.status(201).json({ card: cardDto(await cardService.create(req.auth!.id, param(req, "boardId"), { title, description })) });
  },
  async update(req: Request, res: Response) {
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
    res.json({ card: cardDto(await cardService.update(req.auth!.id, param(req, "cardId"), patch)) });
  },
  async updateStatus(req: Request, res: Response) {
    const status = req.body?.status;
    if (!CARD_STATUSES.includes(status)) {
      throw errors.badRequest("status must be up_next, in_progress, or done", "validation_failed");
    }
    res.json({ card: cardDto(await cardService.update(req.auth!.id, param(req, "cardId"), { status })) });
  },
  async remove(req: Request, res: Response) {
    const userId = req.auth!.id;
    await cardService.delete(userId, param(req, "cardId"), (orgId) => orgRepo.isAdmin(orgId, userId));
    res.status(204).end();
  },
};
