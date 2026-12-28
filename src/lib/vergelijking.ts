import { site } from "../data/site.ts";
import { MARKET, adOpties, adOverigeDiensten, adTariefTekst, adToeslagen, spoor2CombiTekst } from "./calc.ts";
import { euro } from "./format.ts";
import { spoor2BandTot } from "./interventie-tarief.ts";
import { levels, type LevelId } from "./rates.ts";

export const PEILDATUM_ISO = "2026-12-28";
export const PEILDATUM_TEKST = "28 december 2026";

export type DienstId =
  | "arbodienstverlening"
  | "casemanagement"
  | "verzuimsysteem"
  | "arbeidsdeskundig-onderzoek"
  | "tweede-spoor"
  | "derde-spoor"
  | "coaching"
  | "loopbaancoaching"
  | "psychologische-begeleiding"
  | "outplacement"
  | "verzuimconsultancy"
  | "whk-onderzoek";
export type UurBlok = 10 | 20 | 24;
export type PakketWeergave = "abonnement" | "verrichtingen" | "alles";
export type ContractWeergave = "jaar" | "maand" | "alles";

export type Bron = {
  url: string;
  titel: string;
  geraadpleegd: string;
};

export type Prijs = {
  label: string;
  bedrag: number;
  eenheid: string;
  btw: string;
  tariefjaar: string;
  bron: string;
  /** Wat de bron bij dit bedrag wel of niet inbegrepen noemt. Alleen letterlijke punten. */
  bron_noemt?: string[];
};

export type AanbiederInzet = {
  id: string;
  prijs_status: string;
  prijs_tekst: string | null;
  prijzen: Prijs[];
};

export type BandBasis = { aanbieder_id: string; waarde: number; bron: string };

export type Band = {
  id: string;
  eenheid: string;
  laag: number | null;
  midden: number | null;
  hoog: number | null;
  n: number | null;
  karakter: string;
  basis: BandBasis[];
};

export type Certificaat = { naam: string; status: string; bron?: string | null };

export type Profiel = {
  naam: string;
  website: string | null;
  landelijk?: { waarde?: string; toelichting?: string; bron?: string | null } | null;
  grootte?: { tekst?: string; bron?: string | null } | null;
  certificeringen?: Certificaat[];
};

export type Interventie = {
  id: DienstId;
  naam: string;
  prijsbasis: string;
  banden: Band[];
  aanbieders: AanbiederInzet[];
};

export type Vestiging = { aanbieder_id: string; naam: string; aantal: number };

export type MarktData = {
  peildatum: string;
  peildatum_tekst: string;
  bronvermelding: string;
  btw_regel: string;
  sbca_bron: string;
  sbca_toelichting: string;
  sbca_dochtervestigingen: Vestiging[];
  interventies: Interventie[];
  aanbieders: Record<string, Profiel>;
  bronnen: Record<string, Bron>;
};

export type VergelijkInvoer = {
  dienst: DienstId;
  medewerkers: number | null;
  verzuimPct: number | null;
  verzuimOngeldig: boolean;
  uren: UurBlok | null;
  pakket: PakketWeergave;
  contract: ContractWeergave;
  alleenOpenbaar: boolean;
  alleenSbca: boolean;
  alleenLandelijk: boolean;
  niveau: LevelId;
};

const DIENSTEN: DienstId[] = [
  "arbodienstverlening",
  "casemanagement",
  "verzuimsysteem",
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
const INTERVENTIES: DienstId[] = DIENSTEN.filter(
  (dienst) => dienst !== "arbodienstverlening" && dienst !== "casemanagement" && dienst !== "verzuimsysteem",
);
const UREN: UurBlok[] = [10, 20, 24];
const MAANDEN = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];

const KOP: Record<DienstId, { titel: string; tekst: string }> = {
  arbodienstverlening: {
    titel: "Losse arbodienstverlening",
    tekst: "Openbare abonnementen en verrichtingen. Een abonnement is een bedrag per medewerker. Een uurtarief is een verrichting. Die twee tellen we niet bij elkaar op.",
  },
  casemanagement: {
    titel: "Casemanagement",
    tekst: "Openbare uurtarieven voor verzuimbegeleiding, naast het uurtarief op deze site.",
  },
  verzuimsysteem: {
    titel: "Verzuimsysteem",
    tekst: "Openbare tarieven van systemen voor ziekmeldingen, registratie en dossiers. Hebt u er geen, dan leveren we arbeid.ai bij de begeleiding.",
  },
  "arbeidsdeskundig-onderzoek": {
    titel: "Arbeidsdeskundig onderzoek",
    tekst: "Openbare tarieven voor een onderzoek of voor een uur van de arbeidsdeskundige. Een herbeoordeling, een evaluatie en een consult zijn aparte bedragen.",
  },
  "tweede-spoor": {
    titel: "Tweede spoor",
    tekst: "Openbare tarieven voor een traject naar werk bij een andere werkgever. De duur staat bij het bedrag. Een vanaf-tarief is de onderkant die de aanbieder noemt.",
  },
  "derde-spoor": {
    titel: "Derde spoor",
    tekst: "Openbare bedragen voor derde spoor. Waar de pagina alleen monitoring of een dossiercheck noemt, staat dat erbij. Voor actieve bemiddeling zonder bedrag vullen we niets in.",
  },
  coaching: {
    titel: "Coaching",
    tekst: "Openbare tarieven voor coaching. Een uurtarief en een trajectprijs staan apart.",
  },
  loopbaancoaching: {
    titel: "Loopbaancoaching",
    tekst: "Openbare tarieven voor loopbaancoaching en loopbaanadvies. De duur en het aantal gesprekken staan bij het bedrag.",
  },
  "psychologische-begeleiding": {
    titel: "Psychologische begeleiding",
    tekst: "Openbare tarieven voor psychologische begeleiding bij werk en verzuim. Een indicatieve prijs is het bedrag dat de aanbieder zo noemt.",
  },
  outplacement: {
    titel: "Outplacement",
    tekst: "Openbare tarieven voor outplacement, per persoon. De duur staat bij het pakket.",
  },
  verzuimconsultancy: {
    titel: "Verzuimconsultancy",
    tekst: "Openbare uurtarieven voor verzuimadvies. De functienaam is die uit de bron.",
  },
  "whk-onderzoek": {
    titel: "WHK-onderzoek",
    tekst: "Openbare vergoedingen voor een controle van de Whk-beschikking. Het percentage geldt over de gerealiseerde besparing, alleen als die er is.",
  },
};

export function isInterventie(dienst: DienstId): boolean {
  return INTERVENTIES.includes(dienst);
}

export const standaardInvoer: VergelijkInvoer = {
  dienst: "casemanagement",
  medewerkers: 80,
  verzuimPct: null,
  verzuimOngeldig: false,
  uren: 10,
  pakket: "alles",
  contract: "alles",
  alleenOpenbaar: false,
  alleenSbca: false,
  alleenLandelijk: false,
  niveau: "medior",
};

export function dienstTitel(dienst: DienstId): string {
  return KOP[dienst].titel;
}

export function disclaimerTekst(): string {
  return `Peildatum ${PEILDATUM_TEKST}. De gegevens zijn indicatief en komen uit openbare bronnen. Per prijs staat de bron en de datum van raadpleging. De prijzen voor arbodienst, casemanagement en verzuimsysteem zijn geraadpleegd op 28 november 2026. Rienks Arbodienst, ArboBridge en Het 2e Spoor zijn geraadpleegd op 21 december 2026. Samen Telt, Gevoelszaken, CareerSolution en Ellevation zijn geraadpleegd op 28 december 2026. Prijzen kunnen afwijken van de actuele tarieven en zijn geen offerte. De getoonde bandbreedte is een steekproef van openbaar gepubliceerde prijzen en geen landelijk marktgemiddelde. Prijs niet openbaar betekent dat de aanbieder op de geraadpleegde pagina's geen prijs noemt. Een bedrag met het label Geschat is die bandbreedte van andere openbare prijzen, niet de prijs van die aanbieder. Op aanvraag betekent dat deze site geen eigen tarief voor die interventie publiceert. Bedragen zijn exclusief btw, tenzij anders vermeld.`;
}

