import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { processSubmission } from "../server/forms.mjs";
import { validate } from "../server/forms.mjs";
import { resetRateLimit, signStamp } from "../server/spam.mjs";
import {
  DISCLAIMER,
  leesArboInvoer,
  maakArboAdvies,
  type ArboInvoer,
} from "../src/lib/arbo-advies.ts";
import {
  addDays,
  endOfSicknessWeek,
  firstWorkingDayAfter,
  formatIso,
  parseIsoDate,
} from "../src/lib/verzuim-tools.ts";

const day = (value: string) => {
  const date = parseIsoDate(value);
  assert.ok(date, value);
  return date;
};

function invoer(start: string, extra: Partial<ArboInvoer> = {}): ArboInvoer {
  return {
    eersteZiektedag: day(start),
    klacht: "fysiek",
    duur: "kort",
    omvang: "volledig",
    bedrijfsarts: "nee",
    functie: "",
    uren: "",
    ...extra,
  };
}

function actie(advies: ReturnType<typeof maakArboAdvies>, id: string) {
  return advies.acties.find((item) => item.id === id);
}

test("de data volgen de ziekteweken en de werkdag van UWV", () => {
  const start = day("2025-01-06");
  const advies = maakArboAdvies(invoer("2025-01-06"), day("2025-01-01"));
  const perId = Object.fromEntries(advies.tijdlijn.milestones.map((item) => [item.id, item]));
  assert.equal(formatIso(perId.probleemanalyse.end), "2025-02-16");
  assert.equal(formatIso(perId.plan.end), "2025-03-02");
  assert.equal(formatIso(perId.melding42.end), "2025-10-27");
  assert.equal(formatIso(endOfSicknessWeek(start, 42)), "2025-10-26");
  assert.notEqual(formatIso(perId.melding42.end), "2025-10-26");
  assert.equal(formatIso(perId.evaluatie.end), "2026-01-04");
  assert.equal(formatIso(perId.wiaBrief.start), "2026-09-07");
  assert.equal(formatIso(perId.wiaBrief.end), "2026-09-13");
  assert.equal(formatIso(perId.eindevaluatie.end), "2026-10-04");
  assert.equal(formatIso(perId.wiaDeadline.end), "2026-10-18");
  assert.equal(formatIso(perId.einde.end), "2027-01-03");
  assert.match(advies.rapport, /16 februari 2025/);
  assert.match(advies.rapport, /2 maart 2025/);
  assert.match(advies.rapport, /27 oktober 2025/);
  assert.match(advies.rapport, /4 januari 2026/);
  assert.match(advies.rapport, /4 oktober 2026/);
  assert.match(advies.rapport, /18 oktober 2026/);

  const maart = maakArboAdvies(invoer("2026-03-02"), day("2026-03-02"));
  const maartPerId = Object.fromEntries(maart.tijdlijn.milestones.map((item) => [item.id, item]));
  assert.equal(formatIso(maartPerId.probleemanalyse.end), "2026-04-12");
  assert.equal(formatIso(maartPerId.plan.end), "2026-04-26");
  assert.equal(formatIso(maartPerId.evaluatie.end), formatIso(endOfSicknessWeek(day("2026-03-02"), 52)));
  assert.equal(formatIso(maartPerId.wiaDeadline.end), formatIso(endOfSicknessWeek(day("2026-03-02"), 93)));
  assert.match(actie(maart, "arts")?.tekst ?? "", /12 april 2026/);
  assert.match(actie(maart, "plan")?.tekst ?? "", /26 april 2026/);

  const kerstEinde = day("2025-12-24");
  const kerstStart = addDays(kerstEinde, -(42 * 7 - 1));
  const kerst = maakArboAdvies(
    { ...invoer("2025-01-06"), eersteZiektedag: kerstStart },
    day("2025-06-01"),
  );
  const melding = kerst.tijdlijn.milestones.find((item) => item.id === "melding42");
  assert.ok(melding);
  assert.equal(formatIso(melding.end), "2025-12-29");
  assert.equal(formatIso(melding.end), formatIso(firstWorkingDayAfter(kerstEinde)));
  assert.match(kerst.rapport, /29 december 2025/);
  assert.equal(kerst.rapport.includes("24 december 2025"), false);
});

test("een korte ziekmelding blijft bij contact, arts en plan", () => {
  const advies = maakArboAdvies(invoer("2026-03-02"), day("2026-03-02"));
  assert.equal(actie(advies, "werk")?.titel, "Houd contact over het werk");
  assert.match(actie(advies, "arts")?.tekst ?? "", /nog geen contact/);
  assert.match(actie(advies, "plan")?.tekst ?? "", /zes weken/);
  assert.equal(actie(advies, "melding"), undefined);
  assert.deepEqual(advies.interventies.map((item) => item.id), []);
  assert.match(advies.interventieToelichting, /nu niet de stap/);
  assert.equal(advies.samenvatting.includes("Functie:"), false);
  assert.match(advies.disclaimer, /geen medisch advies/);
  assert.equal(advies.rapport.length < 8000, true);
});

