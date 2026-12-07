import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after, before, describe } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");

let tempOutDir = "";
let plans;
let validations;

function compileProjectModule(relativeSourcePath, outFileName, replacements = []) {
  const sourcePath = path.resolve(process.cwd(), relativeSourcePath);
  const sourceCode = fs.readFileSync(sourcePath, "utf8");

  const transpiled = ts.transpileModule(sourceCode, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  let outputText = transpiled.outputText;
  for (const [pattern, target] of replacements) {
    outputText = outputText.replace(pattern, target);
  }

  const outFilePath = path.join(tempOutDir, outFileName);
  fs.writeFileSync(outFilePath, outputText, "utf8");
  return require(outFilePath);
}

before(() => {
  tempOutDir = fs.mkdtempSync(path.join(os.tmpdir(), "gasope-hu03-tests-"));

  plans = compileProjectModule("src/lib/subscriptions/plans.ts", "plans.cjs");
  validations = compileProjectModule(
    "src/lib/validations/subscriptions.ts",
    "validations.cjs",
    [
      [
        /require\("@\/lib\/subscriptions\/plans"\)/g,
        `require(${JSON.stringify(path.join(tempOutDir, "plans.cjs"))})`,
      ],
      [
        /require\("zod"\)/g,
        `require(${JSON.stringify(path.resolve(process.cwd(), "node_modules/zod"))})`,
      ],
    ]
  );
});

after(() => {
  if (tempOutDir && fs.existsSync(tempOutDir)) {
    fs.rmSync(tempOutDir, { recursive: true, force: true });
  }
});

describe("HU-03 — Catálogo centralizado de planes y precios", () => {
  test("mantiene los 4 planes definidos en subscription_plan con precios MVP provisionales", () => {
    assert.deepEqual(plans.SUBSCRIPTION_PLAN_ORDER, [
      "GRATUITO",
      "BASICO",
      "PRO",
      "CORPORATIVO",
    ]);
    assert.equal(plans.SUBSCRIPTION_PLANS.GRATUITO.pricePen, 0);
    assert.equal(plans.SUBSCRIPTION_PLANS.BASICO.pricePen, 10);
    assert.equal(plans.SUBSCRIPTION_PLANS.PRO.pricePen, 21);
    assert.equal(plans.SUBSCRIPTION_PLANS.CORPORATIVO.pricePen, 39);
  });

  test("formatea correctamente montos en Soles (S/ XX.XX)", () => {
    assert.equal(plans.formatPen(0), "S/ 0.00");
    assert.equal(plans.formatPen(10), "S/ 10.00");
    assert.equal(plans.formatPen(21), "S/ 21.00");
    assert.equal(plans.formatPen(39), "S/ 39.00");
    assert.equal(plans.formatPen(Number.NaN), "S/ 0.00");
  });

  test("asigna estado inicial ACTIVA para GRATUITO y PENDIENTE para planes pagados", () => {
    assert.equal(plans.getInitialSubscriptionStatus("GRATUITO"), "ACTIVA");
    assert.equal(plans.getInitialSubscriptionStatus("BASICO"), "PENDIENTE");
    assert.equal(plans.getInitialSubscriptionStatus("PRO"), "PENDIENTE");
    assert.equal(plans.getInitialSubscriptionStatus("CORPORATIVO"), "PENDIENTE");
  });
});

describe("HU-03 / Coordinación HU-12 — Vigencia y cálculo de fechas", () => {
  test("al registrar solicitud en HU-03, ends_at es null tanto en GRATUITO como en PENDIENTE", () => {
    const requestedAt = new Date("2026-06-15T12:00:00.000Z");

    for (const plan of plans.SUBSCRIPTION_PLAN_ORDER) {
      const period = plans.buildInitialSubscriptionPeriod(plan, requestedAt);
      assert.equal(period.startsAtIso, "2026-06-15T12:00:00.000Z");
      assert.equal(period.endsAtIso, null);
    }
  });

  test("al aprobar en HU-12, calcula 1 mes calendario exacto para planes pagados", () => {
    const freeApproved = plans.calculateApprovedSubscriptionPeriod(
      "GRATUITO",
      new Date("2026-06-15T12:00:00.000Z")
    );
    assert.equal(freeApproved.endsAtIso, null);

    const regularMonth = plans.calculateApprovedSubscriptionPeriod(
      "BASICO",
      new Date("2026-06-15T12:00:00.000Z")
    );
    assert.equal(regularMonth.endsAtIso, "2026-07-15T12:00:00.000Z");

    const janEndNonLeap = plans.calculateApprovedSubscriptionPeriod(
      "PRO",
      new Date("2026-01-31T10:30:00.000Z")
    );
    assert.equal(janEndNonLeap.endsAtIso, "2026-02-28T10:30:00.000Z");

    const janEndLeap = plans.calculateApprovedSubscriptionPeriod(
      "CORPORATIVO",
      new Date("2024-01-31T10:30:00.000Z")
    );
    assert.equal(janEndLeap.endsAtIso, "2024-02-29T10:30:00.000Z");
  });

  test("evalúa correctamente vigencia activa y texto de fechas según estado", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");

    assert.equal(
      plans.isSubscriptionCurrentlyActive({ status: "ACTIVA", ends_at: null }, now),
      true
    );
    assert.equal(
      plans.isSubscriptionCurrentlyActive(
        { status: "ACTIVA", ends_at: "2026-07-15T12:00:00.000Z" },
        now
      ),
      true
    );
    assert.equal(
      plans.isSubscriptionCurrentlyActive(
        { status: "ACTIVA", ends_at: "2026-06-01T12:00:00.000Z" },
        now
      ),
      false
    );
    assert.equal(
      plans.isSubscriptionCurrentlyActive({ status: "PENDIENTE", ends_at: null }, now),
      false
    );

    assert.equal(plans.formatSubscriptionDate(null, "ACTIVA"), "Sin vencimiento");
    assert.equal(
      plans.formatSubscriptionDate(null, "PENDIENTE"),
      "Inicia al aprobarse (1 mes)"
    );
    assert.equal(plans.formatSubscriptionDate(null, "CANCELADA"), "No aplica");
  });
});