export function vergelijkFaqs(): { q: string; a: string }[] {
  const basis = euro(levels.medior.rates[10]);
  return [
    {
      q: "Waar komen de bedragen vandaan?",
      a: `Uit openbare pagina's en prijslijsten, geraadpleegd op ${PEILDATUM_TEKST}. Bij elk openbaar bedrag staat de bron. Ontbreekt een openbare prijs en zijn er minstens ${MIN_SCHATTING} openbare prijzen in dezelfde eenheid, dan tonen we die bandbreedte met het label Geschat. Dat is niet de prijs van die aanbieder.`,
    },
    {
      q: "Wat betekent prijs niet openbaar?",
      a: `De aanbieder noemt op de geraadpleegde pagina's geen prijs. Zijn er minstens ${MIN_SCHATTING} openbare prijzen van anderen in dezelfde eenheid, dan staat de bandbreedte erbij, gelabeld als Geschat. Zijn het er minder, dan staat er niet openbaar, vraag na. Ons eigen tarief vullen we daar niet mee.`,
    },
    {
      q: "Hoe komt een schatting tot stand?",
      a: `De schatting is de laagste en de hoogste openbare prijs van andere aanbieders voor dezelfde interventie en dezelfde eenheid, peildatum ${PEILDATUM_TEKST}. De mediaan staat erbij als die in de brondata staat. Onder de ${MIN_SCHATTING} openbare prijzen schatten we niet. Een openbare prijs zelf verandert daardoor niet.`,
    },
    {
      q: "Wat is het tarief van Arbopartner Brabant?",
      a: `Het basistarief voor casemanagement is ${basis} per uur exclusief btw, voor een medior bij tien uur per week. ${adTariefTekst()} Tweede spoor staat vanaf ${euro(MARKET.spoor2Price)} per traject. ${spoor2CombiTekst} Voor de andere interventies publiceert deze site geen eigen tarief. Daar staat op aanvraag.`,
    },
    {
      q: "Wat betekent op aanvraag?",
      a: "Voor die interventie staat op deze site geen eigen bedrag. De vergelijking vult dat niet aan. Het bedrag hoort in de offerte.",
    },
    {
      q: "Rekent de vergelijking met mijn verzuimpercentage?",
      a: "Nee. Het percentage gaat mee in de offerte. Een eurobedrag per procentpunt staat niet in de openbare tarieven, en dat verzinnen we niet. Dagkosten kunt u apart bekijken in de verzuimkostencalculator.",
    },
    {
      q: "Hoe vraag ik een offerte aan?",
      a: "Met de knop Vraag een vrijblijvende offerte aan, onder de vergelijking. U vinkt toestemming aan. De aanvraag is nog geen contract. Reactie en offerte binnen 24 uur.",
    },
    {
      q: "Wat als ik geen verzuimsysteem heb?",
      a: `Dan leveren we arbeid.ai bij de begeleiding, voor ${euro(ONS_VERZUIMSYSTEEM_PER_JAAR)} per medewerker per jaar. Het systeem is geheel AI-geautomatiseerd, met login, tracking en rapportages.`,
    },
  ];
}

export function controleerMarkt(data: MarktData): string[] {
  const fouten: string[] = [];
  if (data.peildatum !== PEILDATUM_ISO) fouten.push("peildatum");
  if (data.interventies.length !== DIENSTEN.length) fouten.push("aantal diensten");
  const gezien = new Set<string>();
  for (const iv of data.interventies) {
    if (!DIENSTEN.includes(iv.id)) fouten.push(`dienst ${iv.id}`);
    for (const inzet of iv.aanbieders) {
      if (inzet.id === "bm" || inzet.id === "mv" || inzet.id === "wkk") fouten.push(`eigen groep ${inzet.id}`);
      gezien.add(inzet.id);
      if (!inzet.prijzen.length && inzet.prijs_tekst !== "prijs niet openbaar") fouten.push(`tekst ${inzet.id}`);
      for (const prijs of inzet.prijzen) {
        if (!Number.isFinite(prijs.bedrag)) fouten.push(`bedrag ${inzet.id}`);
        if (!bronUrl(data, prijs.bron)) fouten.push(`bron ${inzet.id} ${prijs.label}`);
      }
    }
    for (const band of iv.banden) {
      for (const punt of band.basis) {
        if (!bronUrl(data, punt.bron)) fouten.push(`bandbron ${punt.aanbieder_id}`);
        if (punt.aanbieder_id === "bm" || punt.aanbieder_id === "mv" || punt.aanbieder_id === "wkk") {
          fouten.push(`band eigen ${punt.aanbieder_id}`);
        }
      }
    }
  }
  for (const naam of ["ArboNed", "Arbo Unie", "Zorg van de Zaak", "Perspectief", "HumanCapitalCare"]) {
    if (![...gezien].some((id) => data.aanbieders[id]?.naam.includes(naam.replace(" Groep", "")))) {
      fouten.push(`partij ${naam}`);
    }
  }
  return fouten;
}

export function leesInvoer(formulier: FormData): VergelijkInvoer {
  const dienstRaw = String(formulier.get("dienst") || "");
  const dienst = DIENSTEN.includes(dienstRaw as DienstId) ? (dienstRaw as DienstId) : "casemanagement";
  const urenRaw = leesGeheel(formulier.get("uren"), 10, 24);
  const uren = urenRaw === 10 || urenRaw === 20 || urenRaw === 24 ? urenRaw : null;
  const pakketRaw = String(formulier.get("pakketweergave") || "alles");
  const pakket: PakketWeergave = pakketRaw === "abonnement" || pakketRaw === "verrichtingen" ? pakketRaw : "alles";
  const contractRaw = String(formulier.get("contract") || "alles");
  const contract: ContractWeergave = contractRaw === "jaar" || contractRaw === "maand" ? contractRaw : "alles";
  const verzuim = leesDecimaal(formulier.get("verzuim"), 0, 40);
  return {
    dienst,
    medewerkers: leesGeheel(formulier.get("medewerkers"), 35, 500),
    verzuimPct: verzuim.waarde,
    verzuimOngeldig: verzuim.ongeldig,
    uren,
    pakket,
    contract,
    alleenOpenbaar: formulier.get("alleenOpenbaar") === "ja",
    alleenSbca: formulier.get("alleenSbca") === "ja",
    alleenLandelijk: formulier.get("alleenLandelijk") === "ja",
    niveau: niveauVan(String(formulier.get("niveau") || "")),
  };
}

export function offerteSamenvatting(invoer: VergelijkInvoer): string {
  const regels = [
    `Vergelijking op arbopartnerbrabant.nl, peildatum ${PEILDATUM_TEKST}.`,
    `Dienst: ${dienstTitel(invoer.dienst)}.`,
    invoer.medewerkers != null
      ? `Medewerkers: ${invoer.medewerkers}.`
      : "Medewerkers: niet ingevuld binnen 35 tot 500.",
    invoer.verzuimPct != null
      ? `Verzuimpercentage: ${pctTekst(invoer.verzuimPct)}%. Daar is geen eurobedrag uitgerekend.`
      : "Verzuimpercentage: niet ingevuld. Daar is geen eurobedrag uitgerekend.",
  ];
  if (invoer.dienst === "casemanagement" && invoer.uren) {
    regels.push(`Uren per week: ${invoer.uren}. Niveau: ${levels[invoer.niveau].label}.`);
  }
  if (invoer.dienst === "arbodienstverlening") regels.push(`Weergave: ${invoer.pakket}.`);
  if (invoer.dienst === "verzuimsysteem") regels.push(`Contractweergave: ${invoer.contract}.`);
  regels.push("Indicatie, geen offerte.");
  return regels.join(" ");
}

export function jaarTotaal(prijs: Prijs, invoer: VergelijkInvoer, dienst: DienstId): number | null {
  const soort = eenheidSoort(prijs.eenheid);
  if ((soort === "jaar-mw" || soort === "maand-mw") && invoer.medewerkers == null) return null;
  if (soort === "jaar-mw" && invoer.medewerkers != null) return maal(prijs.bedrag, invoer.medewerkers);
  if (soort === "maand-mw" && invoer.medewerkers != null) return maal(maal(prijs.bedrag, 12), invoer.medewerkers);
  if (soort === "uur" && dienst === "casemanagement" && invoer.uren != null) {
    return maal(maal(prijs.bedrag, invoer.uren), 52);
  }
  return null;
}

const ONBEKEND = "niet vermeld – vraag na";
const NIET_OPENBAAR = "niet openbaar – vraag na";
export const MIN_SCHATTING = 3;

