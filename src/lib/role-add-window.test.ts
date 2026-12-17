import { PROJECT_ERROR_CODES } from "./project-error-codes";
import {
  ROLE_ADD_DEADLINE_PASSED_CODES,
  ROLE_ADD_BLOCK_COPY,
  isRoleAddDeadlineRefusal,
  roleAddBlock,
  roleAddingClosed,
  roleBuilderMode,
} from "./role-add-window";

// December: Cairo is UTC+2, so Cairo midnight starting 18 Dec is 22:00Z on 17 Dec.
const DEADLINE = "2026-12-17T10:00:00.000Z";

describe("roleAddingClosed", () => {
  it.each([null, undefined, "", "not a date"])(
    "stays open with no readable deadline (%p)",
    (deadline) => {
      expect(
        roleAddingClosed(deadline, new Date("2030-01-01T00:00:00.000Z")),
      ).toBe(false);
    },
  );

  it("stays open before the deadline day", () => {
    expect(
      roleAddingClosed(DEADLINE, new Date("2026-12-16T12:00:00.000Z")),
    ).toBe(false);
  });

  it("stays open through the whole deadline day in Cairo, after the deadline instant", () => {
    expect(
      roleAddingClosed(DEADLINE, new Date("2026-12-17T10:00:01.000Z")),
    ).toBe(false);
    // 23:59 in Cairo.
    expect(
      roleAddingClosed(DEADLINE, new Date("2026-12-17T21:59:59.000Z")),
    ).toBe(false);
  });

  it("closes at Cairo midnight after the deadline day", () => {
    expect(
      roleAddingClosed(DEADLINE, new Date("2026-12-17T22:00:00.000Z")),
    ).toBe(true);
    expect(
      roleAddingClosed(DEADLINE, new Date("2027-02-01T09:00:00.000Z")),
    ).toBe(true);
  });

  it("reads a deadline stored as Cairo midnight as that Cairo day", () => {
    const cairoMidnight = "2026-12-16T22:00:00.000Z"; // 17 Dec, 00:00 Cairo
    expect(
      roleAddingClosed(cairoMidnight, new Date("2026-12-17T21:00:00.000Z")),
    ).toBe(false);
    expect(
      roleAddingClosed(cairoMidnight, new Date("2026-12-17T22:00:00.000Z")),
    ).toBe(true);
  });

  it("uses Cairo summer time (UTC+3) too", () => {
    const summer = "2026-07-10T09:00:00.000Z";
    expect(roleAddingClosed(summer, new Date("2026-07-10T20:59:59.000Z"))).toBe(
      false,
    );
    expect(roleAddingClosed(summer, new Date("2026-07-10T21:00:00.000Z"))).toBe(
      true,
    );
  });

  it("knows the deadline refusal codes, the planned one first", () => {
    expect(PROJECT_ERROR_CODES.RoleDeadlinePassed).toBe(
      "PROJECT_ROLE_DEADLINE_PASSED",
    );
    expect(ROLE_ADD_DEADLINE_PASSED_CODES).toEqual([
      PROJECT_ERROR_CODES.RoleDeadlinePassed,
      PROJECT_ERROR_CODES.DeadlinePassed,
      PROJECT_ERROR_CODES.ApplyDeadlinePast,
    ]);
  });
});