test("een lang psychisch dossier noemt begeleiding, onderzoek en spoor 2", () => {
  const advies = maakArboAdvies(
    invoer("2025-06-02", {
      klacht: "psychisch",
      duur: "lang",
      omvang: "deels",
      bedrijfsarts: "ja",
      functie: "Magazijn",
      uren: "32, nu 16",
    }),
    day("2026-12-01"),
  );
  assert.match(advies.samenvatting, /Functie: Magazijn/);
  assert.match(advies.samenvatting, /Uren: 32, nu 16/);
  assert.match(actie(advies, "werk")?.tekst ?? "", /rekent dat niet om/);
  assert.match(actie(advies, "arts")?.tekst ?? "", /probleemanalyse/);
  assert.ok(advies.interventies.some((item) => item.id === "psych"));
  assert.ok(advies.interventies.some((item) => item.id === "coaching"));
  assert.ok(advies.interventies.some((item) => item.id === "ad"));
  const spoor = advies.interventies.find((item) => item.id === "spoor2");
  assert.equal(spoor?.wanneer, "nu");
  assert.match(spoor?.tekst ?? "", /Best Match/);
  const voorbij = maakArboAdvies(
    invoer("2024-06-03", { klacht: "psychisch", duur: "lang", omvang: "volledig", bedrijfsarts: "ja" }),
    day("2026-12-01"),
  );
  const laatSpoor = voorbij.interventies.find((item) => item.id === "spoor2");
  assert.match(laatSpoor?.tekst ?? "", /niet dat u het nu alsnog start/);
  assert.equal(advies.rapport.includes("%"), false);
  assert.equal(advies.rapport.replaceAll("€ 455", "").includes("€"), false);
  assert.equal(/garantie/i.test(advies.rapport), false);
  assert.equal(/\b(Jan|Piet|Klaas|Sander|Ingrid)\b/.test(advies.rapport), false);
});

test("een conflict wijst naar de arts en mediation, niet naar spoor 2", () => {
  const advies = maakArboAdvies(
    invoer("2026-03-02", { klacht: "conflict", duur: "maanden", bedrijfsarts: "nee" }),
    day("2026-03-02"),
  );
  assert.match(actie(advies, "conflict")?.tekst ?? "", /geen ziekte/);
  assert.match(actie(advies, "conflict")?.tekst ?? "", /jurist/);
  assert.equal(advies.interventies.some((item) => item.id === "mediation"), true);
  assert.equal(advies.interventies.some((item) => item.id === "spoor2"), false);
  assert.match(advies.interventieToelichting, /niet de stap omdat er een conflict/);
  assert.equal(advies.interventies.some((item) => item.id === "ad"), true);
});

test("privé vraagt niet naar de oorzaak", () => {
  const advies = maakArboAdvies(invoer("2026-03-02", { klacht: "prive", duur: "kort" }), day("2026-03-02"));
  assert.match(actie(advies, "prive")?.tekst ?? "", /Vraag er niet naar/);
  assert.equal(advies.interventies.some((item) => item.id === "psych"), false);
  assert.equal(advies.interventies.some((item) => item.id === "spoor2"), false);
});

test("een datum in de toekomst en een ongeldige invoer blijven netjes", () => {
  const advies = maakArboAdvies(invoer("2026-06-01"), day("2026-03-02"));
  assert.match(actie(advies, "werk")?.tekst ?? "", /ligt nog voor u/);
  const goed = leesArboInvoer({ datum: "2026-03-02", klacht: "werk", duur: "onbekend", omvang: "deels", bedrijfsarts: "ja" }, day("2026-03-02"));
  assert.equal(goed.ok, true);
  const fout = leesArboInvoer({ datum: "2026-02-31", klacht: "fysiek", duur: "kort", omvang: "volledig", bedrijfsarts: "nee" }, day("2026-03-02"));
  assert.equal(fout.ok, false);
  const leeg = leesArboInvoer({ datum: "2026-03-02" }, day("2026-03-02"));
  assert.equal(leeg.ok, false);
  if (goed.ok) {
    const werk = maakArboAdvies(goed.invoer, day("2026-03-02"));
    assert.equal(actie(werk, "werkplek")?.id, "werkplek");
    assert.equal(werk.interventies.some((item) => item.id === "ad"), true);
  }
});