/** Alleen de weergave. De brondata blijven volledig. Eenheid: per medewerker per jaar. */
export const ARBO_MINIMUM_PER_JAAR = 115;
/** Geen concurrentprijs onder dit bedrag, ongeacht de eenheid. Percentages vallen erbuiten. */
export const CONCURRENT_MINIMUM = 112;

/** Door Niels bevestigd. Geen andere bedragen bij dit aanbod. */
export const ONS_VERZUIMSYSTEEM_PER_JAAR = 10;
export const INTERVENTIE_KORTING_TOT = 10;
export const INTERVENTIE_VOORDEEL_VAN = 500;
export const INTERVENTIE_VOORDEEL_TOT = 1000;

export function onderArboDrempel(prijs: Prijs, dienst: DienstId): boolean {
  return dienst === "arbodienstverlening" && eenheidSoort(prijs.eenheid) === "jaar-mw" && prijs.bedrag < ARBO_MINIMUM_PER_JAAR;
}

export function onderConcurrentDrempel(prijs: Prijs): boolean {
  if (isProcent(prijs.eenheid)) return false;
  return prijs.bedrag < CONCURRENT_MINIMUM;
}

function prijsOnderDrempel(prijs: Prijs, dienst: DienstId): boolean {
  return onderConcurrentDrempel(prijs) || onderArboDrempel(prijs, dienst);
}

export function schatbareBanden(iv: Interventie): Band[] {
  return weergaveBanden(iv).filter(
    (band) =>
      typeof band.laag === "number" &&
      typeof band.hoog === "number" &&
      typeof band.n === "number" &&
      band.n >= MIN_SCHATTING &&
      band.basis.length >= MIN_SCHATTING,
  );
}

function mediaanVan(waarden: number[]): number | null {
  if (waarden.length < MIN_SCHATTING) return null;
  const sorted = [...waarden].sort((a, b) => a - b);
  const midden = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 ? sorted[midden]! : (sorted[midden - 1]! + sorted[midden]!) / 2;
  return Math.round(raw * 100) / 100;
}

function bandPuntWeg(iv: Interventie, band: Band, waarde: number): boolean {
  if (isProcent(band.eenheid)) return false;
  if (waarde < CONCURRENT_MINIMUM) return true;
  return iv.id === "arbodienstverlening" && eenheidSoort(band.eenheid) === "jaar-mw" && waarde < ARBO_MINIMUM_PER_JAAR;
}

function weergaveBanden(iv: Interventie): Band[] {
  const uit: Band[] = [];
  for (const band of iv.banden) {
    if (isProcent(band.eenheid) || !band.basis.some((punt) => bandPuntWeg(iv, band, punt.waarde))) {
      uit.push(band);
      continue;
    }
    const basis = band.basis.filter((punt) => !bandPuntWeg(iv, band, punt.waarde));
    if (!basis.length) continue;
    const waarden = basis.map((punt) => punt.waarde);
    uit.push({
      ...band,
      basis,
      n: waarden.length,
      laag: Math.min(...waarden),
      hoog: Math.max(...waarden),
      midden: mediaanVan(waarden),
    });
  }
  return uit;
}

function toonAanbieder(inzet: AanbiederInzet, dienst: DienstId): boolean {
  if (!inzet.prijzen.length) return true;
  return inzet.prijzen.some((prijs) => !prijsOnderDrempel(prijs, dienst));
}

function meerwaarde(dienst: DienstId): string[] {
  const offerte = site.responsePromise;
  switch (dienst) {
    case "arbeidsdeskundig-onderzoek":
      return [
        "Een register-arbeidsdeskundige van Matchvermogen doet het onderzoek.",
        "De onderzoeker is een andere persoon dan de casemanager die het dossier begeleidt.",
        "U ziet welk werk iemand nog kan, welke aanpassingen realistisch zijn, en of een functie binnen of buiten het bedrijf in beeld komt.",
        "De casemanager bereidt het onderzoek voor en vertaalt de conclusie naar het plan.",
        "Matchvermogen publiceert dat een onderzoek vaak binnen twee weken kan worden afgerond. Of dat voor uw dossier geldt, hoort u bij de offerte.",
      ];
    case "tweede-spoor":
      return [
        "Best Match voert het traject uit. Arbopartner houdt de regie met HR.",
        "U heeft één aanspreekpunt en een coach voor het dagelijkse traject.",
        "De casemanager zet tweede spoor op tafel zodra terugkeer bij u niet waarschijnlijk is.",
        "De casemanager bewaakt de samenhang met het eerste spoor en de bedrijfsarts.",
        "De coach werkt met online opdrachten en met gesprekken waar de medewerker dat nodig heeft.",
      ];
    case "derde-spoor":
      return ["Best Match voert ook spoor 3 uit.", "De inhoud van het traject leest u bij Best Match.", offerte];
    case "coaching":
      return [
        "Een geregistreerde coach van Matchvermogen kijkt naar de eigen functie of naar ander werk.",
        "Coaching gaat naar werk dat iemand kan volhouden, ook vóór een lang dossier.",
        "Ook signalen vóór verzuim horen daarbij.",
        "De werkgever is opdrachtgever. Duur en bedrag staan in de offerte.",
      ];
    case "loopbaancoaching":
      return ["Voor loopbaancoaching staat het bedrag in de offerte.", "In het gesprek kijken we welk traject bij uw dossiers past.", offerte];
    case "psychologische-begeleiding":
      return [
        "Voor psychologische begeleiding staat het bedrag in de offerte.",
        "In het gesprek kijken we welk traject bij uw dossiers past.",
        offerte,
      ];
    case "outplacement":
      return ["Voor outplacement staat het bedrag in de offerte.", "In het gesprek kijken we welk traject bij uw dossiers past.", offerte];
    case "verzuimconsultancy":
      return ["Voor verzuimadvies staat het bedrag in de offerte.", "In het gesprek kijken we welk traject bij uw dossiers past.", offerte];
    case "whk-onderzoek":
      return [
        "WHK-vragen lopen via werkhervattingskas.nl: premie, beschikking en bezwaar.",
        "Arbopartner Brabant is het aanspreekpunt in Brabant.",
        "Het bezwaar loopt via Matchvermogen.",
      ];
    default:
      return [offerte];
  }
}

type LetOpPunt = { titel: string; vraag: string; bijOns?: string };