describe("roleAddBlock", () => {
  const after = new Date("2026-12-18T08:00:00.000Z");
  const sameDay = new Date("2026-12-17T20:00:00.000Z");

  describe("without canAddRoles (the app decides by the deadline)", () => {
    it("is open while the deadline day lasts, and with no deadline", () => {
      expect(roleAddBlock({ applyDeadline: DEADLINE }, sameDay)).toBeNull();
      expect(roleAddBlock({ applyDeadline: null }, after)).toBeNull();
    });

    it("is the deadline after its day", () => {
      expect(roleAddBlock({ applyDeadline: DEADLINE }, after)).toBe("deadline");
    });

    it("leaves frozen roles to the screens, as before", () => {
      expect(
        roleAddBlock({ applyDeadline: null, rolesFrozen: true }, after),
      ).toBeNull();
    });
  });

  describe("with the server's canAddRoles (it decides on its own)", () => {
    it("true opens adding, even after the deadline day by the phone", () => {
      expect(
        roleAddBlock({ applyDeadline: DEADLINE, canAddRoles: true }, after),
      ).toBeNull();
    });

    it("false closes adding, even before the deadline", () => {
      expect(
        roleAddBlock({ applyDeadline: DEADLINE, canAddRoles: false }, sameDay),
      ).not.toBeNull();
      expect(
        roleAddBlock({ applyDeadline: null, canAddRoles: false }, sameDay),
      ).not.toBeNull();
    });

    it("names the reason: the deadline, then frozen roles, else not editable", () => {
      expect(
        roleAddBlock(
          { applyDeadline: DEADLINE, rolesFrozen: true, canAddRoles: false },
          after,
        ),
      ).toBe("deadline");
      expect(
        roleAddBlock(
          { applyDeadline: DEADLINE, rolesFrozen: true, canAddRoles: false },
          sameDay,
        ),
      ).toBe("frozen");
      expect(
        roleAddBlock(
          { applyDeadline: null, rolesFrozen: false, canAddRoles: false },
          after,
        ),
      ).toBe("notEditable");
    });
  });

  it("has copy for every reason", () => {
    expect(ROLE_ADD_BLOCK_COPY).toEqual({
      deadline: "projects.role.addClosed",
      frozen: "projects.role.errors.rolesFrozen",
      notEditable: "projects.logistics.errors.notEditable",
    });
  });
});

describe("roleBuilderMode", () => {
  const after = new Date("2026-12-18T08:00:00.000Z");
  const sameDay = new Date("2026-12-17T20:00:00.000Z");

  it("adds while the deadline day lasts, and with no deadline", () => {
    expect(
      roleBuilderMode({
        isEdit: false,
        project: { applyDeadline: DEADLINE },
        now: sameDay,
      }),
    ).toEqual({
      kind: "add",
    });
    expect(
      roleBuilderMode({
        isEdit: false,
        project: { applyDeadline: null },
        now: after,
      }),
    ).toEqual({
      kind: "add",
    });
  });

  it("shows the reason, not the form, when adding is closed", () => {
    expect(
      roleBuilderMode({
        isEdit: false,
        project: { applyDeadline: DEADLINE },
        now: after,
      }),
    ).toEqual({
      kind: "addClosed",
      copy: "projects.role.addClosed",
    });
    expect(
      roleBuilderMode({
        isEdit: false,
        project: { applyDeadline: null, rolesFrozen: true, canAddRoles: false },
        now: sameDay,
      }),
    ).toEqual({ kind: "addClosed", copy: "projects.role.errors.rolesFrozen" });
  });

  it("follows the server's canAddRoles over the phone's clock", () => {
    expect(
      roleBuilderMode({
        isEdit: false,
        project: { applyDeadline: DEADLINE, canAddRoles: true },
        now: after,
      }),
    ).toEqual({ kind: "add" });
  });

  it("always edits an existing role", () => {
    expect(
      roleBuilderMode({
        isEdit: true,
        project: { applyDeadline: DEADLINE, canAddRoles: false },
        now: after,
      }),
    ).toEqual({ kind: "edit" });
  });
});

describe("isRoleAddDeadlineRefusal", () => {
  it("is a deadline code on an add", () => {
    expect(
      isRoleAddDeadlineRefusal({ code: "PROJECT_ROLE_DEADLINE_PASSED" }, false),
    ).toBe(true);
    expect(
      isRoleAddDeadlineRefusal(
        { code: PROJECT_ERROR_CODES.DeadlinePassed },
        false,
      ),
    ).toBe(true);
    expect(
      isRoleAddDeadlineRefusal(
        { code: PROJECT_ERROR_CODES.ApplyDeadlinePast },
        false,
      ),
    ).toBe(true);
  });

  it("is not an edit, another code, or no answer", () => {
    expect(
      isRoleAddDeadlineRefusal(
        { code: PROJECT_ERROR_CODES.DeadlinePassed },
        true,
      ),
    ).toBe(false);
    expect(
      isRoleAddDeadlineRefusal(
        { code: PROJECT_ERROR_CODES.RolesFrozen },
        false,
      ),
    ).toBe(false);
    expect(isRoleAddDeadlineRefusal({}, false)).toBe(false);
    expect(isRoleAddDeadlineRefusal(null, false)).toBe(false);
  });
});
