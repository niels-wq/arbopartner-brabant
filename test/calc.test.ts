import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { akcSanctionExtra, caseManagerGapWorkdays, caseManagerHoursPerWeek, caseManagerHoursPerYear, compareEmployment, dayCost, defaultCompareInput, grossMonthlyFromCbs, longCasesPerEmployee, matchCasemanager, overnameDaysPerLongCase, RISK, sanctionChancePerLongCase, savings, TNO } from "../src/lib/calc.ts";
import { savingHeadline } from "../src/lib/compare-view.ts";
import { pct } from "../src/lib/format.ts";
import { hourlySavingPct, monthlyCost } from "../src/lib/rates.ts";

describe("tarief", () => {
  it("rekent een maandbedrag als uren × tarief × 52 / 12", () => {
    assert.equal(monthlyCost(10, 112.5), 4875);
    assert.equal(monthlyCost(20, 107.5), (20 * 107.5 * 52) / 12);
    assert.equal(monthlyCost(24, 102.5), 10660);
    assert.equal(monthlyCost(24, 125), 13000);
    assert.equal(monthlyCost(20, 115), (20 * 115 * 52) / 12);
    assert.equal(monthlyCost(24, 110), 11440);
    assert.equal(monthlyCost(10, 137.5), (10 * 137.5 * 52) / 12);
    assert.equal(monthlyCost(20, 131.5), (20 * 131.5 * 52) / 12);
  });

  it("zet de besparing op het uurtarief tegenover 10 uur van hetzelfde niveau", () => {
    assert.equal(hourlySavingPct("medior", 10), 0);
    assert.equal(hourlySavingPct("medior", 20), ((112.5 - 107.5) / 112.5) * 100);
    assert.equal(hourlySavingPct("medior", 24), ((112.5 - 102.5) / 112.5) * 100);
    assert.equal(hourlySavingPct("medior-plus", 20), ((120 - 115) / 120) * 100);
    assert.equal(hourlySavingPct("medior-plus", 24), ((120 - 110) / 120) * 100);
    assert.equal(hourlySavingPct("senior", 20), ((137.5 - 131.5) / 137.5) * 100);
    assert.equal(hourlySavingPct("senior", 24), ((137.5 - 125) / 137.5) * 100);
    assert.equal(pct(hourlySavingPct("medior", 20)), "4,4%");
    assert.equal(pct(hourlySavingPct("medior", 24)), "8,9%");
    assert.equal(pct(hourlySavingPct("medior-plus", 20)), "4,2%");
    assert.equal(pct(hourlySavingPct("medior-plus", 24)), "8,3%");
    assert.equal(pct(hourlySavingPct("senior", 20)), "4,4%");
    assert.equal(pct(hourlySavingPct("senior", 24)), "9,1%");
  });
});

describe("match", () => {
  const base = {
    size: "35-75" as const,
    headcount: 50,
    absence: "lt4" as const,
    long: "0-1" as const,
    nature: "fysiek" as const,
    year1: false,
    sanction: false,
    hr: "team" as const,
    sector: false,
  };

  it("kiest medior en basis bij een lage score", () => {
    const result = matchCasemanager(base);
    assert.equal(result.score, 0);
    assert.equal(result.level, "medior");
    assert.equal(result.block, 10);
    assert.equal(result.billedHours, 10);
    assert.equal(result.hourly, 112.5);
    assert.equal(result.monthly, 4875);
  });

  it("forceert senior bij sanctierisico én psychisch verzuim", () => {
    const result = matchCasemanager({
      ...base,
      nature: "psychisch",
      sanction: true,
    });
    assert.equal(result.score, 5);
    assert.equal(result.override, true);
    assert.equal(result.level, "senior");
    assert.equal(result.spoed, true);
  });

  it("stapt een pakket omhoog vanaf score 8", () => {
    const result = matchCasemanager({
      ...base,
      headcount: 120,
      size: "76-200",
      absence: "gt6",
      long: "5+",
      nature: "gemengd",
      hr: "one",
    });
    assert.ok(result.score >= 8);
    assert.equal(result.block, 20);
    assert.equal(result.steppedUp, true);
  });
});

