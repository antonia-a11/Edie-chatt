import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, LogOut, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { api } from "../api";
import type { CurrentUser } from "../lib";
import { useSettings } from "../settings";

// The global 18+ terms of Edie chatt: the adults-only rule applies to
// the WHOLE app (chats, video calls, the room, the paid gift gallery,
// coin purchases and cash-out payouts), under German and EU law — the
// operator is established in Germany. The legally binding text is
// Slovak; the version string and the effective date below must match
// TERMS_VERSION in server actions.
export const TERMS_VERSION_LABEL = "18plus-v27-2026-12-12";
export const TERMS_EFFECTIVE_LABEL = "12. decembra 2026";

/** The red 18+ pill shown in the header, on the auth screen and in the
 *  paid sections, so the adults-only rule is visible everywhere. */
export function AgeBadge() {
  const { t } = useSettings();
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-red-600 px-2.5 py-1 text-xs font-black leading-none text-white"
      aria-label={t("age18Only")}
      title={t("age18Only")}
    >
      <ShieldAlert size={13} strokeWidth={2.6} />
      {t("age18Badge")}
    </span>
  );
}

/** Button that opens the global 18+ terms panel from anywhere. */
export function TermsButton({
  compact = false,
  labelled = false,
}: {
  compact?: boolean;
  // Icon over its written name, always visible on the phone.
  labelled?: boolean;
}) {
  const { t, setTermsOpen } = useSettings();
  if (labelled) {
    return (
      <button
        type="button"
        onClick={() => setTermsOpen(true)}
        aria-label={t("terms")}
        className="header-neon-gold lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--surface-alt)] px-0.5 py-1 font-extrabold"
      >
        <ShieldCheck size={19} className="shrink-0" />
        <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
          {t("termsShort")}
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setTermsOpen(true)}
      aria-label={t("terms")}
      className="header-neon-gold flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 font-bold"
    >
      <ShieldCheck size={18} />
      {!compact && <span className="hidden sm:inline">{t("terms")}</span>}
    </button>
  );
}

/** "YYYY-MM-DD" (the format the server stores and checks) shown the
 *  way people write it by hand: DD.MM.YYYY. */
function isoToDobDisplay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return "";
  return `${m[3]}.${m[2]}.${m[1]}`;
}

/** Eight typed digits (DDMMYYYY) turned back into "YYYY-MM-DD", or
 *  null when they are not a real calendar date — the same check the
 *  server makes, so an impossible date is flagged right here. */
function dobDigitsToIso(digits: string): string | null {
  if (digits.length !== 8) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

/** Formats the digits typed so far as DD.MM.YYYY, inserting the dots
 *  by itself so the person only types numbers. */
function formatDobDigits(digits: string): string {
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

/**
 * The shared 18+ confirmation inputs: date of birth, the "I am 18 or
 * older" checkbox and the "I accept the terms" checkbox, with a link
 * that opens the full terms. Used at registration and at the age gate
 * for accounts created before the 18+ terms existed.
 */
export function AdultConfirmationFields({
  dob,
  setDob,
  adult,
  setAdult,
  terms,
  setTerms,
  dobFieldProps,
  idPrefix = "adult",
}: {
  dob: string;
  setDob: (v: string) => void;
  adult: boolean;
  setAdult: (v: boolean) => void;
  terms: boolean;
  setTerms: (v: boolean) => void;
  dobFieldProps?: InputHTMLAttributes<HTMLInputElement>;
  // Distinct id prefix when the fields are shown twice on one screen
  // (e.g. the social sign-in panel over the registration form).
  idPrefix?: string;
}) {
  const { t, setTermsOpen } = useSettings();
  // The date of birth is simply typed by hand (DD.MM.YYYY) — no
  // calendar picker. The text shown here is the hand-written form;
  // the value handed to the parent (and on to the server, whose 18+
  // check is unchanged) stays "YYYY-MM-DD", converted the moment the
  // typed date is complete and real, and empty until then.
  const [dobText, setDobText] = useState(() => isoToDobDisplay(dob));
  const dobDigits = dobText.replace(/\D/g, "");
  const dobInvalid = dobDigits.length === 8 && dobDigitsToIso(dobDigits) === null;
  const handleDobChange = (raw: string) => {
    // A date pasted in the stored ISO form still lands correctly.
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
    if (isoMatch) {
      setDobText(`${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`);
      setDob(raw.trim());
      return;
    }
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    setDobText(formatDobDigits(digits));
    setDob(dobDigitsToIso(digits) ?? "");
  };
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label
          htmlFor={`${idPrefix}-dob`}
          className="text-sm font-bold text-[var(--text)]"
        >
          {t("dobLabel")}
        </label>
        <div className="relative mt-1.5">
          <CalendarDays
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
            size={18}
          />
          <input
            id={`${idPrefix}-dob`}
            {...dobFieldProps}
            type="text"
            inputMode="numeric"
            value={dobText}
            onChange={(e) => handleDobChange(e.target.value)}
            autoComplete="bday"
            placeholder={t("dobPlaceholder")}
            aria-invalid={dobInvalid}
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-3 pl-11 pr-3 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>
        {dobInvalid ? (
          <p className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-300">
            {t("dobInvalid")}
          </p>
        ) : (
          <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
            {t("dobWriteHint")} {t("dobHint")}
          </p>
        )}
      </div>
      <label
        htmlFor={`${idPrefix}-confirm`}
        className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3"
      >
        <input
          id={`${idPrefix}-confirm`}
          type="checkbox"
          checked={adult}
          onChange={(e) => setAdult(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-red-600"
        />
        <span className="text-sm font-bold text-[var(--text)]">
          {t("adultConfirmLabel")}
        </span>
      </label>
      <label
        htmlFor={`${idPrefix}-terms`}
        className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3"
      >
        <input
          id={`${idPrefix}-terms`}
          type="checkbox"
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
        />
        <span className="text-sm font-bold text-[var(--text)]">
          {t("termsAcceptLabel")}{" "}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setTermsOpen(true);
            }}
            className="font-extrabold text-[var(--accent)] underline"
          >
            {t("viewTerms")}
          </button>
        </span>
      </label>
    </div>
  );
}

function TermsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-4">
      <h3 className="font-extrabold text-[var(--text)]">{title}</h3>
      <div className="mt-1 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--dim)]">
        {children}
      </div>
    </section>
  );
}

/** The full terms text (Slovak — the legally binding wording). It is
 *  the single binding price/fees source: every price or fee shown
 *  anywhere in the app (gift gallery, payout flow, hotel) must match
 *  section 6 here, and every payment-related claim must match the
 *  simulated-operation disclosure in section 5. */
