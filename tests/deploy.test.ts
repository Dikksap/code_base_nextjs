import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// `docker` palsu: mencatat argumen, image ID dan kegagalan diatur lewat env.
const FAKE_DOCKER = `#!/usr/bin/env bash
args="$*"
echo "$args" >> "$FAKE_LOG"
case "$args" in
  *"config --images"*) printf 'postgres:17-alpine\\nghcr.io/dikksap/code_base_nextjs:latest\\n' ;;
  "image inspect"*) echo "$FAKE_NEW_ID" ;;
  *"ps -q app"*) [ -n "$FAKE_OLD_ID" ] && echo container-app ;;
  "inspect"*) echo "$FAKE_OLD_ID" ;;
  *" pull "*) [ "$FAKE_FAIL" != pull ] || { echo "denied" >&2; exit 1; } ;;
  *" run --rm migrate") [ "$FAKE_FAIL" != migrate ] || exit 1 ;;
  *" up -d --wait app") [ "$FAKE_FAIL" != up ] || exit 1 ;;
esac
exit 0
`;

let dir: string;

function deploy(env: { old: string; next: string; fail?: "pull" | "migrate" | "up" }) {
  const result = spawnSync("bash", [join(dir, "deploy.sh")], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      FAKE_LOG: join(dir, "log"),
      FAKE_OLD_ID: env.old,
      FAKE_NEW_ID: env.next,
      FAKE_FAIL: env.fail ?? "",
    },
  });
  const calls = existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8").trim().split("\n") : [];
  const index = (suffix: string) => calls.findIndex((c) => c.endsWith(suffix));
  return { code: result.status, migrate: index("run --rm migrate"), up: index("up -d --wait app"), pruned: calls.some((c) => c.startsWith("image prune")) };
}

describe("deploy/deploy.sh", () => {
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "deploy-"));
    copyFileSync("deploy/deploy.sh", join(dir, "deploy.sh"));
    writeFileSync(join(dir, "docker"), FAKE_DOCKER);
    chmodSync(join(dir, "docker"), 0o755);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("tidak melakukan apa-apa bila image sama", () => {
    writeFileSync(join(dir, ".deployed"), "sha256:a\n");
    const r = deploy({ old: "sha256:a", next: "sha256:a" });
    expect(r).toEqual({ code: 0, migrate: -1, up: -1, pruned: false });
  });

  it("migrasi dulu, baru ganti aplikasi", () => {
    const r = deploy({ old: "sha256:a", next: "sha256:b" });
    expect(r.code).toBe(0);
    expect(r.migrate).toBeGreaterThanOrEqual(0);
    expect(r.up).toBeGreaterThan(r.migrate);
  });

  it("aplikasi lama tetap bila migrasi gagal", () => {
    const r = deploy({ old: "sha256:a", next: "sha256:b", fail: "migrate" });
    expect(r.code).not.toBe(0);
    expect(r.migrate).toBeGreaterThanOrEqual(0);
    expect(r.up).toBe(-1);
  });

  it("aplikasi lama tetap bila pull gagal", () => {
    const r = deploy({ old: "sha256:a", next: "sha256:b", fail: "pull" });
    expect(r.code).not.toBe(0);
    expect(r).toMatchObject({ migrate: -1, up: -1 });
  });

  it("memasang aplikasi bila belum ada container", () => {
    const r = deploy({ old: "", next: "sha256:b" });
    expect(r.code).toBe(0);
    expect(r.up).toBeGreaterThan(r.migrate);
  });

  it("tetap migrasi bila container diganti manual sebelum migrasi sukses", () => {
    writeFileSync(join(dir, ".deployed"), "sha256:a\n");
    const r = deploy({ old: "sha256:b", next: "sha256:b" });
    expect(r.migrate).toBeGreaterThanOrEqual(0);
  });

  it("gagal dan dicoba lagi bila versi baru tidak sehat", () => {
    const first = deploy({ old: "sha256:a", next: "sha256:b", fail: "up" });
    expect(first.code).not.toBe(0);
    expect(first.pruned).toBe(false);
    rmSync(join(dir, "log"));
    const second = deploy({ old: "sha256:b", next: "sha256:b", fail: "up" });
    expect(second.code).not.toBe(0);
  });
});