function letOpPunten(dienst: DienstId): { intro: string; punten: LetOpPunt[] } {
  if (dienst === "arbodienstverlening") {
    return {
      intro: "Bij een arbodienst. Dit zijn vragen voor elke offerte. Geen oordeel over één aanbieder.",
      punten: [
        {
          titel: "Abonnement of verrichting",
          vraag: "Vraag wat in het bedrag per medewerker zit, en wat een spreekuur of verzuimbegeleiding per keer kost.",
          bijOns: "Casemanagement rekenen we per uur, niet als abonnement per medewerker. Een bedrag per medewerker per jaar publiceren we niet.",
        },
        {
          titel: "Preventief medisch onderzoek",
          vraag: "Vraag of een preventief medisch onderzoek in het abonnement zit of los wordt gerekend.",
          bijOns: "Een preventief medisch onderzoek bieden we niet aan.",
        },
        {
          titel: "Bedrijfsarts",
          vraag: "Vraag het tarief per uur of per consult, en of dat in het abonnement zit.",
          bijOns: "Een bedrijfsarts regelen we apart, op aanvraag: een mini-tender of de volledige inzet.",
        },
        {
          titel: "Contract en opzeggen",
          vraag: "Vraag de looptijd en de opzegtermijn.",
          bijOns: "De wijzigingstermijn staat in de offerte.",
        },
        {
          titel: "No-show",
          vraag: "Vraag wat een gemiste afspraak kost. Noemt de bron dat niet, dan is dat niet vermeld.",
        },
        {
          titel: "Wie het casemanagement doet",
          vraag: "Vraag of de casemanager in het abonnement zit of een andere partij is.",
          bijOns: "De casemanager komt van Arbopartner Brabant, naast uw arbodienst. De bedrijfsarts blijft van u, tenzij u een arts erbij vraagt.",
        },
        {
          titel: "Loonsanctie",
          vraag: "Vraag wie meekijkt als een dossier richting een loonsanctie gaat. UWV beslist.",
          bijOns: "Een arbeidsdeskundige van Matchvermogen kan meekijken naar loonwaarde. UWV beslist over een sanctie.",
        },
      ],
    };
  }
  if (dienst === "casemanagement") {
    return {
      intro: "Bij casemanagement. Dit zijn vragen voor elke offerte. Geen oordeel over één aanbieder.",
      punten: [
        {
          titel: "Uren of een vaste prijs",
          vraag: "Vraag of u per uur betaalt of een vast bedrag per periode.",
          bijOns: "U betaalt de uren die u afneemt. Het basistarief staat op de tarievenpagina.",
        },
        {
          titel: "Kosten per dossier",
          vraag: "Vraag of een dossier een eigen prijs heeft naast het uur of het abonnement.",
          bijOns: "Een los tarief per dossier publiceren we niet. De uren komen uit het blok, of we offreren een afgebakend aantal uren voor één dossier.",
        },
        {
          titel: "Rapportage",
          vraag: "Vraag of een rapport in de uren zit of apart wordt gerekend.",
          bijOns: "In het Premium-blok van twintig uur per week zit het eerste jaar een verzuimanalyse. Een los rapport blijft een aparte opdracht.",
        },
        {
          titel: "Vervanging",
          vraag: "Vraag wie het dossier doet als de casemanager ziek is of vakantie heeft.",
          bijOns: "Dan neemt een collega het dossier over.",
        },
        {
          titel: "Opzeggen",
          vraag: "Vraag de wijzigingstermijn.",
          bijOns: "De wijzigingstermijn staat in de offerte.",
        },
      ],
    };
  }
  if (dienst === "verzuimsysteem") {
    return {
      intro: "Bij een verzuimsysteem. Dit zijn vragen voor elke offerte. Geen oordeel over één aanbieder.",
      punten: [
        {
          titel: "Licentie of inzet",
          vraag: "Vraag of het bedrag een licentie per medewerker is, of de uren van een begeleider.",
          bijOns: `Ons verzuimsysteem kost ${euro(ONS_VERZUIMSYSTEEM_PER_JAAR)} per medewerker per jaar. Geheel AI-geautomatiseerd, met login, tracking en rapportages.`,
        },
        {
          titel: "Kosten per dossier",
          vraag: "Vraag of een dossier extra kost boven de licentie.",
        },
        {
          titel: "Rapportages",
          vraag: "Vraag of rapporten in de licentie zitten.",
        },
        {
          titel: "Koppelingen",
          vraag: "Vraag of een koppeling met loonadministratie of de arbodienst in de prijs zit.",
          bijOns: "Een koppeling noemen we alleen als het systeem dat toelaat en de offerte die koppeling noemt.",
        },
      ],
    };
  }
  const bijPrijs =
    dienst === "arbeidsdeskundig-onderzoek"
      ? adTariefTekst()
      : dienst === "tweede-spoor"
        ? `Ons tarief is vanaf ${euro(MARKET.spoor2Price)} per traject, exclusief btw. De band voor een modulair traject loopt tot ${euro(spoor2BandTot)}.`
        : "Voor deze interventie publiceert deze site geen eigen tarief. Het bedrag staat in de offerte.";
  const bijWie =
    dienst === "arbeidsdeskundig-onderzoek"
      ? "Een register-arbeidsdeskundige van Matchvermogen doet het onderzoek. Dat is een andere persoon dan de casemanager."
      : dienst === "tweede-spoor"
        ? "Best Match voert het traject uit. Arbopartner houdt de regie met HR. U heeft één aanspreekpunt."
        : dienst === "derde-spoor"
          ? "Best Match voert ook spoor 3 uit. De inhoud van het traject leest u bij Best Match."
          : dienst === "coaching"
            ? "Een geregistreerde coach van Matchvermogen kijkt naar de eigen functie of naar ander werk. Duur en bedrag staan in de offerte."
            : undefined;
  const bijDuur =
    dienst === "arbeidsdeskundig-onderzoek"
      ? "Matchvermogen publiceert dat een onderzoek vaak binnen twee weken kan worden afgerond. Of dat voor uw dossier geldt, hoort u bij de offerte."
      : undefined;
  return {
    intro: "Bij deze interventie. Dit zijn vragen voor elke offerte. Geen oordeel over één aanbieder.",
    punten: [
      { titel: "Vaste prijs of uurtarief", vraag: "Vraag of het bedrag per traject is of per uur, en wat een extra uur kost.", bijOns: bijPrijs },
      { titel: "Uren en sessies", vraag: "Vraag hoeveel uur of gesprekken in het bedrag zitten." },
      { titel: "Reiskosten", vraag: "Vraag of reistijd en reiskosten in het bedrag zitten. Noemt de bron dat niet, dan is dat niet vermeld." },
      { titel: "Rapportage", vraag: "Vraag of het rapport in het bedrag zit of apart wordt gerekend." },
      { titel: "Doorlooptijd", vraag: "Vraag hoe lang het traject duurt en wat een verlenging kost.", bijOns: bijDuur },
      { titel: "Wie het uitvoert", vraag: "Vraag de kwalificatie van degene die het werk doet, en wie het dossier bewaakt.", bijOns: bijWie },
      {
        titel: "Rapport voor UWV",
        vraag: "Vraag of het rapport zo is opgezet dat u het in het re-integratieverslag kunt gebruiken. UWV beslist.",
        bijOns: "UWV beoordeelt het verslag. Wij beloven geen acceptatie.",
      },
    ],
  };
}

function letOpHtml(dienst: DienstId): string {
  const blok = letOpPunten(dienst);
  const items = blok.punten
    .map((punt) => {
      const ons = punt.bijOns ? `<p class="vgl-letop-ons">Bij ons. ${esc(punt.bijOns)}</p>` : "";
      return `<li><h3>${esc(punt.titel)}</h3><p>${esc(punt.vraag)}</p>${ons}</li>`;
    })
    .join("");
  return `<section class="vgl-letop" id="vgl-letop" aria-labelledby="vgl-letop-titel">
    <p class="vgl-letop-kicker">Vóór u vergelijkt</p>
    <h2 id="vgl-letop-titel">Hier moet u echt op letten</h2>
    <p class="vgl-letop-inleiding">${esc(blok.intro)} Wat een bron niet noemt, vullen we niet in.</p>
    <ul class="vgl-letop-lijst">${items}</ul>
  </section>`;
}

export function renderResultaat(data: MarktData, invoer: VergelijkInvoer): string {
  const iv = data.interventies.find((item) => item.id === invoer.dienst) ?? data.interventies[0];
  if (!iv) return "";
  const kop = KOP[iv.id];
  const lijst = sorteer(
    iv.aanbieders.filter((inzet) => toonAanbieder(inzet, iv.id) && past(inzet, data, invoer)),
    data,
    invoer,
    iv.id,
  );
  const interventie = isInterventie(iv.id);
  const naastConcurrent = interventie || iv.id === "verzuimsysteem";
  const kaarten = lijst.length
    ? lijst.map((inzet) => kaartHtml(inzet, data, invoer, iv, naastConcurrent)).join("")
    : `<p>Geen aanbieders met deze filters.</p>`;
  const ons = interventie
    ? interventieKolomHtml(invoer)
    : iv.id === "verzuimsysteem"
      ? verzuimsysteemKolomHtml(invoer)
      : `<section class="vgl-ons">
      <h2 class="font-serif text-3xl text-green-950">Ons tarief</h2>
      ${eigenHtml(invoer)}
    </section>`;
  const markt = naastConcurrent
    ? `<section class="vgl-markt">
      <h2 class="text-lg font-semibold text-ink-soft">Openbare tarieven</h2>
      <div class="vgl-concurrenten mt-3">${kaarten}</div>
    </section>`
    : `<section class="vgl-markt">
      <h2 class="font-serif text-3xl text-green-950">Openbare tarieven</h2>
      <div class="mt-4 grid gap-4 md:grid-cols-2">${kaarten}</div>
    </section>`;
  const naast = naastConcurrent ? `<div class="vgl-naast">${ons}${markt}</div>` : `${ons}${markt}`;
  return `<div class="space-y-8">
    <section>
      <h2 class="font-serif text-3xl text-green-950">${esc(kop.titel)}</h2>
      <p class="mt-3 max-w-3xl">${esc(kop.tekst)}</p>
      <p class="mt-2 text-sm text-ink-soft">Prijsbasis in de bronnen: ${esc(iv.prijsbasis)}</p>
      ${verzuimHtml(invoer)}
      ${medewerkersZin(invoer)}
      ${schattingUitleg()}
    </section>
    ${letOpHtml(iv.id)}
    ${bandenHtml(iv, data)}
    ${naast}
  </div>`;
}