export function TermsContent() {
  return (
    <div>
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Prevádzkovateľom aplikácie Edie chatt je jej majiteľ Anton Schmid,
        Zur alten Höhle 1, 35325 Mücke, Nemecko (ďalej len
        „prevádzkovateľ“). Kontaktovať prevádzkovateľa môžeš
        e-mailom na adrese{" "}
        <a
          href="mailto:ediechatt@gmail.com"
          className="font-bold text-[var(--accent)] underline"
        >
          ediechatt@gmail.com
        </a>
        , telefonicky na čísle{" "}
        <a
          href="tel:+491631879282"
          className="font-bold text-[var(--accent)] underline"
        >
          +49 163 1879282
        </a>{" "}
        alebo priamo v aplikácii — nájdi Antona Schmida cez „Pridať
        človeka“.
        Tieto podmienky platia globálne pre celú aplikáciu Edie chatt —
        pre všetky obrazovky a funkcie — a sú účinné od{" "}
        {TERMS_EFFECTIVE_LABEL} (verzia {TERMS_VERSION_LABEL}). Záväzné
        je slovenské znenie.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
        Údaje prevádzkovateľa podľa § 5 nemeckého zákona o digitálnych
        službách (Digitale-Dienste-Gesetz, DDG): Anton Schmid, Zur
        alten Höhle 1, 35325 Mücke, Nemecko; e-mail
        ediechatt@gmail.com; telefón +49 163 1879282. Zodpovednou
        osobou za obsah aplikácie je Anton Schmid. Prevádzkovateľ
        zatiaľ nemá zaregistrovanú živnosť (Gewerbe), a preto ani
        daňové číslo (Steuernummer) ani identifikačné číslo pre DPH
        (USt-IdNr.); tieto údaje sa do podmienok doplnia novou verziou
        hneď po ich pridelení. Kým prevádzkovateľ nezaregistruje
        živnosť, nezíska daňové číslo a neuzavrie zmluvu so
        skutočným poskytovateľom platieb, zostáva Edie chatt
        v skúšobnej prevádzke so simulovanými platbami podľa bodu 5
        a žiadne skutočné peniaze sa od používateľov neprijímajú ani
        používateľom nevyplácajú.
      </p>

      <TermsSection title="1. Edie chatt je len pre dospelých (18+)">
        <p>
          Edie chatt smú používať výlučne osoby, ktoré dovŕšili 18 rokov.
          Platí to pre všetko: registráciu a prihlásenie, osobný profil,
          chaty, videohovory a hlasové hovory, miestnosť priateľov, live
          vysielanie a duely v ňom, galériu darčekov, nákup
          mincí aj premenu mincí na peniaze a výplaty na bankový účet.
          Osoba mladšia ako 18 rokov si účet vytvoriť nesmie a aplikáciu
          používať nesmie.
        </p>
        <p>
          Dôvod je zákonný: prevádzkovateľ má sídlo v Nemecku a plná
          spôsobilosť na právne úkony tam vzniká dovŕšením 18. roku
          veku (§ 2 nemeckého Občianskeho zákonníka, BGB). Nákup
          mincí, posielanie platených darčekov a výplata peňazí sú
          právne úkony, ktoré môže samostatne vykonávať len dospelá
          osoba; vzťahujú sa na ne nemecké pravidlá ochrany
          spotrebiteľa (§§ 312 a nasl. BGB) a právo Európskej únie.
          Edie chatt je zároveň určený výlučne dospelým a prevádzkovateľ
          ho maloletým nesprístupňuje.
        </p>
      </TermsSection>

      <TermsSection title="2. Overenie veku">
        <p>
          Pri registrácii každý používateľ uvedie svoj dátum narodenia,
          potvrdí, že má 18 rokov alebo viac, a vyjadrí súhlas s týmito
          podmienkami. Vek sa počíta z dátumu narodenia na serveri —
          ak z neho nevyjde 18 rokov a viac, účet sa nevytvorí.
        </p>
        <p>
          Účty vytvorené pred zavedením týchto podmienok musia vek 18+
          a súhlas s podmienkami potvrdiť dodatočne na osobitnej
          obrazovke. Kým tak používateľ neurobí, aplikáciu nemôže
          používať a platené funkcie (nákup mincí, odosielanie darčekov,
          uloženie bankového účtu a výplaty) sú mu zamknuté aj na
          serveri.
        </p>
        <p>
          Prevádzkovateľ môže pred výplatou peňazí požiadať o dodatočné
          overenie totožnosti a veku dokladom totožnosti, ako to
          vyžadujú právne predpisy o ochrane spotrebiteľa a o prevencii
          legalizácie príjmov z trestnej činnosti. Výplata je možná len
          na bankový účet vedený na meno samotného používateľa.
        </p>
        <p>
          Uvedenie nepravdivého dátumu narodenia alebo nepravdivé
          potvrdenie veku je hrubým porušením týchto podmienok.
        </p>
      </TermsSection>

      <TermsSection title="3. Súhlas a jeho záznam">
        <p>
          Spolu so súhlasom zaznamenávame dátum narodenia, čas potvrdenia
          veku a prijatia podmienok a verziu prijatých podmienok. Ak
          vydáme novú verziu podmienok, používateľ ju musí prijať znova —
          dovtedy platí rovnaké obmedzenie ako pri nepotvrdenom veku.
        </p>
      </TermsSection>

      <TermsSection title="4. Zákaz obchádzania vekovej hranice">
        <p>
          Je zakázané vytvárať účet pre maloletú osobu, požičať svoj účet
          maloletej osobe, používať cudzí účet alebo akokoľvek obchádzať
          overenie veku. Pri porušení môže prevádzkovateľ účet zrušiť,
          zablokovať platené funkcie a výplatu pozastaviť do riadneho
          overenia veku a totožnosti.
        </p>
      </TermsSection>

      <TermsSection title="5. Dôležité: skúšobná prevádzka — platby sú simulované">
        <p>
          Edie chatt je zatiaľ v skúšobnej (uzavretej) prevádzke. Nie je
          napojený žiadny skutočný poskytovateľ platieb ani bankový
          prevod, preto všetky platby v aplikácii — nákup mincí, platba
          za hotelovú izbu, výplaty aj nákupy v sekcii Obchod vrátane
          priamych platieb partnerským firmám — prebiehajú len
          simulovane vnútri aplikácie: z tvojho bankového účtu ani karty
          sa nikdy nič nestiahne a na tvoj účet nikdy neprídu skutočné
          peniaze. Údaje karty, ktoré zadáš pri simulovanej platbe, sa
          nikam neodosielajú ani neukladajú.
        </p>
        <p>
          Mince sú preto len herná mena vnútri aplikácie bez skutočnej
          peňažnej hodnoty. Výplata je len záznam v aplikácii: po
          požiadaní má niekoľko pracovných dní stav „spracováva sa“
          a až potom sa označí ako „vyplatená“ — nejde o skutočný
          bankový prevod a prevod do 5 minút sa nesľubuje ani
          v skúšobnej, ani v skutočnej prevádzke (bod 8). Aj SMS
          upozornenie „Ediechatt: váš prevod prebehol úspešne na váš
          účet.“ sa zobrazuje len v aplikácii; skutočná SMS sa
          neposiela.
        </p>
        <p>
          Kým prevádzkovateľ nepripojí skutočného poskytovateľa platieb
          a výplat a neoznámi to novou verziou týchto podmienok, nesmie
          sa žiadny text v aplikácii vykladať ako sľub skutočnej platby
          alebo skutočnej výplaty. Ceny a poplatky v bode 6 popisujú, ako
          bude platená prevádzka fungovať a ako sa sumy počítajú
          v minciach už teraz.
        </p>
        <p>
          Virtuálny bankomat je len vizuálna podoba peňaženky vnútri
          aplikácie. Nie je to banka, bankový účet, platobný účet ani
          elektronické peniaze v zmysle nemeckého zákona o dohľade nad
          platobnými službami (ZAG) a mince nie sú kryptomena ani
          cenný papier. Prevádzkovateľ sám nedrží peniaze používateľov
          a nevykonáva platobné služby: skutočné platby a výplaty bude
          po spustení platenej prevádzky vykonávať výlučne licencovaný
          poskytovateľ platieb (napríklad Stripe pri platbe na webe
          alebo Google Play pri nákupe v aplikácii), ktorý bude
          spracúvať aj údaje platobnej karty — prevádzkovateľ údaje
          karty nikdy neuvidí ani neuloží.
        </p>
      </TermsSection>

      <TermsSection title="6. Mince, ceny a poplatky — úplný cenník">
        <p>
          Platené funkcie môžu používať len dospelí používatelia
          s potvrdeným vekom 18+. Základný kurz je 100 mincí = 1 €.
          Balíčky mincí: 100 mincí za 0,99 €, 550 mincí za 4,99 €,
          1 200 mincí za 9,99 € a 3 000 mincí za 19,99 €. Používateľ vidí
          cenu a rozpis poplatkov vždy pred potvrdením; iný poplatok, než
          aký je uvedený tu a zobrazený pred potvrdením, sa neúčtuje.
          Všetky ceny v tomto bode aj v aplikácii sú konečné — pre
          spotrebiteľa vrátane prípadnej dane z pridanej hodnoty.
        </p>
        <p>
          Poplatky spracovateľov pri skutočných platbách: keď sa
          pripojí skutočný poskytovateľ platieb (bod 5), poplatok
          spracovateľa za platbu znáša prevádzkovateľ — kupujúcemu sa
          nad zobrazenú cenu nikdy nič nepripočítava a príjemcovi sa
          z pripísanej sumy pre spracovateľa nič navyše nestŕha nad
          rámec rozpisu v bode 7. Sadzby spracovateľov sú: Stripe
          1,5 % + 0,25 € za platbu kartou z EÚ (bez zriaďovacieho
          a mesačného poplatku, výplaty na bankový účet prevádzkovateľa
          zdarma), Google Play 15 % z ceny pri nákupe cez aplikáciu
          v Google Play a PayPal 2,99 % + 0,39 € za platbu. Na jednu
          platbu sa vzťahuje vždy len jeden poplatok spracovateľa —
          podľa toho, kde a ako sa platí (v aplikácii z Google Play
          poplatok Google Play, na webe poplatok Stripe alebo PayPal).
          Ak spracovateľ svoje sadzby zmení, prevádzkovateľ to oznámi
          novou verziou týchto podmienok skôr, než sa zmena dotkne
          používateľov. V skúšobnej prevádzke podľa bodu 5 sa žiadne
          skutočné poplatky spracovateľov neúčtujú, pretože žiadne
          skutočné platby neprebiehajú.
        </p>
        <p>
          Darčeky: v galérii darčekov sú len vlastné hracie bankovky
          Edie chatt a náš vlastný lev Ediechatt s korunkou na hlave
          a zlatým plášťom za 300 € (30 000 mincí) — žiadne iné
          darčeky sa neponúkajú. Lev sa pri odoslaní v live
          vysielaní ukáže cez celú obrazovku všetkým v live —
          najprv beží a za ním sa približujú zvieratá z džungle,
          potom je sám na celú obrazovku a reve. Lev sa v live
          ukáže len vtedy, keď bol poslaný darček Lev; keď bola
          poslaná bankovka, cez celú obrazovku sa ukáže tá
          bankovka, nie lev. Z ceny
          KAŽDÉHO darčeka — bez výnimky a bez percent — dostane
          zakladateľ Edie chatt pevný podiel 3,50 € a príjemcovi sa
          pripíše zvyšok hodnoty darčeka v minciach (podrobnosti
          v bode 7).
        </p>
        <p>
          Bankovkové darčeky: bankovka stojí presne toľko, koľko je na
          nej napísané — jej nominálna hodnota je zároveň jej cenou
          (bankovka 10 € stojí 10 €, teda 1 000 mincí; bankovka 500 €
          stojí 500 €, teda 50 000 mincí). Z každej zakúpenej bankovky
          dostane zakladateľ Edie chatt pevný podiel 3,50 €;
          príjemcovi sa pripíše
          hodnota bankovky v minciach znížená o týchto 3,50 €
          (podrobnosti v bode 7). Kupujúcemu sa nad cenu bankovky nič ďalšie
          nepripočítava. Bankovky sú vlastné hracie bankovky Edie
          chatt vo hodnotách 10, 20, 30, 40, 50, 60, 70, 80, 100, 150,
          200, 250, 300, 350, 400, 450 a 500 € — aj v hodnotách,
          ktoré pri skutočných peniazoch neexistujú: zvlnené,
          skreslené obrázky s mačičkou a nápisom HRACIA BANKOVKA.
          Nevyzerajú ako skutočné peniaze, nie sú platidlom a mimo
          aplikácie nemajú žiadnu hodnotu.
        </p>
        <p>
          Hotel: prenájom izby stojí 30 € (3 000 mincí) na 48 hodín
          a platí sa mincami z virtuálneho bankomatu; podrobnosti sú v bode 9.
          Výplata vlastných mincí: poplatok za prevod 1,58 € a SMS
          upozornenie 0,49 €, spolu 2,07 €, ktoré sa strhnú z vyplácanej
          sumy a pripíšu sa prevádzkovateľovi (zakladateľovi);
          minimálna výplata je 5 €. Podrobnosti sú v bode 8.
        </p>
        <p>
          Poplatky bankomatu: pri každej transakcii vo virtuálnom
          bankomate — nákupe mincí, výbere na bankový účet aj prevode
          mincí — si bankomat automaticky sám stiahne 10 mincí
          (0,10 € pri kurze 100 mincí = 1 €), ktoré hneď pripíše
          zakladateľovi na firemný účet, a vydá skutočný papierový
          výpis zo slotu výberu peňazí; ten istý výpis pošle ako
          správu do tvojho súkromného chatu Ediechatt Bankomat, kde
          si ho môžeš stiahnuť a uložiť, alebo vymazať. Stav účtu
          (zostatok) si v bankomate pozrieš zadarmo. Vytlačený výpis
          účtu bankomat vydá len na tvoje dobrovoľné požiadanie
          v sekcii Výpis účtu; za jeho vytlačenie zaplatíš
          100 virtuálnych mincí zakladateľovi. Poplatky sú zobrazené
          pred potvrdením aj na samotnom výpise.
        </p>
        <p>
          Obchod (sprostredkovateľ): svoje mince si môžeš premeniť na
          nákupný zostatok v mene svojej krajiny (napríklad Veľká
          Británia — libry, USA — doláre) kurzom Edie chatt zverejneným
          v sekcii Obchod; základ je vždy 100 mincí = 1 €. Za premenený
          zostatok nakupuješ produkty partnerských firiem, s ktorými
          zakladateľ uzavrel dohodu. Na tvoju žiadosť Edie chatt ako
          sprostredkovateľ zaplatí cenu priamo na účet firmy — peniaze
          nejdú na tvoj bankový účet — a firma ti tovar doručí.
          Zakladateľ si z každého predaja ponechá percentá podľa dohody
          s danou firmou; výška percent je uvedená pri firme a celý
          rozpis (cena, suma pre firmu a podiel zakladateľa) vidíš vždy
          pred potvrdením objednávky. V skúšobnej prevádzke sú aj tieto
          platby len simulované záznamy podľa bodu 5.
        </p>
        <p>
          Obchod — dodanie a vrátenie tovaru: tovar z Obchodu dodáva
          partnerská firma, nie prevádzkovateľ; dodacia lehota a cena
          dopravy sú uvedené pri každom produkte a vidíš ich pred
          potvrdením objednávky. Dodanie potvrdzuješ v aplikácii ty
          sám po prevzatí tovaru. Na tovar z Obchodu sa vzťahuje
          zákonné právo na odstúpenie do 14 dní od prevzatia tovaru
          podľa bodu 10 (okrem zákonných výnimiek, napríklad tovaru
          vyrobeného na mieru alebo hygienicky uzavretého tovaru po
          otvorení); odstúpenie oznámiš prevádzkovateľovi e-mailom
          alebo v aplikácii, tovar vrátiš firme nepoškodený a úplný
          a po jeho prevzatí firmou ti Edie chatt vráti premenené
          mince späť do virtuálneho bankomatu v plnej výške ceny vráteného
          tovaru. Vady tovaru (reklamáciu) rieši firma, ktorá tovar
          dodala, podľa zákona; prevádzkovateľ ti s vybavením pomôže
          a reklamáciu firme postúpi. V skúšobnej prevádzke podľa
          bodu 5 sa žiadny skutočný tovar neobjednáva ani nedodáva —
          objednávky sú len simulované záznamy a tieto pravidlá
          dodania a vrátenia začnú platiť až so skutočnými objednávkami.
        </p>
      </TermsSection>

      <TermsSection title="7. Čo dostane príjemca darčeka">
        <p>
          Príjemca dostane darček ako kartu v chate (pri bankovke
          obrázok vlastnej hracej bankovky Ediechatt) a zároveň sa mu hneď
          automaticky pripíše hodnota darčeka v minciach do jeho
          vlastného virtuálneho bankomatu. Z každého darčeka dostane zakladateľ
          pevný podiel 3,50 € — žiadne percentá. Pri bankovke je to
          jej nominálna
          hodnota v minciach znížená o 3,50 € pre zakladateľa —
          napríklad pri bankovke 10 € sa príjemcovi pripíše 650
          mincí a pri bankovke 500 € sa mu pripíše 49 650 mincí.
          Príjemca neplatí žiadny
          poplatok — ani po pripojení skutočných platieb sa mu
          z pripísanej sumy nestŕha poplatok spracovateľa (Stripe,
          Google Play, PayPal); ten znáša prevádzkovateľ podľa
          bodu 6. Pripísané mince si môže hneď premeniť na peniaze
          a vyplatiť na svoj bankový účet postupom podľa bodu 8, alebo
          ich premeniť na nákupný zostatok v sekcii Obchod podľa
          bodu 6. Mince sa pripisujú len registrovanému používateľovi,
          ktorý má v Edie chatt účet a virtuálny bankomat; darček poslaný
          kontaktu bez účtu zostáva len kartou v chate.
        </p>
      </TermsSection>

      <TermsSection title="8. Výplaty">
        <p>
          Premeniť na peniaze si môže len dospelý používateľ
          s potvrdeným vekom 18+, a len na bankový účet vedený na svoje
          vlastné meno. Kurz je 100 mincí = 1 €, minimálna výplata je
          5 €. Bankomat z výplaty automaticky strhne poplatok za prevod
          1,58 € a poplatok za SMS upozornenie „Ediechatt: váš prevod
          prebehol úspešne na váš účet.“, ktoré ti príde až po
          dokončení prevodu, 0,49 €, spolu 2,07 €. Oba poplatky sa hneď pripíšu
          na firemný účet prevádzkovateľa (zakladateľa) — čistá suma po
          odpočítaní poplatkov je vždy zobrazená pred potvrdením.
        </p>
        <p>
          O výplatu môžeš požiadať každý deň v rámci bezpečnostných
          limitov podľa bodu 15, ale pripísanie peňazí na tvoj bankový
          účet môže trvať niekoľko pracovných dní. Prevod do 5 minút
          ani pripísanie v ten istý deň sa nesľubuje a nezaručuje:
          presný čas závisí od licencovaného poskytovateľa platieb
          (napríklad Stripe), od tvojej banky a od overenia totožnosti;
          víkendy, sviatky a dodatočné kontroly ho môžu predĺžiť. To,
          že mince kúpiš cez Google Play alebo cez Stripe, lehotu
          výplaty neskracuje — Google Play výplaty používateľom na
          bankový účet neposiela, výplatu vykonáva licencovaný
          poskytovateľ platieb. SMS upozornenie príde až po dokončení
          prevodu, nie do minúty od požiadania.
        </p>
        <p>
          V skúšobnej prevádzke je výplata len záznam v aplikácii podľa
          bodu 5: záznam má niekoľko pracovných dní stav „spracováva
          sa“ a stav „vyplatená“ neznamená, že peniaze odišli z banky;
          SMS upozornenie sa zobrazí len v aplikácii.
          Prevádzkovateľ môže pred výplatou požiadať o overenie
          totožnosti a veku dokladom (bod 2).
        </p>
      </TermsSection>

      <TermsSection title="9. Hotel — prenájom izieb">
        <p>
          Pre hotelové izby platia aj „Podmienky prenájmu a pravidlá
          hotela“ zobrazené v záložke Hotel, ktoré musí nájomca prijať
          pred zaplatením. Zhrnutie: prenájom stojí 30 € (3 000 mincí)
          na 48 hodín, tajný kód izby sa vygeneruje nový pre každý
          prenájom až po odpočítaní mincí z virtuálneho bankomatu, za prenajatú izbu
          zodpovedá nájomca, správy a darčeky v izbe sa po 24 hodinách
          automaticky mažú a videohovory sa nenahrávajú. Kód izby sa
          nájomcovi ukazuje len prvých 10 minút po zaplatení a potom
          z obrazovky zmizne, ale platí počas celého prenájmu, teda
          celých 48 hodín od zaplatenia, a dá sa použiť opakovane;
          skončením prenájmu kód zaniká. Každý prenajímateľ je na to
          pred zaplatením aj pri vydaní kódu výslovne upozornený
          a pred zaplatením musí upozornenie prečítať a výslovne
          vyjadriť súhlas, že s ním súhlasí — bez tohto súhlasu sa
          prenájom nedá zaplatiť:
          má 10 minút na to, aby si kód zapamätal alebo si ho bezpečne
          zapísal. Ak kód zabudne, nový kód už neobdrží — kód sa
          z bezpečnostných dôvodov znovu nezobrazuje ani nevydáva —
          a ak chce izbu používať ďalej, musí si izbu zaplatiť znova.
          Zaplatené mince za prenájom, ktorého kód prenajímateľ
          zabudol, sa nevracajú. Hosť, ktorý kód zadá, sa do
          izby dostane až po tom, čo jeho žiadosť o vstup nájomca
          prijme.
        </p>
        <p>
          Pri predčasnom ukončení prenájmu nájomcom sa zaplatené mince
          nevracajú. Tým nie je dotknuté zákonné právo na odstúpenie
          podľa bodu 10, ak ešte nezačalo plnenie služby.
        </p>
      </TermsSection>

      <TermsSection title="10. Odstúpenie od zmluvy, reklamácie a riešenie sporov">
        <p>
          Spotrebiteľ má pri zmluve uzavretej na diaľku právo odstúpiť
          bez udania dôvodu do 14 dní podľa §§ 312g a 355 nemeckého
          Občianskeho zákonníka (BGB) a smernice 2011/83/EÚ. Lehota
          začína plynúť dňom uzavretia zmluvy. Odstúpenie stačí
          oznámiť prevádzkovateľovi jednoznačným vyhlásením e-mailom
          na ediechatt@gmail.com alebo priamo v aplikácii; na dodržanie
          lehoty stačí odoslanie oznámenia pred jej uplynutím.
          Pri digitálnom obsahu a službách, ktoré sa začnú plniť hneď
          po zaplatení (pripísanie mincí, odoslanie darčeka,
          sprístupnenie hotelovej izby), používateľ pred potvrdením
          platby výslovne súhlasí so začatím plnenia pred uplynutím
          lehoty a berie na vedomie, že úplným poskytnutím plnenia
          právo na odstúpenie zaniká (§ 356 ods. 5 BGB); pri
          čiastočnom plnení má nárok na vrátenie pomernej časti.
          V skúšobnej prevádzke podľa bodu 5 sa skutočné peniaze
          neplatia, takže nevzniká ani nárok na ich vrátenie.
        </p>
        <p>
          Reklamáciu alebo sťažnosť pošli prevádzkovateľovi e-mailom na{" "}
          <a
            href="mailto:ediechatt@gmail.com"
            className="font-bold text-[var(--accent)] underline"
          >
            ediechatt@gmail.com
          </a>{" "}
          alebo priamo v aplikácii (nájdi Antona Schmida cez „Pridať
          človeka“); prevádzkovateľ ju vybaví bez zbytočného odkladu,
          najneskôr do 30 dní. Podľa § 36 nemeckého zákona
          o riešení spotrebiteľských sporov (VSBG) prevádzkovateľ
          oznamuje, že nie je povinný zúčastniť sa na riešení sporu
          pred spotrebiteľskou zmierovacou komisiou a v skúšobnej
          prevádzke sa na ňom nezúčastňuje; tým nie je dotknuté právo
          spotrebiteľa obrátiť sa na súd. Platforma Európskej komisie na riešenie sporov online
          (ODR) bola 20. júla 2025 zrušená; aktuálny zoznam subjektov
          riešenia spotrebiteľských sporov v členských štátoch EÚ
          nájdeš na stránke Európskej komisie:{" "}
          <a
            href="https://consumer-redress.ec.europa.eu/dispute-resolution-bodies"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-[var(--accent)] underline"
          >
            consumer-redress.ec.europa.eu/dispute-resolution-bodies
          </a>
          .
        </p>
      </TermsSection>

      <TermsSection title="11. Ochrana osobných údajov (GDPR)">
        <p>
          Prevádzkovateľom osobných údajov je Anton Schmid, majiteľ
          Edie chatt, Zur alten Höhle 1, 35325 Mücke, Nemecko (e-mail:{" "}
          <a
            href="mailto:ediechatt@gmail.com"
            className="font-bold text-[var(--accent)] underline"
          >
            ediechatt@gmail.com
          </a>
          , telefón:{" "}
          <a
            href="tel:+491631879282"
            className="font-bold text-[var(--accent)] underline"
          >
            +49 163 1879282
          </a>
          ). Spracúvame len údaje potrebné na prevádzku účtu
          a služieb: meno, e-mail a heslo (uložené len ako zabezpečený
          odtlačok), dátum narodenia, profilovú fotku, ak si ju pridáš,
          údaje osobného profilu podľa bodu 19 (rodinný stav, vzdelanie,
          či máš deti, vek a krajina), správy a darčeky, ktoré odošleš,
          komentáre, lajky a darčeky v live vysielaní a záznamy o dueloch
          podľa bodov 20 a 21, históriu mincí a transakcií,
          záznamy o pokusoch o prihlásenie a bezpečnostné udalosti účtu
          (bod 15), pri nastavení virtuálneho bankomatu a pri výplate
          meno držiteľa účtu, IBAN a názov banky a pri odblokovaní
          bankomatovej karty selfie so skutočnou bankovou kartou —
          selfie sa použije len na toto jednorazové overenie a po ňom
          sa neukladá (bod 18).
        </p>
        <p>
          Upozornenia na hovory (push): len ak ich sám zapneš
          a povolíš v telefóne, uložíme technický odber tvojho
          telefónu na upozornenia (adresu push služby a šifrovacie
          kľúče odberu), aby ti telefón zazvonil pri hovore aj vtedy,
          keď je Ediechatt zatvorený. Upozornenie obsahuje meno
          volajúceho a odosiela sa šifrovane cez push službu tvojho
          telefónu (napríklad Google, Mozilla alebo Apple), ktorá ho
          doručí na telefón. Odber sa vymaže, keď upozornenia
          v nastaveniach vypneš, keď sa na telefóne odhlásiš, alebo
          keď push služba odber zruší. Na nič iné sa nepoužíva.
        </p>
        <p>
          Právne základy: plnenie zmluvy (čl. 6 ods. 1 písm. b) GDPR) —
          účet, chaty, hovory a mince; plnenie právnej povinnosti
          (čl. 6 ods. 1 písm. c) GDPR) — overenie veku 18+ z dátumu
          narodenia a účtovné záznamy; oprávnený záujem (čl. 6 ods. 1
          písm. f) GDPR) — bezpečnosť a prevencia zneužitia vrátane
          nahlásení a blokovaní. Údaje nepredávame a neposkytujeme ich
          na marketingové účely.
        </p>
        <p>
          Ako dlho údaje držíme (lehoty uchovania): údaje účtu (meno,
          e-mail, dátum narodenia, profilová fotka a údaje osobného
          profilu podľa bodu 19) po dobu existencie
          účtu; po zrušení účtu sa vymažú najneskôr do 30 dní od
          zrušenia. Komentáre a lajky v live vysielaní a záznamy o dueloch sa
          uchovávajú spolu so záznamom vysielania na účely bezpečnosti
          a vybavenia nahlásení, najdlhšie 24 mesiacov od skončenia
          vysielania; záznamy o darčekoch v live vysielaní sú účtovnými
          záznamami podľa nasledujúcich viet tohto bodu. Samotné live
          vysielanie ani videohovor Edie chatt nenahráva (bod 20). Správy, fotky a videá, ktoré si ľudia medzi sebou
          posielajú v bežných chatoch a v miestnosti, systém
          automaticky vymaže po 24 hodinách od odoslania; rovnako sa
          po 24 hodinách automaticky mažú správy a darčeky
          v hotelových izbách a videohovory sa nenahrávajú. Kartička
          odoslanej bankovky darčeka zostáva v chate ako viditeľný
          záznam o darčeku a záznamy o minciach a transakciách sa
          uchovávajú podľa nasledujúcej vety.
          Záznamy o transakciách mincí, darčekoch, výplatách
          a objednávkach v Obchode, ktoré sú účtovnými záznamami, sa
          uchovávajú 8 rokov od konca účtovného roka, ktorého sa
          týkajú, ako vyžadujú § 147 nemeckého daňového poriadku (AO)
          a § 257 nemeckého Obchodného zákonníka (HGB). Bezpečnostné
          záznamy účtu (prihlásenia, pokusy o prihlásenie, zmeny
          bankového účtu, operácie zastavené na limite — bod 15) sa
          uchovávajú 12 mesiacov. Nahlásenia a blokovania sa
          uchovávajú po dobu potrebnú na ich vybavenie a na ochranu
          komunity, najdlhšie 24 mesiacov od vybavenia. Dátum
          narodenia sa používa výlučne na overenie veku. Po uplynutí
          lehoty sa údaje vymažú alebo anonymizujú.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            Upozornenie — automatické mazanie po 24 hodinách.
          </strong>{" "}
          Keďže si ľudia medzi sebou píšu a posielajú fotky a videá,
          systém v Edie chatt tieto správy, fotky a videá automaticky
          každých 24 hodín vymaže. Toto upozornenie platí preto, aby
          si človek, ktorému niekto pošle fotku alebo video, mohol
          fotku alebo video včas — do 24 hodín od odoslania —
          stiahnuť do svojej galérie. Po uplynutí 24 hodín je fotka
          alebo video z chatu odstránené a stiahnuť sa už nedá;
          prevádzkovateľ ho nevie obnoviť. Toto upozornenie sa
          človeku v aplikácii zobrazí len raz; potvrdí, že si ho
          prečítal, a hneď po potvrdení z displeja zmizne a už sa
          mu nezobrazí.
        </p>
        <p>
          Tvoje práva: prístup k údajom, ich oprava, vymazanie,
          obmedzenie spracúvania, prenosnosť, námietka proti
          spracúvaniu a odvolanie súhlasu tam, kde je spracúvanie na
          súhlase založené. Uplatníš ich u prevádzkovateľa e-mailom na{" "}
          <a
            href="mailto:ediechatt@gmail.com"
            className="font-bold text-[var(--accent)] underline"
          >
            ediechatt@gmail.com
          </a>{" "}
          alebo priamo v aplikácii. Máš aj právo podať sťažnosť
          dozornému orgánu: Der Hessische Beauftragte für Datenschutz
          und Informationsfreiheit (hesenský poverenec pre ochranu
          osobných údajov), Wiesbaden, Nemecko — prevádzkovateľ má
          sídlo v spolkovej krajine Hesensko — alebo dozornému orgánu
          v štáte tvojho obvyklého pobytu.
        </p>
      </TermsSection>

      <TermsSection title="12. Pravidlá komunity">
        <p>
          Tieto pravidlá komunity sú súčasťou podmienok a platia pre
          všetok obsah a správanie v celej aplikácii — v chatoch,
          videohovoroch a hlasových hovoroch, v miestnosti priateľov,
          v live vysielaní a dueloch vrátane komentárov a okienka,
          v hotelových izbách, v profile (meno, profilová fotka
          a údaje osobného profilu podľa bodu 19)
          aj v darčekoch.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.1 Zakázaný obsah a správanie.
          </strong>{" "}
          Zakázané je najmä:
        </p>
        <p>
          • Nenávistné prejavy — obsah, ktorý útočí na osobu alebo
          skupinu, ponižuje ju alebo proti nej podnecuje nenávisť či
          násilie pre jej rasu, farbu pleti, národnosť, etnický pôvod,
          náboženstvo alebo vieru, pohlavie, sexuálnu orientáciu,
          rodovú identitu, zdravotné postihnutie, vek alebo inú
          zákonom chránenú vlastnosť.
        </p>
        <p>
          • Diskriminácia — vylučovanie, ponižovanie alebo
          znevýhodňovanie osôb z dôvodov uvedených pri nenávistných
          prejavoch, vrátane odmietania komunikácie alebo služieb
          v aplikácii len z takéhoto dôvodu.
        </p>
        <p>
          • Sexuálny obsah — pornografický alebo sexuálne explicitný
          obsah, sexuálne návrhy voči osobe, ktorá o ne nestojí,
          a akýkoľvek sexuálny obsah v miestnosti, v hotelových
          izbách a v profile.
        </p>
        <p>
          • Násilný obsah — zobrazenie alebo oslavovanie násilia,
          týrania alebo mučenia, vyhrážanie sa násilím alebo
          ublížením, a návody na výrobu zbraní alebo na násilné činy.
        </p>
        <p>
          • Obsah ohrozujúci deti — akýkoľvek obsah, ktorý deti
          sexualizuje, zneužíva alebo ohrozuje, vrátane pokusov
          o nadviazanie kontaktu s maloletou osobou. Takýto obsah
          prevádzkovateľ bezodkladne odstraňuje, účet ruší a oznamuje
          orgánom činným v trestnom konaní. Edie chatt je len pre
          dospelých (bod 1) — prítomnosť maloletej osoby v aplikácii
          je sama osebe zakázaná.
        </p>
        <p>
          • Sebapoškodzovanie — obsah, ktorý povzbudzuje, oslavuje
          alebo dáva návod na sebapoškodzovanie alebo samovraždu.
          Obsah, v ktorom osoba hovorí o vlastných ťažkostiach bez
          povzbudzovania iných, nie je zakázaný; prevádzkovateľ môže
          takej osobe poslať kontakty na odbornú pomoc.
        </p>
        <p>
          • Nezákonný obsah — obsah, ktorého zverejnenie alebo šírenie
          porušuje zákon, vrátane ponúk drog a iných zakázaných látok,
          nelegálnych zbraní, návodov na trestnú činnosť a obchodovania
          s ľuďmi.
        </p>
        <p>
          • Alkohol, drogy a návykové látky — alkohol je v Edie chatt
          zakázaný: zakázané je piť alkohol, ukazovať alkohol alebo
          jeho konzumáciu vo videohovore, v miestnosti, v hotelovej
          izbe aj v profile a alkohol akokoľvek ponúkať, predávať
          alebo propagovať. Zakázané sú aj drogy a všetky ostatné
          návykové látky: ich užívanie alebo ukazovanie vo
          videohovore, v miestnosti, v hotelovej izbe aj v profile,
          a rovnako ich ponúkanie, predávanie, sprostredkovanie
          a propagovanie. Zakázané je aj navádzanie iných na pitie
          alkoholu alebo užívanie drog a návykových látok.
        </p>
        <p>
          • Fajčenie — fajčiť vo videocháte (vo videohovore,
          v miestnosti a v hotelovej izbe) smú len dospelí ľudia od
          18 rokov; Edie chatt je celý len pre dospelých (bod 1),
          takže fajčenie maloletej osoby je zakázané vždy. Fajčenie
          sa nesmie propagovať ani ponúkať iným a tabakové výrobky
          vrátane elektronických cigariet sa v aplikácii nesmú
          predávať ani reklamovať.
        </p>
        <p>
          • Podvody — podvodné ponuky a súťaže, vydávanie falošných
          sľubov zárobku, phishing (vylákanie hesla, údajov karty alebo
          iných prístupových údajov), žiadanie peňazí pod falošnou
          zámienkou a iná podvodná činnosť. Prevádzkovateľ ani Edie
          chatt nikdy nepýtajú heslo (bod 15).
        </p>
        <p>
          • Vydávanie sa za iného — vydávanie sa za inú skutočnú
          osobu, za prevádzkovateľa, zamestnanca alebo podporu Edie
          chatt, alebo používanie cudzieho mena či cudzej fotky tak,
          aby to iných uviedlo do omylu, kto si.
        </p>
        <p>
          • Zverejňovanie cudzích údajov — zverejnenie alebo poslanie
          osobných údajov inej osoby bez jej súhlasu, napríklad jej
          adresy, telefónneho čísla, e-mailu, IBAN, čísla dokladu,
          hesla alebo súkromných správ a fotiek.
        </p>
        <p>
          • Porušovanie práv iných — obsah, ku ktorému nemáš práva
          (autorské práva, ochranné známky, právo na ochranu
          osobnosti a súkromia), a obsah, ktorý porušuje práva iných
          osôb akýmkoľvek iným spôsobom.
        </p>
        <p>
          • Spam a obťažovanie — nevyžiadané hromadné správy, opakované
          nechcené kontaktovanie, obťažovanie, prenasledovanie
          (stalking) a kontaktovanie osoby, ktorá ťa zablokovala,
          z iného účtu.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.2 Pravidlá pre chaty.
          </strong>{" "}
          V chatoch píš len obsah, ktorý by si povedal aj osobne.
          Zakázané je posielať zakázaný obsah podľa bodu 12.1, reťazové
          správy a spam, nevyžiadanú reklamu a odkazy na podvodné
          stránky. Rešpektuj blokovanie: ak ťa niekto zablokuje, nesmieš
          ho kontaktovať z iného účtu ani cez iného používateľa.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.3 Pravidlá pre videohovory a hlasové hovory.
          </strong>{" "}
          Počas hovoru platia rovnaké zákazy ako v chatoch; zakázaný je
          najmä sexuálny alebo násilný obsah namierený voči účastníkom
          hovoru a akékoľvek správanie, s ktorým účastníci nesúhlasia.
          Vo videohovore je zakázaný alkohol a zakázané sú drogy
          a všetky ostatné návykové látky — nesmú sa počas hovoru
          konzumovať, ukazovať ani ponúkať ostatným účastníkom.
          Fajčiť vo videocháte smú len dospelí ľudia od 18 rokov
          a fajčenie sa nesmie propagovať. Je zakázané nahrávať hovor, zhotovovať z neho zvukový alebo
          obrazový záznam, snímku obrazovky alebo fotografiu bez
          výslovného súhlasu všetkých účastníkov hovoru; taký záznam
          sa nesmie ani ďalej šíriť. Edie chatt hovory sám nenahráva.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.4 Pravidlá pre miestnosť priateľov, live vysielanie,
            duely a hotel.
          </strong>{" "}
          V jedinej miestnosti priateľov, v live vysielaní a v dueloch
          platia pravidlá komunity v celom rozsahu vrátane zákazov
          alkoholu, drog a návykových látok a pravidiel o fajčení len
          pre dospelých podľa bodu 12.1; to isté platí pre komentáre
          divákov a pre hosťa v okienku live vysielania. Nikto nesmie
          nikoho nútiť do live vysielania ani do duelu, vydierať ho
          darčekmi alebo mu sľubovať výhru, peniaze či inú odmenu za
          darček v live vysielaní alebo v dueli. Zakázané je aj
          nahrávať live vysielanie alebo z neho zhotovovať snímku
          obrazovky bez výslovného súhlasu oboch vysielajúcich osôb
          a hosťa v okienku, ak v ňom je. Pre hotelové izby platia aj
          „Podmienky prenájmu a pravidlá hotela“ (bod 9): za prenajatú
          izbu a za to, čo sa v nej deje, zodpovedá nájomca; do izby
          smie pozvať len dospelé osoby a kód izby smie dať len im.
          Zakázaný obsah v miestnosti alebo v hotelovej izbe môže
          prevádzkovateľ odstrániť a miestnosť alebo prenájom
          predčasne ukončiť bez vrátenia mincí.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.5 Darčeky.
          </strong>{" "}
          V galérii darčekov sú len vlastné hracie bankovky Edie
          chatt a lev Ediechatt; iné darčeky — vrátane vlastných
          foto a video darčekov — sa neponúkajú a nedajú sa poslať.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.6 Nahlasovanie a jeho vybavenie.
          </strong>{" "}
          Každý používateľ môže kontakt alebo obsah nahlásiť alebo
          kontakt zablokovať priamo v konverzácii; nahlásenie je voči
          nahlásenej osobe anonymné. Prevádzkovateľ každé nahlásenie
          posúdi a vybaví bez zbytočného odkladu, najneskôr do 7 dní
          od jeho prijatia; nahlásenia obsahu ohrozujúceho deti alebo
          bezprostredného nebezpečenstva vybavuje prednostne
          a bezodkladne. O výsledku vybavenia nahlásenia prevádzkovateľ
          nahlasujúceho informuje v aplikácii alebo e-mailom, ak je to
          možné.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.7 Sankcie — varovanie, ban na dva týždne a trvalé
          odstránenie účtu.
          </strong>{" "}
          Pri prvom porušení pravidiel komunity alebo týchto
          podmienok bude len varovanie. Pri opakovaných
          porušeniach bude okamžitý ban na dva týždne: účet sa na
          14 dní zablokuje a počas banu sa používateľ nemôže
          prihlásiť ani používať funkcie Edie chatt, okrem premeny
          a výberu mincí cez bankomat podľa tohto bodu. Zakázaný
          obsah
          môže prevádzkovateľ zároveň odstrániť. Pri závažnejších
          porušeniach bude účet zablokovaný a odstránený natrvalo —
          najmä pri obsahu ohrozujúcom deti, podvode, vyhrážaní sa
          násilím, závažnom porušení zákona alebo opakovanom
          porušovaní pravidiel po predchádzajúcom bane;
          v takýchto prípadoch môže prevádzkovateľ účet zablokovať
          a odstrániť natrvalo aj okamžite, bez predchádzajúceho
          varovania alebo banu na dva týždne. Edie chatt
          neplánuje nikoho zablokovaním účtu obrať o jeho mince.
          Preto každý, kto bude zablokovaný a bude mať v bankomate
          mince, bude mať 14 dní odo dňa zablokovania účtu na to,
          aby si mohol cez bankomat mince premeniť a vybrať;
          prevádzkovateľ mu na tento účel umožní len premenu
          a výber mincí cez bankomat, ostatné funkcie účtu
          zostávajú zablokované. Ak si mince do 14 dní po
          zablokovaní účtu nevyberie, mince prepadnú v prospech
          Edie chatt a nárok na ne aj na nákupný zostatok na účte
          zaniká. V skúšobnej prevádzke (bod 5)
          mince nemajú skutočnú peňažnú hodnotu.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            12.8 Odvolanie.
          </strong>{" "}
          Proti sankcii podľa bodu 12.7 sa môžeš odvolať e-mailom na{" "}
          <a
            href="mailto:ediechatt@gmail.com"
            className="font-bold text-[var(--accent)] underline"
          >
            ediechatt@gmail.com
          </a>{" "}
          do 14 dní od jej oznámenia. Prevádzkovateľ odvolanie preskúma
          a rozhodne o ňom do 14 dní od doručenia; ak bola sankcia
          uložená nesprávne, zruší ju a obmedzené funkcie alebo účet
          obnoví.
        </p>
      </TermsSection>

      <TermsSection title="13. Zodpovednosť a rozhodné právo">
        <p>
          Tieto podmienky a všetky zmluvy uzavreté cez Edie chatt sa
          riadia právom Spolkovej republiky Nemecko, pretože
          prevádzkovateľ má sídlo v Nemecku. Tým nie sú dotknuté
          kogentné práva spotrebiteľa podľa práva Európskej únie
          a štátu jeho obvyklého pobytu — spotrebiteľ sa na ne môže
          odvolávať vždy a môže prevádzkovateľa žalovať aj pred súdom
          svojho obvyklého pobytu. Nič v týchto podmienkach
          neobmedzuje zodpovednosť prevádzkovateľa, ktorú podľa zákona
          nemožno obmedziť. V skúšobnej prevádzke (bod 5) prevádzkovateľ
          nezodpovedá za peňažnú hodnotu mincí, pretože mince žiadnu
          skutočnú peňažnú hodnotu nemajú.
        </p>
      </TermsSection>

      <TermsSection title="14. Zmeny podmienok">
        <p>
          Prevádzkovateľ môže tieto podmienky zmeniť, najmä ak sa zmení
          zákon. Nová verzia platí až po tom, čo ju používateľ v aplikácii
          uvidí a prijme; dovtedy sa účet správa ako účet bez potvrdeného
          súhlasu (bod 2).
        </p>
      </TermsSection>

      <TermsSection title="15. Ochrana proti podvodom a bezpečnosť účtu">
        <p>
          Heslo sa ukladá len ako zabezpečený odtlačok (hash so soľou),
          nikdy nie v čitateľnej podobe. Pri registrácii musí mať heslo
          aspoň 8 znakov a obsahovať písmená aj číslice. Po 5
          neúspešných pokusoch o prihlásenie v priebehu 15 minút sa
          prihlásenie na účet z bezpečnostných dôvodov na 15 minút
          zamkne; úspešné prihlásenie počítadlo neúspešných pokusov
          vynuluje.
        </p>
        <p>
          Proti zneužitiu účtu platia denné bezpečnostné limity
          (posledných 24 hodín): nákup mincí najviac 5 000 €, odoslané
          darčeky najviac 10 000 € v minciach, premena mincí na nákupný
          zostatok najviac 10 000 € a výplaty najviac 3, pričom medzi
          dvoma výplatami musí byť prestávka aspoň 10 minút. Operáciu
          nad limit server odmietne a pokus sa zaznamená. Proti spamu
          platí limit 60 správ za minútu z jedného účtu.
        </p>
        <p>
          Prihlásenia a neúspešné pokusy o prihlásenie, uloženie
          a zmena bankového účtu, výplaty a operácie zastavené na limite
          sa zapisujú do bezpečnostného záznamu účtu, ktorý si
          používateľ môže kedykoľvek pozrieť v sekcii Bezpečnosť; tam
          si tiež môže jedným tlačidlom odhlásiť všetky ostatné
          zariadenia. Spracúvanie týchto záznamov je oprávneným záujmom
          prevádzkovateľa podľa bodu 11 (bezpečnosť a prevencia
          zneužitia).
        </p>
        <p>
          Kontakt, ktorého nahlásia aspoň 3 rôzni používatelia, sa
          automaticky označí prevádzkovateľovi na kontrolu; pri porušení
          pravidiel môže prevádzkovateľ postupovať podľa bodu 12.
          Výplata je možná len na bankový účet vedený na meno samotného
          používateľa a IBAN sa pri uložení kontroluje formátom
          a kontrolným súčtom (bod 8).
        </p>
        <p>
          Používateľ je povinný chrániť svoje heslo a prístup k svojmu
          účtu a nesmie ich poskytnúť inej osobe. Prevádzkovateľ ani
          Edie chatt nikdy nepýtajú heslo v chate, e-mailom ani
          telefonicky — kto heslo pýta, je podvodník; taký kontakt
          nahlás a zablokuj priamo v konverzácii. Podozrenie na zneužitie
          účtu môže používateľ oznámiť prevádzkovateľovi kontaktmi
          uvedenými na začiatku týchto podmienok.
        </p>
      </TermsSection>

      <TermsSection title="16. Zrušenie účtu, export a výmaz údajov">
        <p>
          Účet si môžeš kedykoľvek zrušiť. Žiadosť o zrušenie účtu
          pošli e-mailom z adresy, ktorou si sa registroval, na{" "}
          <a
            href="mailto:ediechatt@gmail.com"
            className="font-bold text-[var(--accent)] underline"
          >
            ediechatt@gmail.com
          </a>{" "}
          alebo priamo v aplikácii správou prevádzkovateľovi (nájdi
          Antona Schmida cez „Pridať človeka“). Prevádzkovateľ môže
          pred zrušením overiť, že žiadosť pochádza od majiteľa účtu,
          a zrušenie ti potvrdí. Účet a prístup k nemu sa zrušia
          bez zbytočného odkladu, najneskôr do 30 dní od potvrdenia
          žiadosti.
        </p>
        <p>
          Pred zrušením alebo kedykoľvek počas existencie účtu si
          môžeš vyžiadať export (kópiu) svojich údajov — právo na
          prenosnosť podľa bodu 11. Export obsahuje údaje tvojho účtu
          a tvoje transakcie mincí, darčekov a výplat v štruktúrovanom,
          bežne používanom formáte; prevádzkovateľ ho poskytne
          najneskôr do 30 dní od žiadosti. Správy, fotky a videá,
          ktoré si poslal iným používateľom, systém automaticky
          vymaže po 24 hodinách od odoslania (bod 11), takže
          v konverzáciách príjemcov nezostávajú; fotku alebo video,
          ktoré si príjemca do 24 hodín stiahol do svojej galérie,
          má uložené vo vlastnom telefóne.
        </p>
        <p>
          Po zrušení účtu sa tvoje osobné údaje vymažú podľa lehôt
          v bode 11, okrem údajov, ktoré musí prevádzkovateľ uchovať
          zo zákona (najmä účtovné záznamy 8 rokov podľa bodu 11).
          Zrušením účtu zanikajú mince a nákupný zostatok na účte
          bez náhrady; výnimkou je zablokovanie účtu pre porušenie
          pravidiel podľa bodu 12.7 — vtedy si každý zablokovaný
          človek môže mince cez bankomat premeniť a vybrať do
          14 dní po zablokovaní účtu a ak ich do 14 dní nevyberie,
          mince prepadnú v prospech
          Edie chatt. V skúšobnej prevádzke (bod 5) mince nemajú
          skutočnú peňažnú hodnotu. Účet môže zrušiť aj
          prevádzkovateľ — pri porušení podmienok podľa bodu 12.7
          alebo pri účte, ktorý sa dlhodobo nepoužíva, po
          predchádzajúcom upozornení e-mailom.
        </p>
      </TermsSection>

      <TermsSection title="17. Licencia na obsah, ktorý nahráš">
        <p>
          Obsah, ktorý do Edie chatt nahráš alebo v ňom vytvoríš —
          profilová fotka, správy a ďalší obsah — zostáva tvoj. Nahraním udeľuješ
          prevádzkovateľovi nevýhradnú, bezodplatnú a celosvetovú
          licenciu tento obsah ukladať, zobrazovať, prenášať
          a technicky spracúvať (napríklad zmenšiť fotku alebo prehrať
          video) v rozsahu potrebnom na prevádzku aplikácie
          a doručenie obsahu tým, ktorým ho posielaš. Prevádzkovateľ
          tvoj obsah nepredáva a nepoužíva ho na reklamu bez tvojho
          súhlasu.
        </p>
        <p>
          Licencia zaniká vymazaním obsahu alebo zrušením účtu,
          okrem: kópií v zálohách, ktoré sa vymažú v bežnom cykle
          zálohovania, najviac do 90 dní; a záznamov, ktoré zákon
          vyžaduje uchovať podľa bodu 11. Správy, fotky a videá
          odoslané iným používateľom systém automaticky vymaže po
          24 hodinách od odoslania (bod 11); kópia, ktorú si príjemca
          v tejto lehote stiahol do svojej galérie, zostáva
          v jeho telefóne. Nahraním potvrdzuješ, že k obsahu máš práva a že
          osoby, ktoré obsah zobrazuje, s jeho použitím súhlasia
          (body 12.1 a 12.5).
        </p>
      </TermsSection>

      <TermsSection title="18. Virtuálny bankomat Ediechatt — vlastnícke právo a dobrovoľné používanie">
        <p>
          Virtuálny bankomat Ediechatt nahrádza doterajšiu peňaženku:
          všetky platby, výbery, nákupy a premeny mincí v Edie chatt
          sa vykonávajú cez virtuálny bankomat: darčeky, izby
          v hoteli aj nákupy sa platia mincami, ktoré si používateľ
          najprv zakúpi v bankomate, a tlačidlo Bankomat sa nachádza
          hneď vedľa každého darčeka. Bankomat je zároveň ako malé
          tlačidlo viditeľný v každej sekcii aplikácie; po ťuknutí
          naň sa bankomat zväčší na celú obrazovku telefónu a po
          ukončení sa znova zmenší a vráti späť na svoje miesto.
          Po ťuknutí sa bankomat
          otvorí na celú obrazovku telefónu, má vlastné logo
          Ediechatt, obrazovku a tlačidlá skutočného bankomatu
          a funkcie Zostatok, Výber, Nákup, Prevod a Príjem. Bankomat
          sa otvára vlastným 4-miestnym PIN kódom používateľa; poplatky
          podľa bodov 6 a 8 (3,50 € zakladateľovi z každého darčeka,
          1,58 € za prevod výplaty, 0,49 € za SMS upozornenie
          a 10 mincí automaticky pri každej transakcii v bankomate)
          bankomat strháva a pripisuje zakladateľovi automaticky.
          Stav účtu je zadarmo; vytlačený výpis účtu na dobrovoľné
          požiadanie stojí 100 virtuálnych mincí zakladateľovi.
          Papierový výpis vyjde zo slotu výberu peňazí, aby ho
          používateľ videl, a presunie sa ako správa do jeho
          súkromného chatu Ediechatt Bankomat, kde si ho môže
          stiahnuť a uložiť, alebo vymazať. V skúšobnej prevádzke
          podľa bodu 5 sú aj operácie bankomatu len simulované
          záznamy v aplikácii.
        </p>
        <p>
          Darčekové balíčky: mince sa do bankomatu iného človeka
          posielajú len ako darčekové balíčky — krásne zabalené
          malé krabičky — nie ako voľná suma a nie ako darček
          z galérie. Krabička č. 1 obsahuje 2 000 virtuálnych
          mincí a stojí 3 000 mincí, č. 2 obsahuje 5 000 mincí
          a stojí 6 500 mincí, č. 3 obsahuje 10 000 mincí a stojí
          12 500 mincí, č. 4 obsahuje 20 000 mincí a stojí
          25 000 mincí, č. 5 obsahuje 50 000 mincí a stojí
          60 000 mincí a č. 6 obsahuje 100 000 mincí a stojí
          120 000 mincí. Odosielateľ zaplatí cenu krabičky zo
          svojho bankomatu a príjemcovi sa obsah krabičky pripíše
          do jeho bankomatu hneď; rozdiel medzi cenou a obsahom
          krabičky si zakladateľ stiahne a pripíše sa na jeho
          firemný účet: z balíčka č. 1 je to 1 000 mincí, č. 2
          1 500 mincí, č. 3 2 500 mincí, č. 4 5 000 mincí, č. 5
          10 000 mincí a č. 6 20 000 mincí. Pri odoslaní balíčka platí aj poplatok
          10 mincí za transakciu v bankomate podľa bodu 6.
        </p>
        <p>
          Bankomatová karta a PIN kód: každý registrovaný používateľ
          má vlastnú bankomatovú kartu Ediechatt so svojím menom,
          ktorá je v bankomate na viditeľnom mieste; po ťuknutí na
          kartu sa karta zasunie do bankomatu a bankomat si hneď
          vypýta používateľov 4-miestny PIN kód. PIN kód si
          používateľ môže v bankomate kedykoľvek zmeniť po zadaní
          doterajšieho PIN kódu. Ak používateľ zadá 3-krát po sebe
          nesprávny PIN kód, bankomat kartu zablokuje. Zablokovanú
          kartu systém bankomatu sám odblokuje až po overení čísla
          účtu (IBAN), ktoré používateľ zadal pri vytvorení účtu
          v bankomate, a selfie, na ktorom používateľ ukáže svoju
          skutočnú bankovú kartu do fotoaparátu; selfie sa použije
          len na toto overenie a neukladá sa. Po úspešnom overení
          bankomat účet znova povolí.
        </p>
        <p>
          Vlastnícke právo: zakladateľ Edie chatt (Anton Schmid) si
          vyhradzuje vlastnícke právo k virtuálnemu bankomatu
          Ediechatt — k jeho názvu, logu, vzhľadu, tlačidlám
          a funkciám. Nikto bez jeho predchádzajúceho písomného
          súhlasu nemôže virtuálny bankomat Ediechatt kopírovať,
          napodobňovať ani nijako inak používať, a to ani jeho časť.
          Používanie bankomatu v aplikácii Edie chatt nedáva
          používateľovi žiadne vlastnícke ani licenčné právo
          k bankomatu.
        </p>
        <p>
          Dobrovoľné používanie: každý registrovaný používateľ sa
          sám dobrovoľne rozhodne, či služby virtuálneho bankomatu
          bude využívať, alebo nie. Ak áno, vyjadruje tým súhlas
          s používaním všetkých podmienok o používaní virtuálneho
          bankomatu vrátane tohto bodu 18; súhlas sa zaznamená
          v aplikácii a bez neho bankomat žiadnu operáciu nevykoná.
          Kto bankomat používať nechce, jednoducho ho nepoužíva —
          ostatné časti Edie chatt (chaty, hovory, miestnosti) môže
          používať ďalej, no platby, výbery, nákupy a premeny mincí
          bez bankomatu vykonať nemôže. Rozhodnutie môže používateľ
          kedykoľvek zmeniť otvorením bankomatu a vyjadrením súhlasu.
        </p>
        <p>
          <strong className="text-[var(--text)]">
            Plánovaná samostatná aplikácia Bankomatu.
          </strong>{" "}
          Prevádzkovateľ plánuje v budúcnosti virtuálny bankomat —
          peňaženku v podobe bankomatu — oddeliť od Edie chatt
          a umožniť ľuďom stiahnuť si ho ako samostatnú aplikáciu
          zvlášť do telefónu. V samostatnej aplikácii Bankomatu si
          budú môcť kedykoľvek v telefóne kontrolovať stav svojich
          virtuálnych mincí a robiť prevody a ďalšie úkony
          bankomatu, napríklad pozrieť si zostatok a príjem, kúpiť
          mince alebo požiadať o výber, a to v rozsahu a za
          podmienok podľa týchto podmienok vrátane bodu 5
          o simulovaných platbách v skúšobnej prevádzke. Ide len
          o plán do budúcnosti: samostatná aplikácia Bankomatu
          zatiaľ nie je k dispozícii a jej vydanie ani dátum sa
          týmto nesľubuje. Keď bude k dispozícii, prevádzkovateľ to
          oznámi v Edie chatt a každý si ju bude môcť stiahnuť
          dobrovoľne.
        </p>
      </TermsSection>

      <TermsSection title="19. Osobný profil a jedna miestnosť priateľov">
        <p>
          V Edie chatt existuje len jedna miestnosť — miestnosť
          priateľov, podobne ako v Messengeri. Žiadne ďalšie miestnosti
          sa nevytvárajú a funkcia „Vytvoriť miestnosť“ v aplikácii nie
          je. Hneď po registrácii a potvrdení veku 18+ podľa bodov 1
          a 2 si každý človek najprv nastaví vlastný osobný profil
          a až po jeho uložení automaticky vstúpi do miestnosti
          priateľov. Kým profil nevyplní, miestnosť priateľov ani
          ostatné časti aplikácie po registrácii používať nemôže;
          rovnako si profil dodatočne vyplnia aj účty vytvorené pred
          zavedením osobného profilu.
        </p>
        <p>
          Osobný profil obsahuje tieto údaje: rodinný stav (slobodný/
          slobodná, ženatý/vydatá, vdovec/vdova, rozvedený/rozvedená
          alebo vo vzťahu), vzdelanie (základné, stredoškolské,
          odborné/učňovské, vysokoškolské alebo iné), či máš deti
          alebo nemáš deti, vek a krajinu. Vek v profile musí byť od
          18 do 120 rokov a musí byť pravdivý; vek 18+ sa aj naďalej
          overuje z dátumu narodenia podľa bodu 2 a údaj o veku
          v profile toto overenie nenahrádza. Všetky údaje profilu
          musia byť pravdivé a aktuálne; môžeš ich kedykoľvek zmeniť
          vo svojom profile. Uvedenie nepravdivých údajov v profile je
          porušením týchto podmienok a platí preň bod 12.7.
        </p>
        <p>
          Údaje osobného profilu sa zobrazujú ostatným používateľom
          vedľa tvojho mena — pri vyhľadávaní ľudí, v žiadostiach
          o priateľstvo, v miestnosti priateľov, v profile a pri live
          vysielaní podľa bodu 20 — aby si ľudia vedeli nájsť
          priateľov a rozhodnúť sa, koho si pridajú. Ak máš účet
          nastavený ako súkromný, vo vyhľadávaní a v zozname ľudí ťa
          nájdu len tvoji priatelia a ľudia, s ktorými už máš
          rozbehnutú žiadosť o priateľstvo, a cudzia osoba ti žiadosť
          o priateľstvo poslať nemôže. Spracúvanie údajov profilu
          a lehoty ich uchovania upravuje bod 11.
        </p>
        <p>
          Po vyplnení profilu môžeš v miestnosti priateľov hľadať
          ľudí, pridávať si priateľov a posielať im žiadosti
          o priateľstvo. Priateľom sa človek stane až po prijatí
          žiadosti druhou stranou; bez jej súhlasu sa nikto nikomu do
          priateľov nepridá. V miestnosti priateľov vidíš, kto z tvojich
          priateľov je práve online, a môžeš s nimi chatovať
          a videovolať si. Z miestnosti priateľov sa tiež pozerajú
          live vysielania podľa bodu 20.
        </p>
      </TermsSection>

      <TermsSection title="20. Live vysielanie — prepnutie videohovoru na live">
        <p>
          Dvaja ľudia, ktorí si spolu volajú súkromný videohovor, sa
          môžu počas hovoru dohodnúť a prepnúť svoj videohovor na live
          vysielanie. Ten, kto volal ako prvý, pošle druhému žiadosť
          o súhlas s prepnutím na live; žiadosť sa druhému zobrazí
          a live vysielanie sa smie zapnúť až po tom, čo ju druhý
          výslovne potvrdí. Bez súhlasu oboch sa nikto na live
          vysielanie prepnúť nesmie a nikto nemôže druhého človeka
          dostať do live vysielania sám. Ak druhý žiadosť odmietne
          alebo na ňu do 2 minút neodpovie, videohovor zostáva
          súkromný len medzi nimi dvoma; rovnako po 2 minútach zaniká
          aj potvrdený súhlas, ktorý volajúci nepoužije.
        </p>
        <p>
          Po prepnutí na live sa celé profily oboch ľudí prenesú do
          live vysielania aj s chatovaním (komentármi) a sekciou
          darčeky. Ostatní prihlásení používatelia ich môžu
          v miestnosti priateľov sledovať, písať im komentáre,
          posielať im lajky a bankovkové darčeky a pripojiť sa do okienka ako
          hosť, ktorého obraz z kamery potom vidia obaja vysielajúci
          aj všetci diváci. Ľudia, ktorí práve nevysielajú, môžu
          prstom po obrazovke listovať medzi live vysielaniami
          a pozerať, kto práve vysiela naživo. Ak má vysielajúci účet
          nastavený ako súkromný, jeho live vysielanie sa zobrazuje
          len jeho priateľom; zablokovaní ľudia si navzájom live
          vysielanie nevidia.
        </p>
        <p>
          Obrazovky oboch vysielajúcich stoja vedľa seba len
          v hornej polovici obrazovky telefónu; v druhej polovici
          pod ich obrazovkami ľudia píšu komentáre a posielajú
          lajky srdcom. Komentáre sa posúvajú sami: nový komentár
          sa ukáže dole a staršie sa samy posunú nahor, bez
          posúvania prstom. Lajky sú zadarmo, nie sú to peniaze ani
          mince, nikomu sa za ne nič nepripisuje a ich počet vidia
          obaja vysielajúci aj všetci diváci.
        </p>
        <p>
          Počas live vysielania sa obaja môžu kedykoľvek prepnúť
          naspäť do súkromného videohovoru; live vysielanie sa tým
          skončí a videohovor pokračuje len medzi nimi dvoma. Live
          vysielanie sa skončí aj ukončením videohovoru. Edie chatt
          live vysielanie ani videohovor nenahráva; nahrávanie alebo
          snímka obrazovky bez výslovného súhlasu oboch vysielajúcich
          a prípadného hosťa v okienku je zakázané podľa bodu 12.4.
          Pre live vysielanie, komentáre, lajky aj okienko platia pravidlá
          komunity podľa bodu 12 v celom rozsahu, vrátane zákazu
          alkoholu, drog a všetkých návykových látok a fajčenia len
          pre dospelých od 18 rokov; pri porušení môže
          prevádzkovateľ live vysielanie ukončiť a postupovať podľa
          bodu 12.7.
        </p>
        <p>
          Darčeky v live vysielaní sú len vlastné hracie bankovky
          Edie chatt a lev Ediechatt a platia pre ne rovnaké ceny a poplatky ako
          v galérii darčekov podľa bodov 6 a 7: bankovka stojí presne
          svoju nominálnu hodnotu v minciach, z každého darčeka
          dostane zakladateľ pevný podiel 3,50 € a zvyšok hodnoty
          v minciach sa hneď pripíše tomu z vysielajúcich, komu bol
          darček poslaný — okrem darčekov počas duelu podľa bodu
          21, ktorých mince sa presunú do bankomatu až po skončení
          duelu. To, čo vysielajúci za darček v live
          vysielaní dostane, sa volá brilianty: brilianty sú vlastné
          virtuálne mince Edie chatt, 1 briliant = 1 pripísaná minca
          (0,01 €) — napríklad za bankovku 10 € dostane vysielajúci
          650 briliantov. Brilianty sa pripisujú do virtuálneho
          bankomatu ako mince a platia pre ne rovnaké pravidlá
          premeny a výplaty ako pre mince podľa bodov 6 až 8.
          Poslanie darčeka je dobrovoľné, darček sa po
          odoslaní nedá vziať späť a v skúšobnej prevádzke sú aj
          darčeky v live vysielaní len simulované záznamy podľa
          bodu 5.
        </p>
      </TermsSection>

      <TermsSection title="21. Duely v live vysielaní">
        <p>
          Počas live vysielania si dvaja vysielajúci môžu zapnúť duel
          (súboj). Tým sa duely v Edie chatt odlišujú od ostatných:
          časový limit duelu si ľudia sami dohodnú medzi sebou a na
          výber majú štyri časové limity — 5-minútový, 10-minútový,
          15-minútový a 20-minútový. Duel môže navrhnúť ktorýkoľvek
          z dvoch vysielajúcich, nielen ten, kto prvý volal. Jeden
          z vysielajúcich navrhne
          limit a druhý návrh prijme alebo odmietne; duel sa začne
          až po prijatí návrhu a časomiera dohodnutého času potom
          beží úplne hore na obrazovke z oboch strán — obe strany
          sa k sebe približujú a stretnú sa v strede, keď čas
          vyprší — kde ju vidia obaja vysielajúci aj všetci
          diváci. Hneď ako sa duel zapne,
          systém sám upozorní priateľov oboch vysielajúcich
          notifikáciou na telefóne, že práve vysielajú duel (ak
          majú notifikácie povolené), aby mohli prísť pozerať,
          písať komentáre a posielať darčeky. Návrh, na ktorý druhý
          do 2 minút neodpovie, zaniká a obaja sa môžu dohodnúť na
          inom limite. Bez súhlasu oboch sa duel zapnúť nesmie
          a nikto nesmie nikoho do duelu nútiť.
        </p>
        <p>
          Kým duel beží, obrazovky oboch ľudí stoja vedľa seba
          len v hornej polovici obrazovky telefónu a v druhej
          polovici pod nimi ľudia píšu komentáre a posielajú
          lajky podľa bodu 20; lajky ani komentáre skóre duelu
          nemenia a o víťazovi nerozhodujú. Počas duelu môže
          ktokoľvek — divák, hosť v okienku aj druhý vysielajúci —
          poslať bankovkový darček podľa bodu 20. Každý darček sa
          hneď pripočíta v minciach v plnej hodnote darčeka
          (napríklad bankovka 10 € pridá 1 000 mincí) hore na
          obrazovke pri mene toho, komu ho poslali, aby pripisovanie
          mincí videli všetci. Skóre každého z vysielajúcich je
          súčet mincí zo všetkých darčekov, ktoré počas duelu
          dostal. Mince z darčekov počas duelu sa nepripisujú
          hneď: držia sa do skončenia duelu a po jeho skončení sa
          presunú do bankomatu na účet víťazovi aj osobe, ktorá
          prehrala — každému jeho vlastné mince, z každého
          darčeka hodnota po odpočítaní podielu zakladateľa podľa
          bodu 20. Po uplynutí dohodnutého časového limitu vyhráva
          ten, kto má viac mincí; v poslednej sekunde duelu, keď
          sa obe čiary časomiery stretnú v strede, sa na obrazovke
          pri víťazovi ukáže označenie WIN a priamo v jeho
          okienku vybuchne krásny ohňostroj pre víťaza v zlatom
          ráme, so zvukom výbuchov a potlesku. Systém Ediechatt
          tak počas duelov vytvára ľuďom krásny zážitok, lepší
          ako TikTok: duel sa začne veľkým VS stretom oboch mien,
          vedúci má pri mene zlatú korunku a zmena vedenia sa
          ohlási, posledné sekundy odpočítava zvuk, časomiera na
          konci žiari a meno víťaza stojí v zlate v jeho okienku,
          kým okienko porazeného stlmene ustúpi. Pri
          rovnakom počte mincí je výsledok remíza, WIN sa
          neukáže nikomu a ohňostroj nevybuchne.
          Ktorýkoľvek z vysielajúcich môže duel ukončiť aj predčasne —
          vtedy rozhoduje skóre v okamihu ukončenia a live vysielanie
          pokračuje ďalej. Duel sa skončí aj skončením live
          vysielania alebo prepnutím naspäť do súkromného
          videohovoru.
        </p>
        <p>
          Duel nie je hazardná hra ani stávka: vysielajúci do duelu
          nič nevkladajú, prevádzkovateľ za duel nevypláca žiadnu
          výhru, cenu ani odmenu a víťaz dostáva len darčeky, ktoré mu
          počas duelu dobrovoľne poslali, pripísané podľa bodov 6 a 7.
          Za zapnutie duelu sa neplatí žiadny poplatok. Zakázané je
          sľubovať divákom výhru, peniaze alebo inú odmenu za darček
          v dueli, vydierať darčeky alebo výsledok duelu ovplyvňovať
          podvodom; platí bod 12.7. V skúšobnej prevádzke sú aj
          darčeky a skóre v dueloch len simulované záznamy podľa
          bodu 5 a mince nemajú skutočnú peňažnú hodnotu.
        </p>
      </TermsSection>

      <TermsSection title="22. Záverečné ustanovenia">
        <p>
          Ak by niektoré ustanovenie týchto podmienok bolo neplatné
          alebo nevykonateľné, ostatné ustanovenia zostávajú platné
          (§ 306 BGB); neplatné ustanovenie sa nahradí zákonným
          pravidlom. Záväzné je slovenské znenie týchto podmienok;
          preklady v aplikácii slúžia len na informáciu. Tieto
          podmienky sú účinné od {TERMS_EFFECTIVE_LABEL} (verzia{" "}
          {TERMS_VERSION_LABEL}) a nahrádzajú všetky predchádzajúce
          verzie.
        </p>
      </TermsSection>
    </div>
  );
}

