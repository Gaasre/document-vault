import { describe, expect, test } from "bun:test";
import { createTestApp, testAdmin, testMember } from "../../test/harness";

const newPassword = "a brand new passphrase";

describe("the signed-in member", () => {
  test("is unknown without a session", async () => {
    const { client } = createTestApp();
    await expect(client.me.get()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      defined: true,
      message: "Sign in to continue.",
    });
  });

  test("is unknown with a forged cookie", async () => {
    const vault = createTestApp();
    await vault.setUpAdmin();
    const forged = vault.clientWith("vault.session_token=made-up.signature");
    await expect(forged.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("the admin managing members", () => {
  test("creates an account the member can sign in with", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();

    const member = await admin.client.members.create(testMember);

    expect(member).toMatchObject({ name: testMember.name, email: testMember.email, role: "member" });
    const signedIn = await vault.signIn(testMember.email, testMember.password);
    expect(await signedIn.client.me.get()).toEqual(member);
  });

  test("lists every account, the admin first", async () => {
    const vault = createTestApp();
    const { admin, member } = await vault.setUpHousehold();

    const list = await admin.client.members.list();

    expect(list.map(({ email, role }) => ({ email, role }))).toEqual([
      { email: testAdmin.email, role: "admin" },
      { email: member.email, role: "member" },
    ]);
  });

  test("cannot create a second account with the same email", async () => {
    const vault = createTestApp();
    const { admin } = await vault.setUpHousehold();

    await expect(
      admin.client.members.create({ ...testMember, email: testMember.email.toUpperCase() }),
    ).rejects.toMatchObject({ code: "CONFLICT", defined: true });
  });

  test("sets a new password for a member who forgot theirs, and signs them out", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.members.setPassword({ id: member.id, password: newPassword });

    await expect(memberSession.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(401);
    expect((await vault.signInRequest(testMember.email, newPassword)).status).toBe(200);
  });

  test("keeps the admin signed in when they set their own password", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const otherBrowser = await vault.signIn(testAdmin.email, testAdmin.password);
    const { id } = await admin.client.me.get();

    await admin.client.members.setPassword({ id, password: newPassword });

    expect(await admin.client.me.get()).toMatchObject({ id });
    await expect(otherBrowser.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  test("removes an account, which signs the member out at once", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.members.remove({ id: member.id });

    await expect(memberSession.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(401);
    expect((await admin.client.members.list()).map(({ email }) => email)).toEqual([testAdmin.email]);
  });

  test("cannot remove the admin's own account", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const { id } = await admin.client.me.get();

    await expect(admin.client.members.remove({ id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      defined: true,
    });
    expect(await admin.client.members.list()).toHaveLength(1);
  });

  test("is told when an account no longer exists", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const missing = "01a23274-0000-7000-8000-000000000000";

    await expect(admin.client.members.remove({ id: missing })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      admin.client.members.setPassword({ id: missing, password: newPassword }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("a member who is not the admin", () => {
  test("cannot list, create, change or remove accounts", async () => {
    const vault = createTestApp();
    const { admin, memberSession } = await vault.setUpHousehold();
    const { id: adminId } = await admin.client.me.get();
    const forbidden = { code: "FORBIDDEN", defined: true };
    const members = memberSession.client.members;

    await expect(members.list()).rejects.toMatchObject(forbidden);
    await expect(members.create({ ...testMember, email: "john@example.com" })).rejects.toMatchObject(
      forbidden,
    );
    await expect(members.setPassword({ id: adminId, password: newPassword })).rejects.toMatchObject(
      forbidden,
    );
    await expect(members.remove({ id: adminId })).rejects.toMatchObject(forbidden);
    expect((await vault.signInRequest(testAdmin.email, testAdmin.password)).status).toBe(200);
  });

  test("cannot make themselves admin through Better Auth's own endpoints", async () => {
    const vault = createTestApp();
    const { member, memberSession } = await vault.setUpHousehold();

    const response = await vault.request("/api/auth/admin/set-role", {
      method: "POST",
      headers: {
        cookie: memberSession.cookie,
        origin: "http://localhost:8080",
        "content-type": "application/json",
      },
      body: JSON.stringify({ userId: member.id, role: "admin" }),
    });

    expect(response.status).toBe(404);
    expect(await memberSession.client.me.get()).toMatchObject({ role: "member" });
  });
});