test("het mailformulier is geregistreerd, met kopie en honeypot", async () => {
  const base = { naam: "An de Vries", email: "an@example.com", toestemming: "ja", rapport: "Het advies." };
  assert.deepEqual(validate("arbo-advies", base), []);
  assert.ok(validate("arbo-advies", { ...base, email: "geen-adres" }).some((error) => /e-mailadres/.test(error)));
  assert.ok(validate("arbo-advies", { ...base, toestemming: "" }).length > 0);

  resetRateLimit();
  const now = 1_700_000_000_000;
  const sent: { subject?: string; text?: string; to?: string }[] = [];
  const sendMail = async (mail: { subject?: string; text?: string; to?: string }) => {
    sent.push(mail);
  };
  const echt = await processSubmission("arbo-advies", { ...base, ...signStamp(now - 10_000) }, "203.0.113.80", now, { sendMail });
  assert.equal(echt.payload.delivered, true);
  assert.equal(sent.length, 2);
  assert.match(sent[1]?.subject || "", /Uw arbo-advies/);
  assert.match(sent[1]?.text || "", /geen medisch advies/);
  assert.equal((sent[0]?.text || "").includes("form_sig"), false);

  const honeypot = await processSubmission(
    "arbo-advies",
    { ...base, company_website: "https://spam.test", ...signStamp(now - 10_000) },
    "203.0.113.81",
    now,
    { sendMail },
  );
  assert.equal(honeypot.payload.delivered, true);
  assert.equal(sent.length, 2);
});

test("de pagina staat in het menu, de footer en het toolspaneel, onder de interventiecheck", () => {
  const pagina = readFileSync("src/pages/tools/arbo-advies.astro", "utf8");
  const header = readFileSync("src/components/Header.astro", "utf8");
  const footer = readFileSync("src/components/Footer.astro", "utf8");
  const tab = readFileSync("src/components/ToolsTab.astro", "utf8");
  const overzicht = readFileSync("src/pages/tools/index.astro", "utf8");
  const formulier = readFileSync("server/forms.mjs", "utf8");

  assert.match(pagina, /Arbo-adviesgenerator/);
  assert.match(pagina, /Wet verbetering poortwachter/);
  assert.match(pagina, /geen medisch advies/);
  assert.match(pagina, /faqLd\(faq\)/);
  assert.match(pagina, /HowTo/);
  assert.match(pagina, /\/api\/arbo-advies/);
  assert.match(pagina, /name="company_website"/);
  assert.match(pagina, /aria-hidden="true"/);
  assert.match(pagina, /tabindex="-1"/);
  assert.match(pagina, /autocomplete="off"/);
  assert.match(pagina, /name="toestemming"/);
  assert.match(pagina, /scripts\/forms\.ts/);
  assert.match(pagina, /PlanOfOfferte/);
  assert.match(pagina, /\{DISCLAIMER\}/);
  assert.equal(DISCLAIMER.includes("geen medisch advies"), true);
  assert.doesNotMatch(pagina, /tel:\+316|tel:06|tel:\$\{site\.parent\.whatsapp/);
  assert.equal(pagina.includes("€"), false);
  assert.equal(pagina.includes("%"), false);

  assert.match(header, /\/tools\/arbo-advies/);
  assert.match(header, /class="ap-nav-check"[\s\S]*href="\/vergelijken"/);
  const moreStart = header.indexOf("const more");
  const moreBlock = header.slice(moreStart, header.indexOf("];", moreStart));
  assert.equal(moreBlock.includes("/vergelijken"), false);
  assert.equal(moreBlock.includes("/tools/prijsvergelijker"), false);
  assert.match(moreBlock, /\/tools\/arbo-advies/);

  assert.match(footer, /href="\/tools\/arbo-advies"/);
  assert.ok(footer.indexOf('href="/vergelijken"') < footer.indexOf('href="/tools/arbo-advies"'));
  assert.ok(footer.indexOf('href="/vergelijken"') < footer.indexOf('href="/ad-advies-generator"'));

  const menu = tab.slice(tab.indexOf('id="ap-tools-menu"'));
  const check = menu.indexOf('href="/vergelijken"');
  const advies = menu.indexOf('href="/ad-advies-generator"');
  const arbo = menu.indexOf('href="/tools/arbo-advies"');
  assert.ok(check !== -1 && check < advies && advies < arbo);
  assert.match(tab, /ap-tools-lead/);

  assert.match(overzicht, /\/tools\/arbo-advies/);
  assert.match(formulier, /"arbo-advies": \["naam", "email", "rapport"\]/);
  assert.match(readFileSync("astro.config.mjs", "utf8"), /sitemap/);
});
