import assert from "node:assert/strict";
import test from "node:test";
import { getSafeNextPath } from "../src/lib/auth/roles.ts";

test("el retorno luego de autenticarse conserva la ficha y las opciones locales", () => {
  assert.equal(getSafeNextPath("/precios?estacion=abc#ahorro"), "/precios?estacion=abc#ahorro");
  assert.equal(getSafeNextPath("/publicidad"), "/publicidad");
});

test("las redirecciones de sesión se mantienen dentro del origen", () => {
  for (const input of [null, "https://evil.invalid", "//evil.invalid", "/\\evil.invalid", "/.//evil.invalid", "/\nevil.invalid"]) {
    assert.equal(getSafeNextPath(input), null);
  }
});
