import { describe, expect, it } from "vitest";

import { parseIamName } from "../src/domain/iam-names";

const SET = "0123456789abcdef";

describe("parseIamName", () => {
  it("reads an IAM role ARN with no path", () => {
    expect(parseIamName("arn:aws:iam::123456789012:role/Admin")).toEqual({
      kind: "role-arn",
      partition: "aws",
      accountId: "123456789012",
      path: "/",
      roleName: "Admin",
      permissionSet: null,
    });
  });

  it("keeps the last segment as the name of a role with a path", () => {
    expect(
      parseIamName(
        `arn:aws:iam::123456789012:role/aws-reserved/sso.amazonaws.com/ap-northeast-1/AWSReservedSSO_X_${SET}`,
      ),
    ).toEqual({
      kind: "role-arn",
      partition: "aws",
      accountId: "123456789012",
      path: "/aws-reserved/sso.amazonaws.com/ap-northeast-1/",
      roleName: `AWSReservedSSO_X_${SET}`,
      permissionSet: "X",
    });
  });

  it("reads an assumed-role ARN", () => {
    expect(
      parseIamName(
        "arn:aws:sts::123456789012:assumed-role/Admin/someone@example.com",
      ),
    ).toEqual({
      kind: "assumed-role-arn",
      partition: "aws",
      accountId: "123456789012",
      roleName: "Admin",
      sessionName: "someone@example.com",
      permissionSet: null,
    });
  });

  it("reads the permission set of an assumed Identity Center role", () => {
    expect(
      parseIamName(
        `arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_Admin_${SET}/someone`,
      ),
    ).toMatchObject({
      kind: "assumed-role-arn",
      roleName: `AWSReservedSSO_Admin_${SET}`,
      sessionName: "someone",
      permissionSet: "Admin",
    });
  });

  it("reads a bare reserved role name", () => {
    expect(parseIamName(`AWSReservedSSO_Admin_${SET}`)).toEqual({
      kind: "reserved-role-name",
      roleName: `AWSReservedSSO_Admin_${SET}`,
      permissionSet: "Admin",
    });
  });

  it("keeps underscores in the permission set", () => {
    expect(parseIamName(`AWSReservedSSO_Data_Admin_${SET}`)).toEqual({
      kind: "reserved-role-name",
      roleName: `AWSReservedSSO_Data_Admin_${SET}`,
      permissionSet: "Data_Admin",
    });
  });

  it("reads other partitions", () => {
    expect(
      parseIamName("arn:aws-cn:iam::123456789012:role/Admin"),
    ).toMatchObject({
      kind: "role-arn",
      partition: "aws-cn",
      roleName: "Admin",
    });
    expect(
      parseIamName(
        "arn:aws-us-gov:sts::123456789012:assumed-role/Admin/someone",
      ),
    ).toMatchObject({
      kind: "assumed-role-arn",
      partition: "aws-us-gov",
      roleName: "Admin",
    });
  });

  it("gives no permission set without a 16 lowercase hex suffix", () => {
    expect(parseIamName("AWSReservedSSO_Admin_hash")).toBeNull();
    expect(
      parseIamName(`AWSReservedSSO_Admin_${SET.toUpperCase()}`),
    ).toBeNull();
    expect(parseIamName("AWSReservedSSO_Admin_0123456789abcde")).toBeNull();
    expect(
      parseIamName("arn:aws:iam::123456789012:role/AWSReservedSSO_Admin_hash"),
    ).toMatchObject({ kind: "role-arn", permissionSet: null });
    expect(
      parseIamName(
        "arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_Admin_hash/someone",
      ),
    ).toMatchObject({ kind: "assumed-role-arn", permissionSet: null });
  });

  it("needs a non-empty permission set", () => {
    expect(parseIamName(`AWSReservedSSO__${SET}`)).toBeNull();
  });

  it("returns null for text that is none of the forms", () => {
    for (const text of [
      "",
      "Admin",
      "role/Admin",
      "a/b/Admin",
      "arn:aws:iam::12345:role/X",
      "arn:aws:sts::123456789012:role/X",
      "arn:aws:iam::123456789012:role/a//b",
      "arn:aws:iam::123456789012:role/",
      "arn:aws:sts::123456789012:assumed-role/Admin",
      "arn:aws:sts::123456789012:assumed-role/Admin/",
    ])
      expect(parseIamName(text), text).toBeNull();
  });

  it("ignores surrounding whitespace", () => {
    expect(parseIamName(`  AWSReservedSSO_Admin_${SET}\n`)).toMatchObject({
      kind: "reserved-role-name",
      permissionSet: "Admin",
    });
    expect(
      parseIamName(" arn:aws:iam::123456789012:role/Admin "),
    ).toMatchObject({ kind: "role-arn", roleName: "Admin" });
  });
});
