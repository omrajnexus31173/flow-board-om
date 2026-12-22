import { newId } from "../lib/ids.js";
import { errors } from "../lib/errors.js";
import { loadOrgForAdmin, loadOrgForMember } from "../lib/authz.js";
import { orgRepo } from "../repositories/org.repository.js";
import { userRepo } from "../repositories/user.repository.js";
import type { Member, Organization } from "../types.js";

export const orgService = {
  listForUser(userId: string): Promise<Organization[]> {
    return orgRepo.listForUser(userId);
  },

  async create(userId: string, input: { name: string; description: string }): Promise<Organization> {
    if (await orgRepo.findByNameForOwner(input.name, userId)) {
      throw errors.conflict("You already have an organization with that name");
    }
    return orgRepo.create({ id: newId(), name: input.name, description: input.description, createdBy: userId });
  },

  async get(userId: string, orgId: string): Promise<Organization> {
    return (await loadOrgForMember(orgId, userId)).org;
  },

  summary(userId: string) {
    return orgRepo.summaryForUser(userId);
  },

  async listMembers(userId: string, orgId: string): Promise<Member[]> {
    await loadOrgForMember(orgId, userId);
    return orgRepo.listMembers(orgId);
  },

  async update(userId: string, orgId: string, input: { name?: string; description?: string }): Promise<Organization> {
    const { org } = await loadOrgForAdmin(orgId, userId);
    const name = input.name ?? org.name;
    const description = input.description ?? org.description;
    const clash = await orgRepo.findByNameForOwner(name, org.createdBy);
    if (clash && clash.id !== orgId) throw errors.conflict("You already have an organization with that name");
    return (await orgRepo.update(orgId, name, description))!;
  },

  async delete(userId: string, orgId: string): Promise<void> {
    await loadOrgForAdmin(orgId, userId);
    // Members, boards, and cards are removed by ON DELETE CASCADE.
    await orgRepo.delete(orgId);
  },

  async invite(userId: string, orgId: string, username: string): Promise<Member> {
    await loadOrgForAdmin(orgId, userId);
    const invitee = await userRepo.findByUsername(username);
    if (!invitee) throw errors.notFound("No registered user with that username");
    if (await orgRepo.findMembership(orgId, invitee.id)) throw errors.conflict("User is already a member");
    return orgRepo.addMember({ id: newId(), orgId, userId: invitee.id, role: "user" });
  },

  async removeMember(actorId: string, orgId: string, targetUserId: string): Promise<void> {
    const { membership: actorMembership } = await loadOrgForMember(orgId, actorId);
    const isSelf = actorId === targetUserId;
    if (!isSelf && actorMembership.role !== "admin") {
      throw errors.forbidden("Only organization admins can remove members");
    }
    const target = await orgRepo.findMembership(orgId, targetUserId);
    if (!target) throw errors.notFound("Member not found");
    if (target.role === "admin" && (await orgRepo.countAdmins(orgId)) <= 1) {
      throw errors.conflict("An organization must keep at least one admin");
    }
    await orgRepo.removeMember(orgId, targetUserId);
  },
};
