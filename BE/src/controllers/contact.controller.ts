import type { Request, Response } from "express";
import { getDb } from "../db/index.js";
import { newId } from "../lib/ids.js";
import { validator, EMAIL_PATTERN } from "../lib/validate.js";

export async function submitContact(req: Request, res: Response) {
  const v = validator(req.body);
  const name = v.string("name", { max: 100 });
  const email = v.string("email", { max: 254, pattern: EMAIL_PATTERN, patternMessage: "email must be valid" });
  const message = v.string("message", { min: 10, max: 2000 });
  v.check();
  await getDb().query("INSERT INTO contact_messages (id, name, email, message, ip) VALUES ($1, $2, $3, $4, $5)", [
    newId(),
    name,
    email,
    message,
    req.ip ?? null,
  ]);
  res.status(201).json({ message: "Thanks, we received your message and will reply by email." });
}