function medewerkersZin(invoer: VergelijkInvoer): string {
  if (invoer.medewerkers == null) {
    return `<p class="vgl-kop mt-2 text-sm">Vul een aantal medewerkers tussen 35 en 500 in. Zonder dat aantal rekenen we geen totaal per jaar.</p>`;
  }
  if (invoer.dienst !== "casemanagement") return "";
  return `<p class="vgl-kop mt-2 text-sm">U vulde ${invoer.medewerkers} medewerkers in. De openbare prijzen hier zijn per uur, dus het totaal volgt de uren per week en niet het aantal medewerkers.</p>`;
}

function verzuimHtml(invoer: VergelijkInvoer): string {
  if (invoer.verzuimOngeldig) {
    return `<p class="vgl-verzuim mt-3 text-sm">Vul een verzuimpercentage tussen 0 en 40 in. We rekenen er geen eurobedrag uit.</p>`;
  }
  if (invoer.verzuimPct == null) {
    return `<p class="vgl-verzuim mt-3 text-sm">Het verzuimpercentage is nog leeg. We rekenen er geen eurobedrag uit. Dagkosten staan apart in de <a class="underline" href="/verzuimkosten-berekenen">verzuimkostencalculator</a>.</p>`;
  }
  return `<p class="vgl-verzuim mt-3 text-sm">Verzuimpercentage: ${esc(pctTekst(invoer.verzuimPct))}%. Dit getal gaat mee in de offerte. We rekenen er geen eurobedrag uit, omdat daar geen openbaar tarief per procentpunt voor is. Dagkosten staan apart in de <a class="underline" href="/verzuimkosten-berekenen">verzuimkostencalculator</a>.</p>`;
}

function bandenHtml(iv: Interventie, data: MarktData): string {
  const banden = weergaveBanden(iv);
  if (!banden.length) return "";
  const blokken = banden.map((band) => {
    const hoog = typeof band.hoog === "number" && band.hoog > 0 ? band.hoog : null;
    const rijen = [
      ["laag", band.laag],
      ["midden", band.midden],
      ["hoog", band.hoog],
    ].filter((paar): paar is [string, number] => typeof paar[1] === "number");
    const balken = rijen
      .map(([naam, waarde]) => {
        const breedte = hoog ? Math.max(4, Math.round((waarde / hoog) * 100)) : 100;
        return `<div class="mt-1 flex items-center gap-2 text-sm"><span class="w-16">${esc(naam)}</span><span class="h-3 flex-1 rounded-full bg-sand-200"><span class="block h-3 rounded-full bg-green-800" style="width:${breedte}%"></span></span><span class="w-28 text-right">${esc(bedragWeergave(waarde, band.eenheid))}</span></div>`;
      })
      .join("");
    const aria = rijen.map(([naam, waarde]) => `${naam} ${bedragWeergave(waarde, band.eenheid)}`).join(", ");
    const middenZin =
      band.midden == null
        ? `<p class="mt-2 text-sm text-ink-soft">Een middenwaarde staat er niet bij, omdat er minder dan 3 openbare prijzen in dezelfde eenheid zijn.</p>`
        : "";
    const basis = band.basis
      .map((punt) => {
        const naam = data.aanbieders[punt.aanbieder_id]?.naam || punt.aanbieder_id;
        const link = bronLink(data, punt.bron);
        return `<li>${esc(naam)}: ${esc(bedragWeergave(punt.waarde, band.eenheid))}${link ? `. Bron: ${link}` : ""}</li>`;
      })
      .join("");
    return `<figure class="mt-4">
      <figcaption class="font-semibold">${esc(eenheidTekst(band.eenheid))}${band.n != null ? `. n = ${band.n}` : ""}</figcaption>
      <div class="vgl-bars" role="img" aria-label="${esc(aria)}">${balken}</div>
      ${band.karakter ? `<p class="mt-2 text-sm text-ink-soft">${esc(band.karakter)}</p>` : ""}
      ${middenZin}
      <details class="mt-2 text-sm"><summary class="cursor-pointer font-semibold">Bedragen in deze steekproef</summary><ul class="mt-2 list-disc space-y-1 pl-5">${basis}</ul></details>
    </figure>`;
  });
  return `<section class="vgl-banden"><h2 class="font-serif text-3xl text-green-950">Bandbreedte</h2><p class="mt-2 max-w-3xl text-sm">Laag, midden en hoog komen uit de openbare prijzen van anderen. Ons tarief telt daar niet in mee.</p>${blokken.join("")}</section>`;
}

function onsAanbodHtml(): string {
  const prijs = euro(ONS_VERZUIMSYSTEEM_PER_JAAR);
  const van = euro(INTERVENTIE_VOORDEEL_VAN);
  const tot = euro(INTERVENTIE_VOORDEEL_TOT);
  const punten = [
    `Verzuimsysteem voor een lage basisprijs: ${prijs} per medewerker per jaar, geheel AI-geautomatiseerd, met login, tracking en rapportages.`,
    "Basisaansluiting arbodienstverlening.",
    "Extra arbeidsdeskundige expertise.",
    `Korting op interventies tot ${INTERVENTIE_KORTING_TOT}%, met een voordeel per traject van ${van} – ${tot} per jaar.`,
    "Poortwachtergarantie.",
  ];
  return `<ul class="vgl-aanbod">${punten.map((punt) => `<li><span aria-hidden="true">✓</span><span>${esc(punt)}</span></li>`).join("")}</ul>`;
}

function verzuimsysteemKolomHtml(invoer: VergelijkInvoer): string {
  const stuk = euro(ONS_VERZUIMSYSTEEM_PER_JAAR);
  const totaal =
    invoer.medewerkers != null
      ? `<p class="mt-2 text-sm">${esc(stuk)} per medewerker per jaar × ${invoer.medewerkers} medewerkers = ${esc(euro(ONS_VERZUIMSYSTEEM_PER_JAAR * invoer.medewerkers))} per jaar. Indicatie, geen offerte.</p>`
      : "";
  return `<section class="vgl-ons vgl-eigen">
    <p class="vgl-badge">Aanbevolen</p>
    <h2 class="mt-3 font-serif text-3xl text-green-950">Arbopartner Brabant</h2>
    <p class="vgl-arbeid mt-3 font-serif text-4xl font-semibold text-green-950">${esc(stuk)} per medewerker per jaar</p>
    <p class="mt-2">Verzuimsysteem voor een lage basisprijs. Geheel AI-geautomatiseerd, met login, tracking en rapportages. Dat leveren we als <a class="underline" href="/arbeid-ai">arbeid.ai</a> bij de begeleiding.</p>
    ${totaal}
    <h3 class="mt-4 text-lg font-semibold">Wat wij meer doen</h3>
    ${onsAanbodHtml()}
  </section>`;
}

function eigenHtml(invoer: VergelijkInvoer): string {
  if (isInterventie(invoer.dienst)) return interventieKolomHtml(invoer);
  const uurBlok = uurBlokHtml(invoer);
  if (invoer.dienst === "verzuimsysteem") return verzuimsysteemKolomHtml(invoer);
  if (invoer.dienst === "arbodienstverlening") {
    return `<article class="mt-4 rounded-[2rem] border border-ochre-500 bg-white p-5">
      <h3 class="font-serif text-2xl text-green-950">Arbopartner Brabant</h3>
      <p class="vgl-eigen-abo mt-3 font-semibold">prijs niet openbaar</p>
      <p class="mt-2">Een bedrag per medewerker per jaar voor de arbodienst publiceren we niet.</p>
      <h3 class="mt-4 text-lg font-semibold">Wat wij meer doen</h3>
      ${onsAanbodHtml()}
      <h4 class="mt-4 font-semibold">Casemanagement per uur</h4>
      <p class="mt-2 text-sm">Dit is een uurtarief voor casemanagement, geen abonnement per medewerker.</p>
      ${uurBlok}
    </article>`;
  }
  return `<article class="mt-4 rounded-[2rem] border border-ochre-500 bg-white p-5">
    <h3 class="font-serif text-2xl text-green-950">Arbopartner Brabant</h3>
    ${uurBlok}
    <h3 class="mt-4 text-lg font-semibold">Wat wij meer doen</h3>
    ${onsAanbodHtml()}
  </article>`;
}