describe("besparing", () => {
  it("houdt arbo en begeleiding vast en indexeert het loondeel", () => {
    assert.equal(dayCost(36500), 409.5);
    const result = savings({
      employees: 100,
      absencePct: 6,
      annualWage: 36500,
      longCases: 2,
      scenarioPoints: 1,
      level: "medior",
      weeklyHours: 10,
    });
    assert.equal(result.costNow, 540540);
    assert.equal(result.grossSaving, 90090);
    assert.equal(result.guidanceCost, 58500);
    assert.equal(result.net, 31590);
    assert.equal(result.sanctionRisk, 94900);
  });
});

describe("vergelijking", () => {
  it("leidt casemanageruren af uit medewerkers en verzuim", () => {
    assert.equal(caseManagerHoursPerWeek(100, 5.4), 10);
    assert.equal(caseManagerHoursPerYear(100, 5.4), 520);
    assert.ok(caseManagerHoursPerWeek(35, 5.4) < 10);
    assert.ok(caseManagerHoursPerWeek(200, 10.8) > caseManagerHoursPerWeek(200, 5.4));
    const page = readFileSync("src/components/calculators/CompareCalc.astro", "utf8");
    assert.match(page, /name="employees"/);
    assert.match(page, /name="org"/);
    assert.match(page, /type="range"/);
    assert.match(page, /Stuur mij dit rapport/);
    assert.match(page, /calendly: true/);
    assert.match(readFileSync("src/scripts/report.ts", "utf8"), /data-calendly/);
    assert.match(page, /history\.replaceState/);
    assert.match(page, /Aannames en bronnen/);
    assert.match(page, /min="35"/);
    assert.match(page, /max="500"/);
  });

  it("betaalt bij tien uur een volledig contract en niet een fractie fte", () => {
    const input = defaultCompareInput();
    assert.equal(input.grossMonthly, grossMonthlyFromCbs(40));
    const result = compareEmployment(input);
    assert.equal(result.detachedHourly, 112.5);
    assert.equal(result.detachedYear, 58500);
    assert.equal(result.billedHours, 10);
    assert.equal(result.people, 1);
    assert.ok(result.saving > 50000);
    assert.equal(savingHeadline(result).positive, true);
    assert.match(savingHeadline(result).text, /^U bespaart circa /);
    assert.match(savingHeadline(result).text, /circa \d+(,\d+)?%/);
    assert.equal(Math.round(result.employed.premiumPct * 10000), 1849);
    const personSum = result.lines.filter((line) => line.scope === "person").reduce((sum, line) => sum + line.amount, 0);
    assert.equal(Math.round(personSum), Math.round(result.employed.annualPerPerson));
    assert.equal(Math.round(result.employmentYear), Math.round(result.employed.annualPerPerson + result.organisationRisk));
    assert.ok(result.directYear > 0);
    assert.ok(result.riskYear > result.organisationRisk);
    assert.match(readFileSync("src/lib/compare-view.ts", "utf8"), /ap-plot-risk/);
    assert.match(readFileSync("src/lib/compare-view.ts", "utf8"), /Directe kosten/);
  });

  it("valt bij de standaard binnen 35 tot 500 medewerkers in het voordeel van inhuren", () => {
    for (const level of ["medior", "medior-plus", "senior"] as const) {
      for (let employees = 35; employees <= 500; employees += 1) {
        const hours = caseManagerHoursPerWeek(employees, 5.4);
        const result = compareEmployment(
          defaultCompareInput({ level, neededHours: hours, employees, orgAbsencePct: 5.4 }),
        );
        assert.ok(result.saving > 0, `${level} bij ${employees} medewerkers: ${result.saving}`);
      }
    }
  });

  it("rekent de drie organisatieregels apart en laat ze op nul verdwijnen", () => {
    const input = defaultCompareInput({ employees: 100, orgAbsencePct: 5.4 });
    const result = compareEmployment(input);
    const longCases = 100 * longCasesPerEmployee();
    const day = dayCost(TNO.referenceWage);
    assert.equal(result.longCases, longCases);
    assert.equal(input.sanctionChance, sanctionChancePerLongCase());
    assert.equal(input.sanctionChance, RISK.substantiveSanctions2025 / RISK.week42Notifications2025);
    assert.equal(input.sanctionWeeks, 52);
    assert.equal(input.sickAnnualWage, TNO.referenceWage);
    assert.equal(input.overnameWeeks, 8);
    assert.equal(input.continuiteitDaysPerGapWeek, 1);
    assert.equal(input.loonwaardeSanctionExtra, akcSanctionExtra());
    assert.equal(akcSanctionExtra(), 0.112 - 0.048);
    assert.equal(result.sanctionCost, input.sanctionChance * input.sickAnnualWage * longCases);
    assert.equal(result.sanctionExtraCost, akcSanctionExtra() * input.sickAnnualWage * longCases);
    assert.equal(result.overnameCost, longCases * overnameDaysPerLongCase(8, 3) * day);
    const gapWeeks = caseManagerGapWorkdays({
      contractHours: 40,
      absencePct: 5.4,
      publicHolidays: 6,
      vacancyCalendarDays: 60,
      tenureYears: 3,
    }) / 5;
    assert.equal(result.continuiteitCost, longCases * gapWeeks * day);
    assert.equal(result.loonwaardeCost, 100 * 0.5 * day);
    const labels = result.lines.filter((line) => line.scope === "organisation").map((line) => line.label);
    assert.deepEqual(labels, [
      "Overnametijd en inwerkperiode",
      "Verlies van continuïteit",
      "Slechte koppeling aan loonwaarde",
    ]);
    const loonwaardeLine = result.lines.find((line) => line.label === "Slechte koppeling aan loonwaarde");
    assert.equal(loonwaardeLine?.amount, result.loonwaardeCost + result.sanctionCost + result.sanctionExtraCost);
    assert.equal(
      result.organisationRisk,
      result.overnameCost + result.continuiteitCost + (loonwaardeLine?.amount ?? 0),
    );
    const zero = compareEmployment(
      defaultCompareInput({
        sanctionChance: 0,
        overnameWeeks: 0,
        continuiteitDaysPerGapWeek: 0,
        loonwaardeExtraDays: 0,
        loonwaardeSanctionExtra: 0,
      }),
    );
    assert.equal(zero.organisationRisk, 0);
    const noDiscount = compareEmployment(
      defaultCompareInput({ spoor2Count: 0, adCount: 0, employees: 100, orgAbsencePct: 5.4 }),
    );
    assert.equal(noDiscount.interventionSaving, 0);
    assert.equal(noDiscount.detachedNet, noDiscount.detachedYear);
    const withDiscount = compareEmployment(input);
    assert.equal(withDiscount.spoor2Saving, input.spoor2Count * input.spoor2Price * (input.spoor2DiscountPct / 100));
    assert.equal(withDiscount.adSaving, input.adCount * input.adPrice * (input.adDiscountPct / 100));
    assert.equal(withDiscount.saving, withDiscount.employmentYear - withDiscount.detachedNet);
    assert.equal(input.spoor2DiscountPct, 10);
    assert.equal(input.adDiscountPct, 8);
    assert.equal(input.spoor2Price, 1250);
    assert.equal(input.adPrice, 1095);
  });

  it("houdt een hoge caseload eerlijk zodra de risicoposten uit staan", () => {
    const senior = compareEmployment(
      defaultCompareInput({
        level: "senior",
        neededHours: 24,
        sanctionChance: 0,
        overnameWeeks: 0,
        continuiteitDaysPerGapWeek: 0,
        loonwaardeExtraDays: 0,
        loonwaardeSanctionExtra: 0,
      }),
    );
    assert.equal(senior.detachedHourly, 125);
    assert.equal(senior.detachedYear, 156000);
    assert.ok(senior.saving < 0);
    assert.equal(savingHeadline(senior).positive, false);
    assert.match(savingHeadline(senior).text, /dienstverband circa/);
    const full = compareEmployment(defaultCompareInput({ neededHours: 40, employees: 100 }));
    assert.equal(full.people, 2);
    const noDemand = compareEmployment(defaultCompareInput({ neededHours: 0, employees: 100, orgAbsencePct: 0 }));
    assert.equal(noDemand.people, 1);
    assert.ok(noDemand.saving > 0);
  });

  it("laat een eindejaarsuitkering en de transitievergoeding de jaarkosten bewegen", () => {
    const base = compareEmployment(defaultCompareInput());
    const withBonus = compareEmployment(defaultCompareInput({ yearEndPct: 6.5 }));
    assert.ok(withBonus.employmentYear > base.employmentYear);
    const withoutTransition = compareEmployment(defaultCompareInput({ includeTransition: false }));
    assert.ok(withoutTransition.employmentYear < base.employmentYear);
    assert.equal(withoutTransition.employed.transitionAnnual, 0);
  });
});
