import { words } from "@ljuset/domain";

/** How people say it, and the words the sources use for the same thing. */
const EVERYDAY = ([
  [/dra(r)? av\b|deduct/, "avdrag"],
  [/\bstan\b|till city|downtown/, "Stockholm"],
  [/vinstskatt|reavinst|capital gain/, "skatt vinst sälja"],
  [/\b(skulder|skuldsatt|belåna)/, "skuldsättning lån"],
  [/(höj|stig)\w*.{0,40}avgift|avgift\w*.{0,40}(höj|stig)/, "avgift höjs"],
  [/dolda fel|fel (i|på|efter)|hidden defect|mögel|mould|mold\b/, "fel bostadsrätt klaga säljaren"],
  [/elbil/, "laddplats"],
  [/hyra ut|sublet/, "andra hand"],
  [/husköp|köpa hus/, "småhus lagfart"],
  [/spolar?|vattenskad|läck|vattenrör|avlopp|leak/, "underhåll ansvar ledningar stammar"],
  [/(låsa|binda|bunden|låst|lock|fix(ed)?).{0,24}(ränt|rate)|(ränt|rate).{0,24}(låsa|binda|bunden|lock|fixed)/, "bunden rörlig ränta ränteskillnadsersättning"],
  [/baka in|(höja|utöka|öka|ta upp) .{0,20}lån|lån.{0,30}(höja|utöka|höjas)|(increase|extend|top up) .{0,20}(loan|mortgage)/, "utöka bolån omvärdering"],
  [/riksba/, "styrränta Riksbanken"],
  [/ammort|avbetal/, "amortering"],
  [/(extra|lön).{0,60}(avbetal|a(m)?mort)|(avbetal|a(m)?mort)\w*.{0,60}(extra|lön)/, "skärpta amorteringskravet bruttoinkomst"],
  [/(ränta|interest).{0,40}(nya|new) .{0,10}(lån|bolån|home loans?|mortgage)|(paying|betalar).{0,24}(interest|ränta)/, "genomsnittlig bolåneränta nya bolån"],
  [/(rate|ränta).{0,40}(far above|higher than|högre än)|kalkylränta|klara(r)? .{0,20}(sju|7) procent|(råd|afford).{0,60}(bank|ränta|rate)|bank.{0,40}(can't|cannot|inte) (afford|råd)/, "kvar att leva på kalkylränta"],
  [/(hyr|hyra|arrender)\w* marken|marken.{0,24}(hyr|arrender)|leasehold|ground rent/, "tomträtt avgäld"],
  [/skjuta (på|upp)|(defer|postpone).{0,24}(tax|gain)/, "uppskov tidsfrister"],
  [/(renover|redoing|badrum|bathroom|kök|kitchen).{0,40}(arbetskost|labou?r|hantverk|avdrag|off the bill)|(labou?r|hantverkar)\w*.{0,60}(off|avdrag|dra)/, "rotavdrag arbetskostnad"],
  [/puts(en|ade)?\b.{0,60}(vatten|fukt|torka)|render.{0,40}(damp|water)/, "enstegstätade fasader fukt"],
  [/(50|60|70)[- ]?tal|from the (19)?[567]0s/, "blåbetong radon pcb asbest"],
  [/(köpa|köp|säljaren?|säljer).{0,60}(annan än|någon annan|lägre bud)|(sålde|sold) .{0,16}(till|to) (nån|någon|someone)( else| annan)?/, "säljaren väljer köpare högsta bud"],
  [/(ångra|ångrat|regret|change my mind).{0,60}\b(bud|bid)|\b(bud|bid).{0,60}(ångra|ångrat|regret)/, "budgivning bindande ångra bud"],
  [/(neka|nekas|avslag|säga nej|turn .{0,8}down|refuse|reject)/, "medlemskap nekas föreningen"],
  [/(ask|fråga|undra)\w*.{0,40}(people who run|styrelsen|the board)|what should i .{0,12}ask/, "frågor till styrelsen"],
  [/(gå|går|plats|hamna|välja|choose|pick|place).{0,40}(skola|skolan|school)\b|skol\w*.{0,40}(närmast|garanter|samma gata)/, "skolplacering val av skola"],
  [/(snod|stul|stöld|ringa polisen|anmäl|report)\w*.{0,60}(siffr|statistik|figure|statistic)/, "anmälda brott statistik mörkertal"],
  [/(slump|ett år till|stack iväg|bortfall)/, "brottsstatistik brottsplats bortfall"],
  [/(skillnad|orolig|ett år till|räknar).{0,60}(brott|statistik|räknar|siffr)|brott\w*.{0,80}(skillnad|slump|ett år till|stack)/, "anmälda och självrapporterade brott"],
  [/(sista|första|last|first) (tåget|taget|train)|(ofta|often).{0,20}(tåg|train)|kårsta|österskär|näsbypark/, "Roslagsbanan turtäthet"],
  [/(nya|nybygg|nyproduc|sprillans|ärv|gåva|inherit|gift)\w*.{0,60}(siffr|statistik|med i)|(siffr|statistik)\w*.{0,80}(nya|nybygg|ärv|gåva)/, "SCB bostadsrätter ingår nyproduktion arv"],
  [/(mycket|högt|lågt|normalt|high|normal|a lot).{0,60}(skuld|debt|per (kvadrat|kvm|square))|(skuld|\blån\b|debt)\w*.{0,60}(mycket eller|normalt|\bhögt\b|normal|high)/, "riktvärden skuld per kvadratmeter"],
] satisfies [RegExp, string][]).map(([re, w]) => [words(re), w] as const);
export const inOtherWords = (question: string): string => {
  const q = question.toLocaleLowerCase("sv").replace(/\s+/g, " ");
  return EVERYDAY.filter(([re]) => re.test(q)).map(([, w]) => w).join(" ");
};