function interventieKolomHtml(invoer: VergelijkInvoer): string {
  const punten = meerwaarde(invoer.dienst)
    .map((punt) => `<li><span aria-hidden="true">✓</span><span>${esc(punt)}</span></li>`)
    .join("");
  return `<section class="vgl-ons vgl-eigen">
    <p class="vgl-badge">Aanbevolen</p>
    <h2 class="mt-3 font-serif text-3xl text-green-950">Arbopartner Brabant</h2>
    ${interventieTariefHtml(invoer)}
    <h3 class="mt-4 text-lg font-semibold">Wat wij meer doen</h3>
    ${onsAanbodHtml()}
    <ul class="vgl-meer mt-2">${punten}</ul>
    <div class="vgl-cta-rij">
      <a class="vgl-cta" href="#vgl-offerte" data-cta="vergelijken-interventie">Interventie aanvragen</a>
      <a class="vgl-cta vgl-cta-licht" href="/adviesgesprek" data-cta="vergelijken-gesprek">Plan een gesprek</a>
    </div>
  </section>`;
}

function interventieTariefHtml(invoer: VergelijkInvoer): string {
  if (invoer.dienst === "arbeidsdeskundig-onderzoek") {
    const opties = adOpties
      .map((optie) => {
        const prijs = optie.bedrag == null ? "" : esc(euro(optie.bedrag));
        const noot = optie.noot ? esc(optie.noot) : "";
        return `<li>${esc(optie.label)}: ${[prijs, noot].filter(Boolean).join(", ")}</li>`;
      })
      .join("");
    const toeslagen = adToeslagen
      .map((toeslag) => `<li>${esc(toeslag.label)}: +${esc(euro(toeslag.bedrag))}</li>`)
      .join("");
    const overig = adOverigeDiensten
      .map((dienst) => `<li>${esc(dienst.label)}: ${esc(euro(dienst.bedrag))}</li>`)
      .join("");
    return `<p class="vgl-eigen-interventie mt-3 font-serif text-4xl font-semibold text-green-950">Vanaf ${esc(euro(MARKET.adPrice))} per onderzoek, exclusief btw.</p>
      <p class="mt-2">Dat is de laagste optie. Exclusief btw.</p>
      <ul class="mt-2 list-disc space-y-1 pl-5">${opties}</ul>
      <p class="mt-3 font-semibold">Toeslagen, exclusief btw</p>
      <ul class="mt-1 list-disc space-y-1 pl-5">${toeslagen}</ul>
      <p class="mt-3 font-semibold">Overige arbeidsdeskundige diensten</p>
      <ul class="mt-1 list-disc space-y-1 pl-5">${overig}</ul>
      <p class="mt-2">${esc(spoor2CombiTekst)}</p>
      <p class="mt-2">Bron: <a class="underline" href="/vergelijken#uw-bedrag">prijsvergelijker op deze site</a>. Hetzelfde vanaf-bedrag staat bij <a class="underline" href="/diensten/arbeidsdeskundig-onderzoek">arbeidsdeskundig onderzoek</a>.</p>`;
  }
  if (invoer.dienst === "tweede-spoor") {
    return `<p class="vgl-eigen-interventie mt-3 font-serif text-4xl font-semibold text-green-950">Vanaf ${esc(euro(MARKET.spoor2Price))} per traject, exclusief btw.</p>
      <p class="mt-2">De band voor een modulair traject loopt tot ${esc(euro(spoor2BandTot))}. Een langer traject kan daarboven liggen. Voor een volledig traject publiceert deze site geen apart vanaf-bedrag.</p>
      <p class="mt-2">Bron: <a class="underline" href="/vergelijken#uw-bedrag">prijsvergelijker op deze site</a>. Tweede spoor loopt via Best Match. Hetzelfde vanaf-bedrag staat bij <a class="underline" href="/diensten/tweede-spoor">tweede spoor</a>.</p>
      <p class="mt-2">De <a class="underline" href="/tarieven">tarievenpagina</a> noemt tot ${site.discount.tweedeSpoor}% korting bij Best Match. Die korting zit niet in het vanaf-bedrag. De offerte bevestigt het percentage.</p>`;
  }
  return `<p class="vgl-aanvraag mt-3 font-serif text-4xl font-semibold text-green-950">op aanvraag</p>
    <p class="mt-2">Deze site publiceert geen eigen tarief voor deze interventie. Het bedrag hoort in de offerte.</p>`;
}

function uurBlokHtml(invoer: VergelijkInvoer): string {
  const niveau = invoer.niveau;
  const basis = levels.medior.rates[10];
  const regels = UREN.map((blok) => {
    const tarief = levels[niveau].rates[blok];
    const label = blok === 24 ? "24 uur per week" : `${blok} uur per week`;
    return `<li>${label}: ${esc(euro(tarief))} per uur</li>`;
  }).join("");
  const gekozen =
    invoer.uren == null
      ? `<p class="mt-2">Kies 10, 20 of 24 uur per week voor een jaarindicatie.</p>`
      : `<p class="mt-2">Gekozen blok, ${esc(levels[niveau].label)}, ${invoer.uren} uur per week: ${esc(euro(levels[niveau].rates[invoer.uren]))} per uur × ${invoer.uren} × 52 weken = ${esc(euro(invoer.uren * levels[niveau].rates[invoer.uren] * 52))} per jaar. Indicatie op basis van de tarieven op deze site, geen offerte.</p>`;
  return `<p class="mt-3">Basistarief, medior bij 10 uur per week: ${esc(euro(basis))} per uur, exclusief btw. Bron: <a class="underline" href="/tarieven">tarieven op deze site</a>.</p>
    ${gekozen}
    <ul class="mt-2 list-disc pl-5 text-sm">${regels}</ul>`;
}

function schattingUitleg(): string {
  return `<p class="vgl-schatting-uitleg mt-3 max-w-3xl text-sm">Een bedrag met het label Geschat is niet de prijs van die aanbieder. Het is de laagste en de hoogste openbare prijs van andere aanbieders voor dezelfde interventie en dezelfde eenheid, peildatum ${esc(PEILDATUM_TEKST)}. De mediaan staat erbij als die er is. Dat doen we alleen bij minstens ${MIN_SCHATTING} openbare prijzen. Bij minder staat er: ${esc(NIET_OPENBAAR)}. Ons eigen tarief schatten we niet.</p>
    <p class="mt-2 max-w-3xl text-sm">Een concurrentprijs onder ${esc(euro(CONCURRENT_MINIMUM))} tonen we niet. Dat geldt ook voor een uurtarief en een eenmalig bedrag. Die bedragen tellen niet mee in een geschatte bandbreedte of mediaan. Abonnementen onder ${esc(euro(ARBO_MINIMUM_PER_JAAR))} per medewerker per jaar tonen we evenmin.</p>`;
}

function zonderPrijsHtml(iv: Interventie): string {
  const banden = schatbareBanden(iv);
  if (!banden.length) {
    return `<p class="mt-3 font-semibold">${esc(NIET_OPENBAAR)}</p><p class="mt-1 text-sm">Er zijn minder dan ${MIN_SCHATTING} openbare prijzen in dezelfde eenheid. Een schatting laten we dan achterwege.</p>${dekkingLeegHtml()}`;
  }
  const regels = banden
    .map((band) => {
      const bereik =
        band.laag === band.hoog
          ? `${bedragWeergave(band.laag as number, band.eenheid)}, geschat`
          : `${bedragWeergave(band.laag as number, band.eenheid)} – ${bedragWeergave(band.hoog as number, band.eenheid)}, geschat`;
      const midden = typeof band.midden === "number" ? ` Mediaan ${bedragWeergave(band.midden, band.eenheid)}.` : "";
      return `<p class="vgl-geschat-bedrag">${esc(bereik)}</p><p class="vgl-geschat-noot">Geen openbare prijs van deze aanbieder. Bandbreedte van ${band.n} openbare prijzen, ${esc(eenheidTekst(band.eenheid))}, peildatum ${esc(PEILDATUM_TEKST)}.${esc(midden)}</p>`;
    })
    .join("");
  return `<div class="vgl-geschat mt-3">
    <p class="vgl-geschat-kop"><span class="vgl-badge-geschat" title="Geen prijs van deze aanbieder. De range is de bandbreedte van openbare prijzen van andere aanbieders voor dezelfde interventie, peildatum ${esc(PEILDATUM_TEKST)}.">Geschat</span></p>
    ${regels}
  </div>${dekkingLeegHtml()}`;
}