/** The global panel with the full 18+ terms, opened from anywhere. */
export function TermsPanel() {
  const { termsOpen, setTermsOpen, t } = useSettings();
  if (!termsOpen) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("termsTitle")}
      onClick={() => setTermsOpen(false)}
    >
      <div
        className="glass flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <AgeBadge />
          <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
            {t("termsTitle")}
          </h2>
          <button
            type="button"
            onClick={() => setTermsOpen(false)}
            aria-label={t("close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-safe">
          <TermsContent />
        </div>
      </div>
    </div>
  );
}

/**
 * The global age gate: a signed-in user whose account has no confirmed
 * 18+ status (created before the 18+ terms, or a new terms version is
 * waiting) cannot use any part of the app until they confirm their
 * date of birth, their age and the terms here. The server enforces
 * the same rule for every paid function.
 */
export function AgeGate({
  token,
  user,
  onLogout,
}: {
  token: string;
  user: CurrentUser;
  onLogout: () => void;
}) {
  const { t, tu } = useSettings();
  const queryClient = useQueryClient();
  const [dob, setDob] = useState(user.dateOfBirth ?? "");
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState("");

  const confirm = useMutation({
    mutationFn: async () =>
      await api.confirmAdult({
        token,
        dateOfBirth: dob,
        adultConfirmed: adult,
        termsAccepted: terms,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => setError(e.message),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!dob) {
      setError(tu("gateErrDob"));
      return;
    }
    if (!adult) {
      setError(tu("gateErrAdult"));
      return;
    }
    if (!terms) {
      setError(tu("gateErrTerms"));
      return;
    }
    confirm.mutate();
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <div className="text-center">
        <span className="inline-flex">
          <AgeBadge />
        </span>
        <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
          {t("ageGateTitle")}
        </h1>
        <p className="mt-2 text-[var(--dim)]">{t("ageGateText")}</p>
        <p className="mt-2 text-sm font-bold text-[var(--text)]">
          {user.name} · {user.email}
        </p>
      </div>

      <form
        onSubmit={submit}
        className="glass mt-6 rounded-[28px] p-5 shadow-sm"
      >
        <AdultConfirmationFields
          dob={dob}
          setDob={setDob}
          adult={adult}
          setAdult={setAdult}
          terms={terms}
          setTerms={setTerms}
        />
        {error && (
          <p className="mt-4 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={confirm.isPending}
          className="mt-5 w-full rounded-full py-3 text-lg font-black text-white shadow-md disabled:opacity-60"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          {confirm.isPending ? t("working") : t("ageConfirmBtn")}
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 font-extrabold text-[var(--text)]"
        >
          <LogOut size={17} /> {t("logout")}
        </button>
      </form>
    </div>
  );
}
