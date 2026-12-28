import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validate } from "../server/forms.mjs";
import { euro } from "../src/lib/format.ts";
import { levels } from "../src/lib/rates.ts";
import {
  controleerMarkt,
  disclaimerTekst,
  jaarTotaal,
  leesInvoer,
  onderArboDrempel,
  onderConcurrentDrempel,
  renderResultaat,
  schatbareBanden,
  standaardInvoer,
  vergelijkFaqs,
  type MarktData,
  type Prijs,
  type VergelijkInvoer,
} from "../src/lib/vergelijking.ts";

const markt = JSON.parse(readFileSync("src/data/vergelijking/markt-2026-12-28.json", "utf8")) as MarktData;

function invoer(extra: Partial<VergelijkInvoer> = {}): VergelijkInvoer {
  return { ...standaardInvoer, ...extra };
}

function zonderVerzuim(html: string): string {
  return html.replace(/<p class="vgl-verzuim[\s\S]*?<\/p>/g, "");
}

function zichtbareTekst(html: string): string {
  return html.replace(/\shref="[^"]*"/g, "");
}

function prijs(label: string, bedrag: number, eenheid: string): Prijs {
  return { label, bedrag, eenheid, btw: "excl. btw", tariefjaar: "2026", bron: "bron" };
}

test("de marktgegevens zijn compleet en zonder eigen groepsprijzen", () => {
  assert.deepEqual(controleerMarkt(markt), []);
  assert.equal(markt.peildatum, "2026-12-28");
  assert.match(markt.bronvermelding, /28 november 2026/);
  assert.match(markt.bronvermelding, /30 november 2026/);
  assert.match(markt.bronvermelding, /21 december 2026/);
  assert.match(markt.bronvermelding, /28 december 2026/);
  assert.equal(JSON.stringify(markt).includes('"bm"'), false);
  for (const iv of markt.interventies) {
    for (const inzet of iv.aanbieders) {
      for (const regel of inzet.prijzen) {
        assert.match(markt.bronnen[regel.bron].url, /^https?:\/\//, `${inzet.id} ${regel.label}`);
      }
    }
  }
});

test("het basistarief is 112,50 en telt niet mee in de bandbreedte", () => {
  assert.equal(levels.medior.rates[10], 112.5);
  const html = renderResultaat(markt, standaardInvoer);
  const banden = html.slice(html.indexOf("vgl-banden"), html.indexOf("vgl-ons"));
  assert.match(html, /112,50/);
  assert.equal(banden.includes("112,50"), false);
  assert.match(banden, /133,00/);
  assert.match(banden, /159,90/);
  assert.match(banden, /176,00/);
  assert.equal(banden.includes("105,00"), false);
  assert.match(html, /58\.500,00/);
  assert.match(html, /Indicatie op basis van de tarieven op deze site/);
  assert.match(html, /U vulde 80 medewerkers in/);
  assert.match(html, /niet het aantal medewerkers/);
  assert.doesNotMatch(html, /Best Match|Matchvermogen B\.V\. tarief|5,95/);
});

test("jaartotalen gebruiken alleen een duidelijke eenheid", () => {
  const tachtig = invoer({ medewerkers: 80, uren: 10, dienst: "casemanagement" });
  assert.equal(jaarTotaal(prijs("Flex", 25, "per medewerker per jaar"), tachtig, "arbodienstverlening"), 2000);
  assert.equal(jaarTotaal(prijs("Pro", 5.5, "per medewerker per maand"), tachtig, "verzuimsysteem"), 5280);
  assert.equal(jaarTotaal(prijs("Casemanager", 105, "per uur"), tachtig, "casemanagement"), 54600);
  assert.equal(jaarTotaal(prijs("Uur", 171.5, "per uur"), tachtig, "arbodienstverlening"), null);
  assert.equal(
    jaarTotaal(prijs("NN", 153.45, "per medewerker (periode niet expliciet vermeld)"), tachtig, "arbodienstverlening"),
    null,
  );
  assert.equal(jaarTotaal(prijs("Flex", 25, "per medewerker per jaar"), invoer({ medewerkers: null }), "arbodienstverlening"), null);
});

test("het verzuimpercentage verandert geen bedrag", () => {
  const laag = renderResultaat(markt, invoer({ verzuimPct: 1 }));
  const hoog = renderResultaat(markt, invoer({ verzuimPct: 20 }));
  assert.equal(zonderVerzuim(laag), zonderVerzuim(hoog));
  assert.match(laag, /Verzuimpercentage: 1%/);
  assert.match(hoog, /Verzuimpercentage: 20%/);
  assert.match(laag, /geen eurobedrag/);
});

test("arbodienst toont openbare jaarbedragen en laat onduidelijke periodes met rust", () => {
  const html = renderResultaat(markt, invoer({ dienst: "arbodienstverlening", medewerkers: 80 }));
  assert.equal(html.includes("2.000,00"), false);
  assert.equal(html.includes("Flex-abonnement"), false);
  assert.equal(html.includes("Concept Arbo"), false);
  assert.equal(html.includes("ArboAnders"), false);
  assert.match(html, /14\.520,00/);
  assert.match(html, /171,50/);
  assert.match(html, /Abonnementen onder/);
  const arboIv = markt.interventies.find((item) => item.id === "arbodienstverlening");
  assert.ok(arboIv);
  const arboBanden = schatbareBanden(arboIv);
  assert.equal(arboBanden.some((band) => band.id === "laagste_pakket"), false);
  assert.equal(arboBanden.find((band) => band.id === "middelste_pakket")?.laag, 116.61);
  assert.equal(arboBanden.find((band) => band.id === "middelste_pakket")?.n, 4);
  assert.equal(arboBanden.find((band) => band.id === "hoogste_pakket")?.laag, 148);
  assert.equal(arboBanden.find((band) => band.id === "hoogste_pakket")?.n, 7);
  assert.equal(arboBanden.find((band) => band.id === "hoogste_pakket")?.midden, 181.5);
  assert.match(html, /Rienks Arbodienst/);
  assert.match(html, /180,04/);
  assert.match(html, /Verzuimpert/);
  assert.match(html, /ArboBridge/);
  assert.match(html, /139,00/);
  assert.match(html, /199,00/);
  assert.match(html, /149,00/);
  assert.match(html, /600,00/);
  assert.match(html, /750,00/);
  assert.equal(html.includes("31,91"), false);
  assert.equal(html.includes("Bridge Start"), false);
  assert.equal(html.includes("Ten Brinke"), false);
  const spoorHtml = renderResultaat(markt, invoer({ dienst: "tweede-spoor" }));
  assert.match(spoorHtml, /Het 2e Spoor/);
  assert.match(spoorHtml, /1\.559,00/);
  assert.match(spoorHtml, /10% korting op arbeidsdeskundig onderzoek/);
  assert.match(spoorHtml, /Samen Telt/);
  assert.match(spoorHtml, /1\.440,00/);
  assert.match(spoorHtml, /360,00/);
  assert.match(spoorHtml, /180,00/);
  assert.match(spoorHtml, /149,00/);
  assert.match(spoorHtml, /115,00/);
  assert.match(spoorHtml, /189,00/);
  assert.match(spoorHtml, /Gevoelszaken/);
  assert.match(spoorHtml, /3\.000,00/);
  assert.match(spoorHtml, /5\.500,00/);
  assert.match(spoorHtml, /CareerSolution/);
  assert.match(spoorHtml, /2\.500,00/);
  assert.match(spoorHtml, /3\.750,00/);
  assert.match(spoorHtml, /5\.000,00/);
  assert.match(spoorHtml, /250,00/);
  assert.match(spoorHtml, /Ellevation/);
  assert.match(spoorHtml, /2\.000,00/);
  assert.match(spoorHtml, /4\.500,00/);
  assert.equal(spoorHtml.includes("Ten Brinke"), false);
  assert.equal(JSON.stringify(markt).includes("0,99"), false);
  const adHtml = renderResultaat(markt, invoer({ dienst: "arbeidsdeskundig-onderzoek" }));
  assert.match(adHtml, /1\.550,00/);
  const coachingHtml = renderResultaat(markt, invoer({ dienst: "coaching" }));
  assert.match(coachingHtml, /875,00/);
  const loopbaanHtml = renderResultaat(markt, invoer({ dienst: "loopbaancoaching" }));
  assert.match(loopbaanHtml, /125,00/);
  assert.match(loopbaanHtml, /550,00/);
  const outHtml = renderResultaat(markt, invoer({ dienst: "outplacement" }));
  assert.match(outHtml, /3\.950,00/);
  const spoorIv = markt.interventies.find((item) => item.id === "tweede-spoor");
  assert.equal(schatbareBanden(spoorIv!).find((band) => band.id === "drie_maanden")?.n, 3);
  assert.equal(schatbareBanden(spoorIv!).find((band) => band.id === "zes_maanden")?.hoog, 3750);
  const adIv = markt.interventies.find((item) => item.id === "arbeidsdeskundig-onderzoek");
  assert.equal(schatbareBanden(adIv!).find((band) => band.id === "per_onderzoek")?.midden, 1431);
  assert.match(html, /Hier moet u echt op letten/);
  assert.match(html, /No-show/);
  assert.ok(html.indexOf("vgl-letop") < html.indexOf("vgl-banden"));
  assert.match(html, /prijs niet openbaar/);
  assert.match(html, /HumanCapitalCare/);
  assert.match(html, /ArboNed/);
  assert.match(html, /Arbo Unie/);
  assert.match(html, /Zorg van de Zaak/);
  assert.match(html, /Perspectief/);
  assert.match(html, /153,45/);
  assert.equal(html.includes("41,00"), false);
  assert.equal(html.includes("44,03"), false);
  assert.equal(html.includes("12.276,00"), false);
  assert.equal(html.includes("24,50"), false);
  assert.equal(html.includes("89.180,00"), false);
  assert.match(html, /vgl-eigen-abo/);
  assert.match(html, /https:\/\/www\.arboned\.nl\/diensten\/verzuimabonnementen/);
  assert.doesNotMatch(html, /wij zijn geen/i);
  assert.doesNotMatch(html, /niet gevonden/i);
  assert.doesNotMatch(zichtbareTekst(html), /\bsoftware\b/i);
});

test("verzuimsysteem toont ons tarief van 10 euro naast de andere systemen", () => {
  const html = renderResultaat(markt, invoer({ dienst: "verzuimsysteem", medewerkers: 80 }));
  const ons = deel(html, "vgl-ons", "vgl-markt");
  assert.match(ons, /vgl-arbeid/);
  assert.match(ons, /arbeid\.ai/);
  assert.match(ons, /10,00 per medewerker per jaar/);
  assert.match(ons, /800,00/);
  assert.match(ons, /AI-geautomatiseerd, met login, tracking en rapportages/);
  assert.match(ons, /Poortwachtergarantie/);
  assert.match(ons, /Basisaansluiting arbodienstverlening/);
  assert.match(ons, /tot 10%/);
  assert.match(ons, /500,00/);
  assert.match(ons, /1\.000,00/);
  assert.equal(ons.includes("prijs niet openbaar"), false);
  assert.ok(html.indexOf("vgl-ons") < html.indexOf("vgl-markt"));
  assert.equal(html.includes("Anneke"), false);
  assert.equal(html.includes("Tiemdo"), false);
  assert.equal(html.includes("Nostradamus"), false);
  assert.doesNotMatch(html, /pay as you go/i);
  assert.match(html, /VerzuimSignaal/);
  assert.match(html, /Xpert Suite/);
  const jaar = renderResultaat(markt, invoer({ dienst: "verzuimsysteem", contract: "jaar" }));
  const maand = renderResultaat(markt, invoer({ dienst: "verzuimsysteem", contract: "maand" }));
  assert.equal(jaar.includes("jaarabonnement"), false);
  assert.equal(maand.includes("maandcontract"), false);
});

function marktDeel(html: string): string {
  const start = html.indexOf("vgl-markt");
  return start === -1 ? html : html.slice(start);
}

test("filters houden prijs niet openbaar en SBCA uit elkaar", () => {
  const openbaar = renderResultaat(markt, invoer({ alleenOpenbaar: true }));
  assert.equal(marktDeel(openbaar).includes("HumanCapitalCare"), false);
  assert.equal(marktDeel(openbaar).includes("Callo"), false);
  assert.match(marktDeel(openbaar), /ArboNed/);
  const sbca = renderResultaat(markt, invoer({ alleenSbca: true }));
  assert.match(marktDeel(sbca), /ArboNed/);
  assert.equal(marktDeel(sbca).includes("Callo"), false);
  const landelijk = renderResultaat(markt, invoer({ dienst: "arbodienstverlening", alleenLandelijk: true }));
  assert.match(marktDeel(landelijk), /ArboNed/);
  assert.equal(marktDeel(landelijk).includes("FIT Verzuimbeheer"), false);
});

test("de offerte gebruikt het bestaande formulier en de pagina blijft in het menu", () => {
  const pagina = readFileSync("src/pages/vergelijken.astro", "utf8");
  const header = readFileSync("src/components/Header.astro", "utf8");
  const footer = readFileSync("src/components/Footer.astro", "utf8");
  const tools = readFileSync("src/pages/tools/index.astro", "utf8");
  const sticky = readFileSync("src/components/Engagement.astro", "utf8");
  assert.equal((pagina.match(/<h1\b/g) ?? []).length, 1);
  assert.match(pagina, /type="radio" name="dienst"/);
  assert.equal((pagina.match(/type="checkbox" name="dienst"/g) ?? []).length, 0);
  assert.match(pagina, /faqLd/);
  assert.match(pagina, /data-endpoint="\/api\/offerte"/);
  assert.match(pagina, /name="company_website"/);
  assert.match(pagina, /name="toestemming"/);
  assert.match(pagina, /href="\/privacy"/);
  assert.match(pagina, /Vraag een vrijblijvende offerte aan/);
  assert.match(pagina, /28 december 2026/);
  assert.match(disclaimerTekst(), /indicatief/);
  assert.match(disclaimerTekst(), /openbare bronnen/);
  assert.match(pagina, /vgl-pagina/);
  assert.match(pagina, /animation: none/);
  assert.equal(pagina.includes("<img"), false);
  assert.equal(pagina.includes("Figure"), false);
  assert.equal(pagina.includes("ap-sticky"), false);
  assert.equal(pagina.includes("—"), false);
  assert.equal(pagina.includes("–"), false);
  assert.doesNotMatch(pagina, /wij zijn geen/i);
  assert.match(header, /\/vergelijken/);
  assert.match(footer, /href="\/vergelijken"/);
  assert.match(tools, /\/vergelijken/);
  assert.match(sticky, /class="ap-sticky"/);
  assert.equal(vergelijkFaqs().length, 8);
  assert.match(vergelijkFaqs().map((item) => item.q).join(" "), /Hoe komt een schatting tot stand/);
  const formulier = new FormData();
  formulier.set("dienst", "verzuimsysteem");
  formulier.set("medewerkers", "80");
  formulier.set("verzuim", "5,4");
  formulier.set("uren", "24");
  formulier.set("niveau", "Senior met specialisatie");
  const gelezen = leesInvoer(formulier);
  assert.equal(gelezen.dienst, "verzuimsysteem");
  assert.equal(gelezen.verzuimPct, 5.4);
  assert.equal(gelezen.uren, 24);
  assert.equal(gelezen.niveau, "senior");
  assert.deepEqual(
    validate("offerte", {
      naam: "An de Vries",
      email: "an@example.com",
      telefoon: "0850870307",
      organisatie: "Voorbeeld B.V.",
      plaats: "Uden",
      medewerkers: "80",
      pakket: "Casemanagement",
      niveau: "Medior",
      situatie: "Structureel regelen",
      toestemming: "ja",
      verzuim: "5,4",
      samenvatting: "Vergelijking, peildatum 28 november 2026.",
      dienst: "casemanagement",
    }),
    [],
  );
  assert.ok(validate("offerte", { naam: "An", email: "an@example.com", toestemming: "ja" }).length > 0);
});

test("elk getoond marktbedrag heeft een https-bron", () => {
  for (const dienst of ["arbodienstverlening", "casemanagement", "verzuimsysteem"] as const) {
    const html = renderResultaat(markt, invoer({ dienst, medewerkers: 80 }));
    const iv = markt.interventies.find((item) => item.id === dienst);
    assert.ok(iv);
    for (const inzet of iv.aanbieders) {
      for (const regel of inzet.prijzen) {
        if (!html.includes(euro(regel.bedrag))) continue;
        assert.ok(html.includes(markt.bronnen[regel.bron].url), `${dienst} ${regel.label}`);
      }
      if (!inzet.prijzen.length) assert.match(html, /prijs niet openbaar|Geschat|niet openbaar – vraag na/);
    }
    assert.doesNotMatch(html, /wij zijn geen|niet gevonden|te duur/i);
  }
});

function deel(html: string, van: string, tot: string): string {
  const start = html.indexOf(van);
  if (start === -1) return "";
  if (!tot) return html.slice(start);
  const eind = html.indexOf(tot, start + van.length);
  return html.slice(start, eind === -1 ? undefined : eind);
}

function mediaan(waarden: number[]): number | null {
  if (waarden.length < 3) return null;
  const sorted = [...waarden].sort((a, b) => a - b);
  const midden = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 ? sorted[midden] : (sorted[midden - 1] + sorted[midden]) / 2;
  return Math.round(raw * 100) / 100;
}

test("interventiebanden volgen de openbare basis", () => {
  const ids = [
    "arbeidsdeskundig-onderzoek",
    "tweede-spoor",
    "derde-spoor",
    "coaching",
    "loopbaancoaching",
    "psychologische-begeleiding",
    "outplacement",
    "verzuimconsultancy",
    "whk-onderzoek",
  ];
  assert.deepEqual(
    markt.interventies.slice(3).map((item) => item.id),
    ids,
  );
  for (const iv of markt.interventies.slice(3)) {
    for (const band of iv.banden) {
      const waarden = band.basis.map((punt) => punt.waarde);
      assert.equal(band.n, waarden.length, band.id);
      assert.equal(band.laag, Math.min(...waarden), band.id);
      assert.equal(band.hoog, Math.max(...waarden), band.id);
      assert.equal(band.midden, mediaan(waarden), band.id);
      for (const punt of band.basis) {
        assert.equal(["bm", "mv", "wkk"].includes(punt.aanbieder_id), false);
      }
    }
  }
});

test("eigen interventietarieven komen alleen van deze site", () => {
  const onderzoek = renderResultaat(markt, invoer({ dienst: "arbeidsdeskundig-onderzoek" }));
  const onsOnderzoek = deel(onderzoek, "vgl-ons", "vgl-markt");
  assert.match(onsOnderzoek, /1\.095,00/);
  assert.match(onsOnderzoek, /1\.195,00/);
  assert.match(onsOnderzoek, /tot 8% korting/);
  assert.match(onsOnderzoek, /225,00/);
  assert.match(onsOnderzoek, /195,00/);
  assert.match(onsOnderzoek, /afhankelijk van de trajectprijs/);
  assert.equal(onsOnderzoek.includes("1.191,40"), false);
  assert.equal(onsOnderzoek.includes("1.099,40"), false);
  assert.match(onsOnderzoek, /Overige arbeidsdeskundige diensten/);
  assert.match(onsOnderzoek, /Loonwaarde- of preventief onderzoek/);
  const voorOverig = onsOnderzoek.split("Overige arbeidsdeskundige diensten")[0] || "";
  assert.equal(voorOverig.includes("1.295,00"), false);
  assert.equal(/stichting/i.test(onsOnderzoek), false);
  assert.match(onsOnderzoek, /\/vergelijken#uw-bedrag/);
  assert.match(onsOnderzoek, /Aanbevolen/);
  assert.match(onsOnderzoek, /Wat wij meer doen/);
  assert.match(onsOnderzoek, /Interventie aanvragen/);
  assert.match(onsOnderzoek, /Plan een gesprek/);
  assert.match(onderzoek, /Hier moet u echt op letten/);
  assert.ok(onderzoek.indexOf("vgl-ons") < onderzoek.indexOf("vgl-markt"));
  assert.equal(onsOnderzoek.includes("8% pilotkorting"), false);
  assert.equal(deel(onderzoek, "vgl-banden", "vgl-ons").includes("1.095,00"), false);
  assert.match(deel(onderzoek, "vgl-markt", ""), /1\.499,00/);
  assert.match(onderzoek, /https:\/\/www\.flexbedrijfsarts\.nl\/diensten\/arbeidsdeskundig-onderzoek/);

  const spoor = renderResultaat(markt, invoer({ dienst: "tweede-spoor" }));
  const onsSpoor = deel(spoor, "vgl-ons", "vgl-markt");
  assert.match(onsSpoor, /1\.250,00/);
  assert.match(onsSpoor, /2\.600,00/);
  assert.match(onsSpoor, /tot 10%/);
  assert.equal(deel(spoor, "vgl-banden", "vgl-ons").includes("1.250,00"), false);
  assert.match(deel(spoor, "vgl-markt", ""), /2\.850,00/);

  for (const dienst of ["derde-spoor", "coaching", "loopbaancoaching", "psychologische-begeleiding", "outplacement", "verzuimconsultancy", "whk-onderzoek"] as const) {
    const html = renderResultaat(markt, invoer({ dienst }));
    const ons = deel(html, "vgl-ons", "vgl-markt");
    assert.match(ons, /op aanvraag/, dienst);
    assert.equal(ons.includes("1.095,00"), false, dienst);
    assert.equal(ons.includes("1.250,00"), false, dienst);
    assert.doesNotMatch(ons, /950,00|850,00|1\.450,00|2\.950,00/, dienst);
  }
});

test("een percentage blijft een percentage en elke interventieprijs heeft een bron", () => {
  const whk = renderResultaat(markt, invoer({ dienst: "whk-onderzoek" }));
  assert.match(whk, /25%/);
  assert.match(whk, /20%/);
  assert.match(whk, /30%/);
  assert.equal(whk.includes("€ 25,00"), false);
  assert.match(whk, /https:\/\/acture\.nl\/oplossingen\/verzuim\/checks-en-scans\/whk\//);
  const derde = renderResultaat(markt, invoer({ dienst: "derde-spoor" }));
  assert.match(deel(derde, "vgl-ons", "vgl-markt"), /op aanvraag/);
  assert.match(deel(derde, "vgl-markt", ""), /395,00/);
  assert.match(derde, /http:\/\/www\.derdespoor\.nl\/reintegratie-3de-spoor/);
  for (const dienst of ["arbeidsdeskundig-onderzoek", "tweede-spoor", "derde-spoor", "coaching", "loopbaancoaching", "psychologische-begeleiding", "outplacement", "verzuimconsultancy", "whk-onderzoek"] as const) {
    const html = renderResultaat(markt, invoer({ dienst }));
    const iv = markt.interventies.find((item) => item.id === dienst);
    assert.ok(iv);
    for (const inzet of iv.aanbieders) {
      for (const regel of inzet.prijzen) {
        if (onderConcurrentDrempel(regel) || onderArboDrempel(regel, dienst)) continue;
        assert.ok(html.includes(markt.bronnen[regel.bron].url), `${dienst} ${regel.label}`);
      }
    }
    assert.doesNotMatch(html, /wij zijn geen|niet gevonden|te duur/i);
    assert.match(html, /niet vermeld – vraag na/);
    assert.match(html, /Wat de bron wel en niet noemt/);
  }
  const fit = renderResultaat(markt, invoer({ dienst: "arbeidsdeskundig-onderzoek" }));
  assert.match(fit, /Reistijd en reiskosten zitten in dit bedrag/);
  assert.match(fit, /De bron noemt rapportage bij dit bedrag/);
  const loopbaan = renderResultaat(markt, invoer({ dienst: "loopbaancoaching" }));
  assert.match(loopbaan, /Rapportage zit er niet bij/);
  const spoorDekking = renderResultaat(markt, invoer({ dienst: "tweede-spoor" }));
  assert.match(spoorDekking, /Apart geprijsd in dezelfde bron/);
  assert.match(spoorDekking, /Verlenging/);
});

function kaartVan(html: string, naam: string): string {
  return html.split("<article").find((deel) => deel.includes(naam)) || "";
}

test("een ontbrekende prijs wordt een gelabelde bandbreedte, of blijft niet openbaar", () => {
  const casemanagement = markt.interventies.find((item) => item.id === "casemanagement");
  assert.ok(casemanagement);
  assert.equal(schatbareBanden(casemanagement).length, 1);
  assert.equal(schatbareBanden(casemanagement)[0]?.laag, 133);
  assert.equal(schatbareBanden(casemanagement)[0]?.hoog, 176);
  assert.equal(schatbareBanden(casemanagement)[0]?.midden, 159.9);

  const html = renderResultaat(markt, invoer({ dienst: "casemanagement" }));
  const hcc = kaartVan(html, "HumanCapitalCare");
  assert.match(hcc, /vgl-badge-geschat/);
  assert.match(hcc, /Geschat/);
  assert.match(hcc, /133,00/);
  assert.match(hcc, /176,00/);
  assert.match(hcc, /159,90/);
  assert.equal(hcc.includes("105,00"), false);
  assert.match(hcc, /28 december 2026/);
  assert.doesNotMatch(hcc, /font-serif text-3xl/);
  assert.equal(html.includes("Callo"), false);
  assert.equal(html.includes("callo.nl"), false);

  const systeem = markt.interventies.find((item) => item.id === "verzuimsysteem");
  assert.ok(systeem);
  assert.equal(schatbareBanden(systeem).length, 0);
  const verzuim = renderResultaat(markt, invoer({ dienst: "verzuimsysteem" }));
  const signaal = kaartVan(verzuim, "VerzuimSignaal");
  assert.match(signaal, /niet openbaar – vraag na/);
  assert.equal(signaal.includes("Geschat"), false);

  const onderzoek = renderResultaat(markt, invoer({ dienst: "arbeidsdeskundig-onderzoek" }));
  const ons = deel(onderzoek, "vgl-ons", "vgl-markt");
  assert.match(ons, /1\.095,00/);
  assert.equal(ons.includes("Geschat"), false);
  const coachingHtml = renderResultaat(markt, invoer({ dienst: "coaching" }));
  const coaching = deel(coachingHtml, "vgl-ons", "vgl-markt");
  assert.match(coaching, /op aanvraag/);
  assert.equal(coaching.includes("Geschat"), false);
  assert.equal(coachingHtml.includes("WerkSame"), false);
  assert.equal(coachingHtml.includes("95,00"), false);
  assert.match(onderzoek, /1\.499,00/);
  assert.match(html, /Hoe een schatting|label Geschat is niet de prijs/);
});