function kaartHtml(
  inzet: AanbiederInzet,
  data: MarktData,
  invoer: VergelijkInvoer,
  iv: Interventie,
  rustig = false,
): string {
  const dienst = iv.id;
  const profiel = data.aanbieders[inzet.id];
  const naam = profiel?.naam || inzet.id;
  const zichtbaar = zichtbarePrijzen(inzet, invoer, dienst);
  let prijzen = "";
  if (!inzet.prijzen.length) {
    prijzen = zonderPrijsHtml(iv);
  } else if (!zichtbaar.length) {
    prijzen = `<p class="mt-3">Geen openbare prijs in deze selectie.</p>${dekkingLeegHtml()}`;
  } else {
    prijzen = zichtbaar.map((prijs) => prijsHtml(prijs, invoer, dienst, data, inzet.prijzen)).join("");
  }
  const klas = rustig ? "vgl-concurrent rounded-[2rem] border border-line bg-white p-5" : "rounded-[2rem] border border-line bg-white/80 p-5";
  return `<article class="${klas}">
    <h3 class="font-serif text-2xl text-green-950">${naamHtml(naam, profiel?.website)}</h3>
    ${prijzen}
    ${profiel ? kwaliteitHtml(profiel, data, inzet.id) : ""}
  </article>`;
}

function dekkingLeegHtml(): string {
  return `<p class="vgl-dekking mt-3 text-sm">Wat er wel of niet in zit: ${esc(ONBEKEND)}</p>`;
}

function prijsHtml(prijs: Prijs, invoer: VergelijkInvoer, dienst: DienstId, data: MarktData, broers: Prijs[] = []): string {
  const meta = [prijs.eenheid, prijs.btw, prijs.tariefjaar ? `tariefjaar ${prijs.tariefjaar}` : ""].filter(Boolean).join(", ");
  const totaal = jaarTotaal(prijs, invoer, dienst);
  const vanaf = /vanaf/i.test(prijs.label) ? "Vanaf-tarief. " : "";
  const soort = eenheidSoort(prijs.eenheid);
  let jaar = isInterventie(dienst) ? jaarZinInterventie(prijs) : "Jaarkosten: niet te berekenen";
  if (totaal != null && soort === "jaar-mw" && invoer.medewerkers != null) {
    jaar = `${vanaf}${euro(prijs.bedrag)} per medewerker per jaar × ${invoer.medewerkers} medewerkers = ${euro(totaal)} per jaar. Indicatie op basis van openbare tarieven.`;
  } else if (totaal != null && soort === "maand-mw" && invoer.medewerkers != null) {
    jaar = `${vanaf}${euro(prijs.bedrag)} per medewerker per maand × 12 × ${invoer.medewerkers} medewerkers = ${euro(totaal)} per jaar. Indicatie op basis van openbare tarieven.`;
  } else if (totaal != null && soort === "uur" && invoer.uren != null) {
    jaar = `${euro(prijs.bedrag)} per uur × ${invoer.uren} uur per week × 52 weken = ${euro(totaal)} per jaar. Indicatie op basis van openbare tarieven. Dit is geen offerte van die aanbieder.`;
  }
  const link = bronLink(data, prijs.bron);
  return `<div class="mt-3 border-t border-line pt-3">
    <p class="font-semibold">${esc(toonLabel(prijs.label))}</p>
    <p class="font-serif text-3xl text-green-950">${esc(bedragWeergave(prijs.bedrag, prijs.eenheid))}</p>
    <p class="text-sm">${esc(meta)}</p>
    ${link ? `<p class="text-sm">Bron: ${link}</p>` : ""}
    <p class="mt-1 text-sm">${esc(jaar)}</p>
    ${dekkingHtml(prijs, broers)}
  </div>`;
}

function dekkingHtml(prijs: Prijs, broers: Prijs[]): string {
  const tekst = `${prijs.label} ${prijs.eenheid}`.toLowerCase();
  const regels: [string, string][] = [
    ["Btw", btwZin(prijs)],
    ["Reiskosten", reisZin(tekst)],
    ["Rapportage", rapportZin(tekst)],
    ["Duur", duurZin(prijs)],
  ];
  if (/vanaf/.test(tekst)) {
    regels.push(["Boven dit bedrag", "Dit is een vanaf-bedrag. Een hoger bedrag noemt deze regel niet."]);
  }
  const extra = broers.filter((ander) => ander !== prijs && /verlenging/i.test(ander.label));
  if (extra.length) {
    const zin = extra
      .map((ander) => `${ander.label}: ${bedragWeergave(ander.bedrag, ander.eenheid)} ${ander.eenheid}`)
      .join(". ");
    regels.push(["Apart geprijsd in dezelfde bron", zin]);
  }
  for (const zin of prijs.bron_noemt ?? []) {
    regels.push(["Wel of niet inbegrepen", zin]);
  }
  const rijen = regels
    .map(([titel, zin]) => `<dt>${esc(titel)}</dt><dd>${esc(zin)}</dd>`)
    .join("");
  return `<p class="mt-2 text-sm font-semibold">Wat de bron wel en niet noemt</p><dl class="vgl-dekking">${rijen}</dl>`;
}

function btwZin(prijs: Prijs): string {
  const btw = prijs.btw.toLowerCase();
  if (/excl/.test(btw)) return "Zit er niet bij. De bron zegt exclusief btw.";
  if (/incl/.test(btw)) return "Zit in het bedrag. De bron zegt inclusief btw.";
  return ONBEKEND;
}

function reisZin(tekst: string): string {
  if (/inclusief reistijd en reiskosten|reiskosten inbegrepen/.test(tekst)) {
    return "Reistijd en reiskosten zitten in dit bedrag. Dat staat zo in de bron.";
  }
  if (/exclusief reiskosten|excl\. reiskosten/.test(tekst)) {
    return "Reiskosten zitten er niet bij. De bron zegt dat.";
  }
  return ONBEKEND;
}

function rapportZin(tekst: string): string {
  if (/exclusief rapportage/.test(tekst)) return "Rapportage zit er niet bij. De bron zegt exclusief rapportage.";
  if (/rapportage/.test(tekst)) return "De bron noemt rapportage bij dit bedrag.";
  return ONBEKEND;
}

function duurZin(prijs: Prijs): string {
  const tekst = `${prijs.label} ${prijs.eenheid}`;
  const max = /maximaal \d+ (?:maanden|weken)/i.exec(tekst);
  if (max) return `De bron noemt ${max[0]}.`;
  const aantal = /\d+\s*(?:maanden|weken|sessies)/i.exec(tekst);
  if (aantal) return `De bron noemt ${aantal[0]}.`;
  const uur = /ongeveer [\d,]+ uur|\d+(?:,\d+)? uur/i.exec(tekst);
  if (uur) return `De bron noemt ${uur[0]}.`;
  if (/per uur/i.test(prijs.eenheid)) return "Dit is een bedrag per uur. Het aantal uur noemt deze regel niet.";
  if (/per 3 maanden/i.test(prijs.eenheid)) return "De bron noemt een prijs per 3 maanden.";
  if (/per jaar/i.test(prijs.eenheid)) return "De bron rekent per jaar.";
  if (/per maand/i.test(prijs.eenheid)) return "De bron rekent per maand.";
  return ONBEKEND;
}

function kwaliteitHtml(profiel: Profiel, data: MarktData, id: string): string {
  const items: string[] = [];
  for (const cert of profiel.certificeringen ?? []) {
    const link = bronLink(data, cert.bron);
    if (!link) continue;
    if (/^aangetroffen/i.test(cert.status) && /sbca|certificatieschema arbodiensten/i.test(cert.naam)) {
      items.push(`<li>SBCA-certificaat: ja. Bron: ${link}.</li>`);
    } else if (/eigen opgave/i.test(cert.status)) {
      items.push(`<li>Eigen opgave van de aanbieder: ${esc(cert.naam)}. Bron: ${link}.</li>`);
    }
  }
  const vestiging = data.sbca_dochtervestigingen.find((item) => item.aanbieder_id === id);
  if (vestiging) {
    const link = bronLink(data, data.sbca_bron);
    items.push(
      `<li>${esc(vestiging.naam)}: ${vestiging.aantal} dochtervestigingen in het SBCA-register. ${esc(data.sbca_toelichting)}${link ? ` Bron: ${link}.` : ""}</li>`,
    );
  }
  if (profiel.landelijk?.waarde === "ja") {
    const link = bronLink(data, profiel.landelijk.bron);
    if (link) items.push(`<li>Landelijke dekking: ja. Bron: ${link}.</li>`);
  }
  if (profiel.grootte?.tekst && profiel.grootte.bron) {
    const link = bronLink(data, profiel.grootte.bron);
    if (link) items.push(`<li>${esc(profiel.grootte.tekst)}. Bron: ${link}.</li>`);
  }
  if (!items.length) return "";
  return `<ul class="mt-3 list-disc space-y-1 pl-5 text-sm">${items.join("")}</ul>`;
}

