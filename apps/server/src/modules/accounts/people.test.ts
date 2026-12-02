import { describe, expect, test } from "bun:test";
import { createTestApp, newTestMember, testAdmin, testMember } from "../../test/harness";
import { setUpLibrary } from "../../test/library";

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

describe("changing your own password", () => {
  test("works with the current one, and signs out only the other devices", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();
    const otherDevice = await vault.signIn(testMember.email, testMember.password);

    await memberSession.client.me.changePassword({ currentPassword: testMember.password, newPassword });

    expect(await memberSession.client.me.get()).toMatchObject({ email: testMember.email });
    await expect(otherDevice.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(401);
    expect((await vault.signInRequest(testMember.email, newPassword)).status).toBe(200);
  });

  test("is refused with a wrong current password", async () => {
    const vault = createTestApp();
    const { memberSession } = await vault.setUpHousehold();

    await expect(
      memberSession.client.me.changePassword({ currentPassword: "not my password", newPassword }),
    ).rejects.toMatchObject({ code: "WRONG_PASSWORD", defined: true });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(200);
  });

  test("needs the current one from the admin too", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const { id } = await admin.client.me.get();

    await expect(admin.client.people.setPassword({ id, password: newPassword })).rejects.toMatchObject({
      code: "FORBIDDEN",
      defined: true,
    });
    expect((await vault.signInRequest(testAdmin.email, testAdmin.password)).status).toBe(200);
  });
});

describe("the admin's People list", () => {
  test("adds a person who can sign in as themselves", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();

    const erika = await admin.client.people.create(newTestMember);

    expect(erika).toMatchObject({
      name: testMember.name,
      signIn: { email: testMember.email, role: "member" },
    });
    const signedIn = await vault.signIn(testMember.email, testMember.password);
    expect(await signedIn.client.me.get()).toEqual({
      id: erika.id,
      name: testMember.name,
      email: testMember.email,
      role: "member",
    });
  });

  test("lists everyone by name, with who can sign in", async () => {
    const vault = createTestApp();
    const { admin } = await vault.setUpHousehold();
    await admin.client.people.create({ name: "Car" });

    const people = await admin.client.people.list();

    expect(people.map(({ name, signIn }) => ({ name, signIn }))).toEqual([
      { name: "Car", signIn: null },
      { name: testMember.name, signIn: { email: testMember.email, role: "member" } },
      { name: testAdmin.name, signIn: { email: testAdmin.email, role: "admin" } },
    ]);
  });

  test("lets a person sign in later", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const leo = await admin.client.people.create({ name: "Leo Mustermann" });

    await admin.client.people.allowSignIn({ id: leo.id, email: "leo@example.com", password: newPassword });

    const signedIn = await vault.signIn("leo@example.com", newPassword);
    expect(await signedIn.client.me.get()).toMatchObject({ id: leo.id, name: "Leo Mustermann" });
  });

  test("gives each email to one person only", async () => {
    const vault = createTestApp();
    const { admin } = await vault.setUpHousehold();
    const email = testMember.email.toUpperCase();

    await expect(
      admin.client.people.create({ name: "Leo Mustermann", signIn: { email, password: newPassword } }),
    ).rejects.toMatchObject({ code: "EMAIL_TAKEN", defined: true });
    expect(await admin.client.people.list()).toHaveLength(2);
  });

  test("renames a person, who signs in under the new name", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.people.rename({ id: member.id, name: "Erika Musterfrau" });

    expect(await memberSession.client.me.get()).toMatchObject({ name: "Erika Musterfrau" });
  });

  test("sets a new password for someone who forgot theirs, and signs them out", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.people.setPassword({ id: member.id, password: newPassword });

    await expect(memberSession.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(401);
    expect((await vault.signInRequest(testMember.email, newPassword)).status).toBe(200);
  });

  test("stops someone signing in at once, and keeps them as a person", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.people.stopSignIn({ id: member.id });

    await expect(memberSession.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await vault.signInRequest(testMember.email, testMember.password)).status).toBe(401);
    expect(await admin.client.people.list()).toContainEqual({
      id: member.id,
      name: member.name,
      signIn: null,
    });
  });

  test("removes a person, and their sign-in with them", async () => {
    const vault = createTestApp();
    const { admin, member, memberSession } = await vault.setUpHousehold();

    await admin.client.people.remove({ id: member.id });

    await expect(memberSession.client.me.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await admin.client.people.list()).map(({ name }) => name)).toEqual([testAdmin.name]);
  });

  test("cannot remove a person who still has documents", async () => {
    const vault = createTestApp();
    const library = await setUpLibrary(vault);
    const flat = await library.admin.client.persons.create({ name: "Flat" });
    await library.addDocument(undefined, { personIds: [flat.id] });

    await expect(library.admin.client.people.remove({ id: flat.id })).rejects.toMatchObject({
      code: "CONFLICT",
      defined: true,
    });
    expect(await library.admin.client.persons.list()).toContainEqual(flat);
  });

  test("never removes the admin or stops their sign-in", async () => {
    const vault = createTestApp();
    const admin = await vault.setUpAdmin();
    const { id } = await admin.client.me.get();
    const forbidden = { code: "FORBIDDEN", defined: true };

    await expect(admin.client.people.stopSignIn({ id })).rejects.toMatchObject(forbidden);
    await expect(admin.client.people.remove({ id })).rejects.toMatchObject(forbidden);
    expect(await admin.client.me.get()).toMatchObject({ id, role: "admin" });
  });
});

describe("a member who is not the admin", () => {
  test("cannot change the People list", async () => {
    const vault = createTestApp();
    const { admin, memberSession } = await vault.setUpHousehold();
    const { id: adminId } = await admin.client.me.get();
    const forbidden = { code: "FORBIDDEN", defined: true };
    const people = memberSession.client.people;

    await expect(people.list()).rejects.toMatchObject(forbidden);
    await expect(people.create({ name: "Leo Mustermann" })).rejects.toMatchObject(forbidden);
    await expect(people.setPassword({ id: adminId, password: newPassword })).rejects.toMatchObject(forbidden);
    await expect(people.remove({ id: adminId })).rejects.toMatchObject(forbidden);
    expect((await vault.signInRequest(testAdmin.email, testAdmin.password)).status).toBe(200);
  });

  test("cannot make themselves admin through Better Auth's own endpoints", async () => {
    const vault = createTestApp();
    const { member, memberSession } = await vault.setUpHousehold();

    // Better Auth's admin routes are not reachable at all, so the id sent does not matter.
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
