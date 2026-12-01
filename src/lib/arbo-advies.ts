/**
 * Indicatief advies bij een ziekmelding.
 * De data komen uit de verzuim-tijdlijn: laatste dag van de ziekteweek,
 * en voor de 42e-weeksmelding de eerste werkdag nadat week 42 voorbij is.
 */

import {
  addDays,
  buildTimeline,
  dateInRange,
  daysBetween,
  formatDutch,
  meldingBoete,
  parseIsoDate,
  timelineCountingNote,
  type DatedMilestone,
  type TimelineResult,
} from "./verzuim-tools.ts";

export const DISCLAIMER =
  "Dit advies is indicatief. Het is geen medisch advies, geen oordeel van UWV en geen juridisch advies. Er kunnen geen rechten aan worden ontleend. De data zijn een geheugensteun bij de stappen van de Wet verbetering poortwachter, gerekend vanaf de eerste ziektedag die u invult. Een cao kan het loon in het eerste en tweede ziektejaar anders regelen dan het wettelijk minimum. Vul geen naam, BSN of diagnose van de medewerker in.";

export const klachten = ["fysiek", "psychisch", "werk", "prive", "conflict"] as const;
export const duren = ["kort", "maanden", "lang", "onbekend"] as const;
export const omvangen = ["volledig", "deels"] as const;
export const artsAntwoorden = ["ja", "nee"] as const;

export type Klacht = (typeof klachten)[number];
export type Duur = (typeof duren)[number];
export type Omvang = (typeof omvangen)[number];
export type ArtsContact = (typeof artsAntwoorden)[number];

export const klachtLabel: Record<Klacht, string> = {
  fysiek: "lichamelijke klachten",
  psychisch: "psychische klachten",
  werk: "werkgerelateerde klachten",
  prive: "een privé-oorzaak",
  conflict: "een arbeidsconflict",
};

export const duurLabel: Record<Duur, string> = {
  kort: "korter dan zes weken",
  maanden: "een paar maanden",
  lang: "langer dan een half jaar",
  onbekend: "nog onbekend",
};

export const omvangLabel: Record<Omvang, string> = {
  volledig: "volledig ziek",
  deels: "deels ziek",
};

export type ArboInvoer = {
  eersteZiektedag: Date;
  klacht: Klacht;
  duur: Duur;
  omvang: Omvang;
  bedrijfsarts: ArtsContact;
  functie: string;
  uren: string;
};

export type AdviesActie = {
  id: string;
  titel: string;
  tekst: string;
};

export type AdviesInterventie = {
  id: "ad" | "coaching" | "psych" | "mediation" | "spoor2";
  wanneer: "nu" | "later";
  titel: string;
  tekst: string;
  href?: string;
};

export type ArboAdvies = {
  invoer: ArboInvoer;
  tijdlijn: TimelineResult;
  samenvatting: string;
  acties: AdviesActie[];
  interventies: AdviesInterventie[];
  interventieToelichting: string;
  disclaimer: string;
  rapport: string;
};

type InvoerRuw = {
  datum?: string;
  klacht?: string;
  duur?: string;
  omvang?: string;
  bedrijfsarts?: string;
  functie?: string;
  uren?: string;
};