function zichtbarePrijzen(inzet: AanbiederInzet, invoer: VergelijkInvoer, dienst: DienstId): Prijs[] {
  return inzet.prijzen.filter((prijs) => prijsZichtbaar(prijs, invoer, dienst));
}

function prijsZichtbaar(prijs: Prijs, invoer: VergelijkInvoer, dienst: DienstId): boolean {
  if (prijsOnderDrempel(prijs, dienst)) return false;
  if (dienst === "arbodienstverlening" && invoer.pakket !== "alles") {
    const soort = eenheidSoort(prijs.eenheid);
    if (invoer.pakket === "abonnement" && soort !== "jaar-mw" && soort !== "maand-mw") return false;
    if (invoer.pakket === "verrichtingen" && soort !== "uur") return false;
  }
  if (dienst === "verzuimsysteem" && invoer.contract !== "alles") {
    const label = prijs.label.toLowerCase();
    const jaar = label.includes("jaar");
    const maand = label.includes("maand");
    if (jaar || maand) {
      if (invoer.contract === "jaar" && !jaar) return false;
      if (invoer.contract === "maand" && !maand) return false;
    }
  }
  return true;
}

function past(inzet: AanbiederInzet, data: MarktData, invoer: VergelijkInvoer): boolean {
  const profiel = data.aanbieders[inzet.id];
  if (invoer.alleenOpenbaar && inzet.prijzen.length === 0) return false;
  if (invoer.alleenSbca && !heeftSbca(profiel, data, inzet.id)) return false;
  if (invoer.alleenLandelijk && profiel?.landelijk?.waarde !== "ja") return false;
  return true;
}

function heeftSbca(profiel: Profiel | undefined, data: MarktData, id: string): boolean {
  if (data.sbca_dochtervestigingen.some((item) => item.aanbieder_id === id)) return true;
  return (profiel?.certificeringen ?? []).some(
    (cert) => /^aangetroffen/i.test(cert.status) && /sbca|certificatieschema arbodiensten/i.test(cert.naam),
  );
}

function sorteer(lijst: AanbiederInzet[], data: MarktData, invoer: VergelijkInvoer, dienst: DienstId): AanbiederInzet[] {
  const sleutel = (inzet: AanbiederInzet): number | null => {
    const waarden: number[] = [];
    for (const prijs of zichtbarePrijzen(inzet, invoer, dienst)) {
      const soort = eenheidSoort(prijs.eenheid);
      if (dienst === "casemanagement" && soort === "uur") waarden.push(prijs.bedrag);
      else if (dienst === "verzuimsysteem" || invoer.pakket === "abonnement") {
        if (soort === "jaar-mw") waarden.push(prijs.bedrag);
        if (soort === "maand-mw") waarden.push(maal(prijs.bedrag, 12));
      } else if (invoer.pakket === "verrichtingen" && soort === "uur") waarden.push(prijs.bedrag);
      else if (isInterventie(dienst)) waarden.push(prijs.bedrag);
    }
    return waarden.length ? Math.min(...waarden) : null;
  };
  const naam = (id: string) => data.aanbieders[id]?.naam || id;
  return lijst.slice().sort((a, b) => {
    const ka = sleutel(a);
    const kb = sleutel(b);
    if (ka == null && kb == null) return naam(a.id).localeCompare(naam(b.id), "nl");
    if (ka == null) return 1;
    if (kb == null) return -1;
    if (ka !== kb) return ka - kb;
    return naam(a.id).localeCompare(naam(b.id), "nl");
  });
}

function isProcent(eenheid: string): boolean {
  return eenheid.trim().startsWith("%");
}

function bedragWeergave(bedrag: number, eenheid: string): string {
  if (isProcent(eenheid)) {
    const tekst = Number.isInteger(bedrag) ? String(bedrag) : String(bedrag).replace(".", ",");
    return `${tekst}%`;
  }
  return euro(bedrag);
}

function jaarZinInterventie(prijs: Prijs): string {
  if (isProcent(prijs.eenheid)) {
    return "Dit is een percentage van de gerealiseerde besparing. Een jaartotaal rekenen we hier niet uit.";
  }
  return "Een jaartotaal rekenen we hier niet uit. Het bedrag staat zoals de bron het noemt.";
}

function eenheidSoort(eenheid: string): "jaar-mw" | "maand-mw" | "uur" | "onduidelijk" | "anders" {
  const tekst = eenheid.toLowerCase();
  if (/niet (expliciet )?vermeld|periode niet/.test(tekst)) return "onduidelijk";
  if (/per uur/.test(tekst)) return "uur";
  if (/per (medewerker|werknemer|actieve medewerker) per jaar/.test(tekst)) return "jaar-mw";
  if (/per (medewerker|werknemer|actieve medewerker) per maand/.test(tekst)) return "maand-mw";
  return "anders";
}

function eenheidTekst(eenheid: string): string {
  return eenheid.replace(/^EUR\s+/i, "euro ");
}

function toonLabel(label: string): string {
  return label
    .replace(/pay as you go/gi, "betalen naar gebruik")
    .replace(/All-in/g, "Alles inbegrepen")
    .replace(/\s*\(label in bron:\s*([^)]+)\)/gi, ", $1");
}

function naamHtml(naam: string, website?: string | null): string {
  if (website && website.startsWith("https://")) {
    return `<a class="underline" href="${esc(website)}" rel="noopener noreferrer">${esc(naam)}</a>`;
  }
  return esc(naam);
}

function bronLink(data: MarktData, key?: string | null): string {
  if (!key) return "";
  const bron = data.bronnen[key];
  const url = bronUrl(data, key);
  if (!bron || !url) return "";
  const datum = datumTekst(bron.geraadpleegd) || data.peildatum_tekst;
  return `<a class="underline" href="${esc(url)}" rel="noopener noreferrer">${esc(bron.titel)}</a>, geraadpleegd op ${esc(datum)}`;
}

function bronUrl(data: MarktData, key?: string | null): string {
  if (!key) return "";
  const url = data.bronnen[key]?.url;
  return typeof url === "string" && /^https?:\/\//.test(url) ? url : "";
}

function datumTekst(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!match) return "";
  const maand = MAANDEN[Number(match[2]) - 1];
  if (!maand) return "";
  return `${Number(match[3])} ${maand} ${match[1]}`;
}

function pctTekst(waarde: number): string {
  return String(waarde).replace(".", ",");
}

function maal(bedrag: number, factor: number): number {
  const tekst = String(bedrag);
  const dec = (tekst.split(".")[1] || "").length;
  const schaal = 10 ** dec;
  const product = Math.round(bedrag * schaal) * factor;
  return dec === 0 ? product : product / schaal;
}

function leesGeheel(raw: FormDataEntryValue | null, min: number, max: number): number | null {
  const tekst = String(raw ?? "").trim();
  if (!/^\d+$/.test(tekst)) return null;
  const waarde = Number(tekst);
  if (waarde < min || waarde > max) return null;
  return waarde;
}

function leesDecimaal(raw: FormDataEntryValue | null, min: number, max: number): { waarde: number | null; ongeldig: boolean } {
  const tekst = String(raw ?? "").trim().replace(",", ".");
  if (!tekst) return { waarde: null, ongeldig: false };
  if (!/^\d+(\.\d+)?$/.test(tekst)) return { waarde: null, ongeldig: true };
  const waarde = Number(tekst);
  if (waarde < min || waarde > max) return { waarde: null, ongeldig: true };
  return { waarde, ongeldig: false };
}

function niveauVan(waarde: string): LevelId {
  if (waarde === "Medior+" || waarde === "medior-plus") return "medior-plus";
  if (waarde.startsWith("Senior") || waarde === "senior") return "senior";
  return "medior";
}

function esc(waarde: string): string {
  return waarde.replace(/[&<>"']/g, (teken) => {
    if (teken === "&") return "&amp;";
    if (teken === "<") return "&lt;";
    if (teken === ">") return "&gt;";
    if (teken === '"') return "&quot;";
    return "&#39;";
  });
}