describe("HU-03 — Validación Zod de solicitudes", () => {
  test("acepta planes válidos y normaliza stationId vacío a null", () => {
    const parsed = validations.createSubscriptionRequestSchema.safeParse({
      plan: "PRO",
      stationId: "",
    });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.plan, "PRO");
    assert.equal(parsed.data.stationId, null);
  });

  test("acepta UUID válido en stationId", () => {
    const stationId = "550e8400-e29b-41d4-a716-446655440000";
    const parsed = validations.createSubscriptionRequestSchema.safeParse({
      plan: "CORPORATIVO",
      stationId,
    });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.stationId, stationId);
  });

  test("rechaza planes inexistentes y UUIDs inválidos", () => {
    const badPlan = validations.createSubscriptionRequestSchema.safeParse({
      plan: "ULTRA_VIP",
      stationId: null,
    });
    assert.equal(badPlan.success, false);

    const badUuid = validations.createSubscriptionRequestSchema.safeParse({
      plan: "BASICO",
      stationId: "estacion-invalida",
    });
    assert.equal(badUuid.success, false);
  });
});

describe("HU-03 — Reglas de negocio y prevención de duplicados", () => {
  const stationA = "550e8400-e29b-41d4-a716-446655440001";
  const stationB = "550e8400-e29b-41d4-a716-446655440002";
  const now = new Date("2026-06-15T12:00:00.000Z");

  test("impide que CONDUCTOR vincule una estación propia", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [],
      targetPlan: "BASICO",
      stationId: stationA,
      userRole: "CONDUCTOR",
      now,
    });
    assert.equal(result.allowed, false);
    assert.equal(result.fieldError, "stationId");
  });

  test("impide duplicar el mismo plan ACTIVA en el mismo alcance", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [
        { plan: "GRATUITO", station_id: null, status: "ACTIVA", ends_at: null },
      ],
      targetPlan: "GRATUITO",
      stationId: null,
      userRole: "CONDUCTOR",
      now,
    });
    assert.equal(result.allowed, false);
  });

  test("impide activar GRATUITO en paralelo si existe un plan pago ACTIVA vigente en ese alcance", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [
        {
          plan: "PRO",
          station_id: stationA,
          status: "ACTIVA",
          ends_at: "2026-07-15T12:00:00.000Z",
        },
      ],
      targetPlan: "GRATUITO",
      stationId: stationA,
      userRole: "ADMIN_GRIFO",
      now,
    });
    assert.equal(result.allowed, false);
  });

  test("impide acumular más de una solicitud PENDIENTE en el mismo alcance", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [
        { plan: "BASICO", station_id: stationA, status: "PENDIENTE", ends_at: null },
      ],
      targetPlan: "PRO",
      stationId: stationA,
      userRole: "ADMIN_GRIFO",
      now,
    });
    assert.equal(result.allowed, false);
  });

  test("permite a ADMIN_GRIFO solicitar plan para otra estación diferente", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [
        { plan: "PRO", station_id: stationA, status: "PENDIENTE", ends_at: null },
      ],
      targetPlan: "CORPORATIVO",
      stationId: stationB,
      userRole: "ADMIN_GRIFO",
      now,
    });
    assert.equal(result.allowed, true);
  });

  test("permite renovar si la suscripción ACTIVA anterior ya venció", () => {
    const result = plans.evaluateSubscriptionEligibility({
      existingSubscriptions: [
        {
          plan: "PRO",
          station_id: stationA,
          status: "ACTIVA",
          ends_at: "2026-06-01T12:00:00.000Z",
        },
      ],
      targetPlan: "PRO",
      stationId: stationA,
      userRole: "ADMIN_GRIFO",
      now,
    });
    assert.equal(result.allowed, true);
  });
});