function schoon(value: string | undefined, max: number): string {
  return (value ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function isKeuze<T extends string>(value: string | undefined, lijst: readonly T[]): value is T {
  return lijst.includes(value as T);
}

export function leesArboInvoer(raw: InvoerRuw, vandaag: Date): { ok: true; invoer: ArboInvoer } | { ok: false; fout: string } {
  const datum = parseIsoDate(raw.datum ?? "");
  if (!datum) return { ok: false, fout: "Vul een geldige eerste ziektedag in." };
  const bereik = dateInRange(datum, vandaag);
  if (bereik) return { ok: false, fout: bereik };
  if (!isKeuze(raw.klacht, klachten)) return { ok: false, fout: "Kies het type situatie." };
  if (!isKeuze(raw.duur, duren)) return { ok: false, fout: "Kies de verwachte duur." };
  if (!isKeuze(raw.omvang, omvangen)) return { ok: false, fout: "Kies of iemand deels of volledig ziek is." };
  if (!isKeuze(raw.bedrijfsarts, artsAntwoorden)) return { ok: false, fout: "Geef aan of er al contact is met de bedrijfsarts." };
  return {
    ok: true,
    invoer: {
      eersteZiektedag: datum,
      klacht: raw.klacht,
      duur: raw.duur,
      omvang: raw.omvang,
      bedrijfsarts: raw.bedrijfsarts,
      functie: schoon(raw.functie, 80),
      uren: schoon(raw.uren, 40),
    },
  };
}

function milestone(tijdlijn: TimelineResult, id: string): DatedMilestone {
  const item = tijdlijn.milestones.find((entry) => entry.id === id);
  if (!item) throw new Error(`Mijlpaal ontbreekt: ${id}.`);
  return item;
}

function datumzin(item: DatedMilestone): string {
  return item.label.replace(/^Uiterlijk /, "");
}

function actiesNu(invoer: ArboInvoer, tijdlijn: TimelineResult, vandaag: Date): AdviesActie[] {
  const acties: AdviesActie[] = [];
  const toekomst = daysBetween(vandaag, invoer.eersteZiektedag) > 0;
  const analyse = milestone(tijdlijn, "probleemanalyse");
  const plan = milestone(tijdlijn, "plan");
  const melding = milestone(tijdlijn, "melding42");
  const evaluatie = milestone(tijdlijn, "evaluatie");
  const wiaBrief = milestone(tijdlijn, "wiaBrief");
  const eindevaluatie = milestone(tijdlijn, "eindevaluatie");
  const wiaDeadline = milestone(tijdlijn, "wiaDeadline");
  const einde = milestone(tijdlijn, "einde");
  const bijstelling = addDays(plan.end, 42);

  if (toekomst) {
    acties.push({
      id: "werk",
      titel: "Wacht de eerste ziektedag af",
      tekst: `De eerste ziektedag ligt nog voor u, op ${formatDutch(invoer.eersteZiektedag)}. Zodra de melding ingaat: spreek het volgende contact af en noteer die datum. Vraag naar het werk, niet naar de diagnose.`,
    });
  } else if (invoer.omvang === "deels") {
    const uren = invoer.uren ? ` U vulde als uren in: ${invoer.uren}. Deze tool rekent dat niet om.` : "";
    acties.push({
      id: "werk",
      titel: "Leg vast welk werk nu lukt",
      tekst: `Iemand werkt nog deels. Noteer de taken en de uren die nu lukken, en de datum van het volgende contact. Verhoog de uren niet zonder een actueel oordeel van de bedrijfsarts.${uren}`,
    });
  } else {
    acties.push({
      id: "werk",
      titel: "Houd contact over het werk",
      tekst: "Iemand werkt nu niet. Spreek af wanneer u weer contact heeft en noteer die datum. Vraag naar werk dat misschien wel kan, niet naar de klacht of de oorzaak.",
    });
  }

  if (invoer.klacht === "conflict") {
    acties.push({
      id: "conflict",
      titel: "Haal conflict en ziekte uit elkaar",
      tekst: "Een conflict is geen ziekte. De bedrijfsarts oordeelt over de belastbaarheid. Pas het loon niet zelf aan. Splits het gesprek: één over het werk dat kan, en apart over het conflict. Wij zijn dat jurist niet. Overleg met uw jurist voordat u loon inhoudt.",
    });
  }

  if (invoer.klacht === "prive") {
    acties.push({
      id: "prive",
      titel: "Blijf bij het werk",
      tekst: "De privé-oorzaak hoeft u niet te kennen. Vraag er niet naar. Kijk naar taken en uren die nog kunnen, op basis van het oordeel van de bedrijfsarts.",
    });
  }

  if (invoer.klacht === "werk") {
    acties.push({
      id: "werkplek",
      titel: "Kijk naar het werk zelf",
      tekst: "Als de klachten met het werk te maken hebben, hoort het plan taken, uren of de plek te benoemen die wel passen. De bedrijfsarts geeft de belastbaarheid. U verdeelt het werk.",
    });
  }

  if (invoer.bedrijfsarts === "nee" && analyse.status === "verstreken") {
    acties.push({
      id: "arts",
      titel: "Plan vandaag de bedrijfsarts",
      tekst: `De probleemanalyse hoorde uiterlijk ${formatDutch(analyse.end)} te liggen, en er is nog geen contact met de bedrijfsarts. Plan vandaag een spreekuur volgens uw arbocontract. Zonder analyse gokt u het plan.`,
    });
  } else if (invoer.bedrijfsarts === "nee") {
    acties.push({
      id: "arts",
      titel: "Schakel de bedrijfsarts in",
      tekst: `Er is nog geen contact met de bedrijfsarts. Plan het spreekuur volgens uw arbocontract, ruim voor ${formatDutch(analyse.end)}. De probleemanalyse hoort uiterlijk op die datum te liggen: wat iemand nog kan, en hoe lang dat naar verwachting duurt.`,
    });
  } else if (analyse.status === "verstreken") {
    acties.push({
      id: "arts",
      titel: "Controleer de probleemanalyse",
      tekst: `De datum ${formatDutch(analyse.end)} is voorbij. Controleer of de probleemanalyse in het dossier staat, met belastbaarheid en een prognose. Is het laatste oordeel oud en is de situatie veranderd, vraag dan een actueel oordeel voordat u taken verzwaart.`,
    });
  } else {
    acties.push({
      id: "arts",
      titel: "Vraag de probleemanalyse op tijd",
      tekst: `Er is contact met de bedrijfsarts. Vraag of de probleemanalyse er ligt vóór ${formatDutch(analyse.end)}: wat iemand nog kan, en hoe lang dat naar verwachting duurt.`,
    });
  }

  if (plan.status !== "verstreken") {
    acties.push({
      id: "plan",
      titel: "Schrijf het plan van aanpak",
      tekst: `Uiterlijk ${formatDutch(plan.end)} hoort er een plan van aanpak te zijn, getekend door werkgever en werknemer. Zet er taak, uren, een eigenaar en de volgende evaluatie in. De eerste bijstelling daarna valt uiterlijk op ${formatDutch(bijstelling)}. UWV vraagt minstens eens per zes weken een voortgangsgesprek.`,
    });
  } else if (evaluatie.status !== "verstreken") {
    acties.push({
      id: "plan",
      titel: "Houd het plan bij",
      tekst: `Het plan van aanpak hoorde uiterlijk ${formatDutch(plan.end)} getekend te zijn. Ligt het er, plan dan de volgende bijstelling binnen zes weken. Ligt het er niet, schrijf het deze week alsnog en noteer dat het later kwam.`,
    });
  }

  if (melding.status === "vandaag") {
    acties.push({
      id: "melding",
      titel: "Doe vandaag de 42e-weeksmelding",
      tekst: `Meld de werknemer vandaag bij UWV als die nog niet volledig werkt. Bewaar de bevestiging. ${meldingBoete}`,
    });
  } else if (melding.status === "binnenkort") {
    acties.push({
      id: "melding",
      titel: "Zet de 42e-weeksmelding in de agenda",
      tekst: `Uiterlijk ${datumzin(melding)} meldt u de werknemer bij UWV als die dan nog niet volledig werkt. Bewaar de bevestiging. ${meldingBoete}`,
    });
  } else if (melding.status === "verstreken") {
    acties.push({
      id: "melding",
      titel: "Controleer de 42e-weeksmelding",
      tekst: `De meldingsdatum ${formatDutch(melding.end)} is voorbij. Controleer of de melding is gedaan en bewaar de bevestiging. Is die nog niet gedaan, doe hem alsnog. ${meldingBoete}`,
    });
  }

  if (evaluatie.status === "vandaag" || evaluatie.status === "binnenkort") {
    acties.push({
      id: "evaluatie",
      titel: "Plan de eerstejaarsevaluatie",
      tekst: `Uiterlijk ${formatDutch(evaluatie.end)} kijken werkgever en werknemer terug op het eerste jaar en vooruit: past de eigen functie nog, is ander werk in het bedrijf onderzocht, en moet werk bij een andere werkgever starten. Beide partijen tekenen.`,
    });
  } else if (evaluatie.status === "verstreken" && einde.status !== "verstreken") {
    acties.push({
      id: "evaluatie",
      titel: "Leg de eerstejaarsevaluatie alsnog vast",
      tekst: `De datum ${formatDutch(evaluatie.end)} is voorbij. Schrijf het gesprek alsnog op als het ontbreekt, en benoem of ander werk buiten het bedrijf moet starten. Beide partijen tekenen.`,
    });
  }

  if (wiaDeadline.status !== "later" || eindevaluatie.status === "binnenkort" || wiaBrief.status === "vandaag") {
    if (wiaDeadline.status === "verstreken") {
      acties.push({
        id: "wia",
        titel: "Controleer de WIA-aanvraag",
        tekst: `De uiterste week voor de WIA-aanvraag liep tot ${formatDutch(wiaDeadline.end)}. De aanvraag doet de werknemer. Te laat aanvragen kan de uitkering later of tijdelijk lager laten ingaan. Ligt de vertraging aan de werkgever, dan betaalt u het loon langer door. De eindevaluatie hoorde uiterlijk ${formatDutch(eindevaluatie.end)} bij de werknemer te liggen.`,
      });
    } else {
      acties.push({
        id: "wia",
        titel: "Bewaak de WIA-aanvraag",
        tekst: `UWV stuurt de formulieren in de week van ${formatDutch(wiaBrief.start)} tot ${formatDutch(wiaBrief.end)}. De eindevaluatie en het re-integratieverslag horen uiterlijk ${formatDutch(eindevaluatie.end)} bij de werknemer te liggen. De aanvraag zelf is uiterlijk ${formatDutch(wiaDeadline.end)}. De werknemer dient aan. U bewaakt de datum en geeft een volledige kopie van het verslag. Medische informatie stuurt de werknemer zelf naar UWV.`,
      });
    }
  }

  if (einde.status === "vandaag" || einde.status === "binnenkort") {
    acties.push({
      id: "einde",
      titel: "Het einde van de loondoorbetaling komt eraan",
      tekst: `De loondoorbetaling loopt in beginsel tot ${formatDutch(einde.end)}. Daarna toetst UWV de re-integratie. Bij tekorten kan nog maximaal 52 weken loon volgen. Het wettelijk minimum over de 104 weken staat in het Burgerlijk Wetboek. Contract of cao kan meer zeggen.`,
    });
  }

  return acties;
}

function pastAd(invoer: ArboInvoer, vandaag: Date): boolean {
  if (invoer.duur === "kort") return false;
  if (invoer.duur === "lang" || invoer.duur === "onbekend") return true;
  if (invoer.klacht === "conflict" || invoer.klacht === "fysiek" || invoer.klacht === "werk") return true;
  const weken = Math.floor(daysBetween(invoer.eersteZiektedag, vandaag) / 7);
  return invoer.klacht === "psychisch" && invoer.duur === "maanden" && weken >= 26;
}

function pastCoaching(invoer: ArboInvoer): boolean {
  if (invoer.duur === "kort") return false;
  if (invoer.klacht === "psychisch" || invoer.klacht === "werk") return true;
  return invoer.klacht === "fysiek" && invoer.omvang === "deels" && invoer.duur === "lang";
}

function kiesInterventies(invoer: ArboInvoer, tijdlijn: TimelineResult, vandaag: Date): { items: AdviesInterventie[]; toelichting: string } {
  const items: AdviesInterventie[] = [];
  const evaluatie = milestone(tijdlijn, "evaluatie");
  const einde = milestone(tijdlijn, "einde");

  if (invoer.klacht === "conflict") {
    items.push({
      id: "mediation",
      wanneer: "nu",
      titel: "Mediation",
      href: "/diensten/mediation",
      tekst: "Mediation kan het conflict scheiden van de ziekmelding, als beide kanten dat willen. Het vervangt de bedrijfsarts niet en het is geen reden om de termijnen te laten liggen. De mediator is een andere rol dan de casemanager. Mediation loopt via Matchvermogen.",
    });
  }

  if (invoer.klacht === "psychisch") {
    items.push({
      id: "psych",
      wanneer: invoer.duur === "kort" ? "later" : "nu",
      titel: "Psychologische begeleiding",
      tekst: invoer.duur === "kort"
        ? "Bij psychische klachten kan begeleiding later passen. Vraag de bedrijfsarts of dat nu al zinvol is. Start het niet zelf als behandeling. Wij stellen geen diagnose en voeren die begeleiding niet uit."
        : "Bij psychische klachten kan psychologische begeleiding zinvol zijn. Of dat zo is, geeft de bedrijfsarts aan. Wij stellen geen diagnose en voeren die begeleiding niet uit. Vraag het via uw eigen arbocontract.",
    });
  }

  if (pastCoaching(invoer)) {
    items.push({
      id: "coaching",
      wanneer: "nu",
      titel: "Coaching",
      href: "/diensten/jobcoaching",
      tekst: "Jobcoaching kan passen naast het werk dat iemand nog doet, in de eigen functie of in ander werk. Het is geen behandeling en geen vervanging van de bedrijfsarts. Jobcoaching loopt via Matchvermogen.",
    });
  }

  if (pastAd(invoer, vandaag)) {
    items.push({
      id: "ad",
      wanneer: "nu",
      titel: "Arbeidsdeskundig onderzoek",
      href: "/diensten/arbeidsdeskundig-onderzoek",
      tekst: "Een arbeidsdeskundig onderzoek is zinvol als onduidelijk is welk werk nog past, binnen of buiten het bedrijf. De bedrijfsarts blijft de medische grens. De arbeidsdeskundige oordeelt over het werk. Het is niet in elk dossier verplicht. Het onderzoek loopt via Matchvermogen en is een andere rol dan de begeleider.",
    });
  }

  const spoorNu = evaluatie.status === "verstreken" || evaluatie.status === "binnenkort" || evaluatie.status === "vandaag";
  const spoorPast = invoer.duur !== "kort" && !(invoer.klacht === "conflict" && invoer.duur !== "lang");
  if (spoorPast) {
    const voorbij = einde.status === "verstreken";
    const wanneer = voorbij || !spoorNu ? "later" : "nu";
    const conflictzin = invoer.klacht === "conflict"
      ? " Een conflict is op zichzelf geen reden voor tweede spoor."
      : "";
    const tekst = voorbij
      ? `De loondoorbetaling liep in beginsel tot ${formatDutch(einde.end)}. Tweede spoor had uiterlijk op de eerstejaarsevaluatie van ${formatDutch(evaluatie.end)} afgewogen moeten zijn. Deze tool zegt niet dat u het nu alsnog start. Kijk of het re-integratieverslag laat zien wat er is gedaan. Het traject loopt via Best Match.${conflictzin}`
      : wanneer === "nu"
        ? `Tweede spoor is werk bij een andere werkgever. De werkgever betaalt het. Start het als terugkeer in de eigen functie of in ander werk bij u geen perspectief meer heeft. Die afweging hoort uiterlijk ${formatDutch(evaluatie.end)} expliciet te zijn. Wachten tot de laatste maanden is laat. Het traject loopt via Best Match. Het eerste spoor blijft daarnaast lopen zolang terugkeer bij u nog kan.${conflictzin}`
        : `Tweede spoor is nu nog niet de stap. Dat is werk bij een andere werkgever, pas als terugkeer bij u geen perspectief meer heeft. Zet die afweging expliciet op de eerstejaarsevaluatie, uiterlijk ${formatDutch(evaluatie.end)}. Het traject loopt via Best Match.${conflictzin}`;
    items.push({
      id: "spoor2",
      wanneer,
      titel: "Tweede spoor",
      href: "/diensten/tweede-spoor",
      tekst,
    });
  }

  if (!items.length) {
    return {
      items,
      toelichting: "Een extra interventie is nu niet de stap. Houd het contact en de data aan. Arbeidsdeskundig onderzoek, coaching of tweede spoor komen in beeld als de afwezigheid langer duurt of als onduidelijk is welk werk nog past.",
    };
  }

  const zonderSpoor = invoer.klacht === "conflict" && !items.some((item) => item.id === "spoor2");
  const toelichting = zonderSpoor
    ? "Alleen de stappen die bij deze invoer passen. Tweede spoor is niet de stap omdat er een conflict speelt: eerst de belastbaarheid en het gesprek. Dit is geen opdracht."
    : "Alleen de stappen die bij deze invoer passen. Niet elk dossier heeft ze nodig. Dit is geen opdracht.";
  return { items, toelichting };
}

function samenvatting(invoer: ArboInvoer, tijdlijn: TimelineResult): string {
  const delen = [
    `Eerste ziektedag: ${formatDutch(invoer.eersteZiektedag)}.`,
    `Situatie: ${klachtLabel[invoer.klacht]}, verwachte duur ${duurLabel[invoer.duur]}, ${omvangLabel[invoer.omvang]}.`,
    invoer.bedrijfsarts === "ja" ? "Er is al contact met de bedrijfsarts." : "Er is nog geen contact met de bedrijfsarts.",
  ];
  if (invoer.functie) delen.push(`Functie: ${invoer.functie}.`);
  if (invoer.uren) delen.push(`Uren: ${invoer.uren}.`);
  delen.push(tijdlijn.position);
  return delen.join(" ");
}

function rapportVan(advies: Omit<ArboAdvies, "rapport">): string {
  const regels = [
    "Arbo-advies",
    advies.disclaimer,
    "",
    advies.samenvatting,
    timelineCountingNote,
    "",
    "Wat u nu doet",
    ...advies.acties.flatMap((actie) => [actie.titel, actie.tekst, ""]),
    "Tijdlijn",
    ...advies.tijdlijn.milestones.flatMap((item) => [
      `${item.when}. ${item.title} (${item.who})`,
      item.label,
      item.detail,
      item.tip,
      "",
    ]),
    "Interventie",
    advies.interventieToelichting,
    ...advies.interventies.flatMap((item) => [item.titel, item.tekst, ""]),
    "Een casemanager kan deze data op uw dossiers bewaken. Bellen kan op 085-0870307. Appen kan via WhatsApp op 06-50213593. Een adviesgesprek duurt 30 minuten en verplicht u tot niets.",
  ];
  return regels.join("\n").trim();
}

export function maakArboAdvies(invoer: ArboInvoer, vandaag: Date): ArboAdvies {
  if (Number.isNaN(invoer.eersteZiektedag.getTime()) || Number.isNaN(vandaag.getTime())) {
    throw new Error("Ongeldige datum.");
  }
  const tijdlijn = buildTimeline(invoer.eersteZiektedag, vandaag, vandaag);
  const gekozen = kiesInterventies(invoer, tijdlijn, vandaag);
  const basis = {
    invoer,
    tijdlijn,
    samenvatting: samenvatting(invoer, tijdlijn),
    acties: actiesNu(invoer, tijdlijn, vandaag),
    interventies: gekozen.items,
    interventieToelichting: gekozen.toelichting,
    disclaimer: DISCLAIMER,
  };
  return { ...basis, rapport: rapportVan(basis) };
}
