import type { Lang } from "@/lib/i18n";

type Period = "morning" | "noon" | "afternoon" | "evening" | "night";
type Pool = Record<Period | "any" | "friday", string[]>;

/** Home-screen hellos. Never the same one twice in a row: the last ones shown are remembered on the phone and skipped,
 *  so a phrase only comes back after a long while (about a week of normal use). {name} = first name. */
const POOLS: Record<Lang, Pool> = {
  ar: {
    morning: [
      "صباح الخير يا {name} ☕", "صباح النور، {name}!", "يا هلا بـ {name}، يومك حلو إن شاء الله", "{name}، قهوتك جاهزة ☕ يلا نبدأ",
      "صباحك سكر يا {name}", "أهلين {name}، الله يبارك لك في يومك", "صباح الفل يا {name} 🌤️", "الله يصبّحك بالخير يا {name}",
      "بسم الله على {name}، يوم جديد وبداية حلوة", "صباح العافية يا {name}", "{name}، اليوم يومك. ابدأ بابتسامة 😊", "صباح الهمّة يا {name} 💪",
      "حيّاك الله يا {name}، الصباح بوجودك أجمل", "يومك مبارك يا {name} ✨",
    ],
    noon: [
      "يا هلا {name}، الله يعطيك العافية 👌", "{name}، نص اليوم وأنت بخير؟", "ظهر مبارك يا {name} ☀️", "الله يقوّيك يا {name}، كمّل بهمّة",
      "هلا والله {name}، لا تنسى تاكل 🍽️", "تسلم يا {name}، تعبك مو ضايع", "{name}، خذ نفس وكمّل يا بطل", "الله يعطيك العافية يا {name}",
      "ظهرك سعيد يا {name}", "يا مرحبا بـ {name}، يومك ماشي تمام 👍",
    ],
    afternoon: [
      "عصر طيب يا {name} 🌇", "يا هلا {name}، الله يعينك على بقية اليوم", "{name}، شاي العصر ينتظرك؟ ☕", "الله يعطيك العافية يا {name}، قرّبنا من النهاية",
      "هلا {name}، عصرك رايق إن شاء الله", "كمّل يا {name}، ما بقي إلا القليل 💪", "تسلم يدينك يا {name}", "عصرك سكر يا {name} 🌤️",
    ],
    evening: [
      "مساء الخير يا {name} 🌙", "مساء النور، {name}!", "أهلين {name}، مساؤك سعيد", "يا مسا الورد على {name} 🌹",
      "{name}، مساك الله بالخير", "مساء الهدوء والسعادة يا {name}", "هلا والله بـ {name}، يعطيك العافية على تعبك", "الله يمسّيك بالخير يا {name} ✨",
      "مساء الجمال يا {name}", "{name}، قهوة المساء ☕ بداية حلوة للدوام",
    ],
    night: [
      "ساهر معنا يا {name}؟ الله يعطيك العافية 🌙", "يا هلا {name}، ليلك هادي إن شاء الله", "{name}، أبطال الليل نحن 🦉", "الله يقويك يا {name}، الليل له رجاله",
      "ليلة سعيدة يا {name} ⭐", "تسلم يا {name} على سهرك وتعبك", "هلا {name}، الليل يحلى بوجودك", "الله يعينك يا {name}، وكمّل بقوّة 💫",
    ],
    friday: [
      "جمعة مباركة يا {name} 🤍", "{name}، جمعتك طيبة وأعمالك مقبولة", "يوم الجمعة يزيدك بركة يا {name}", "أجمل الجمعة يا {name} ☀️",
    ],
    any: [
      "يا هلا والله بـ {name}", "{name}، حيّاك الله", "منوّر يا {name} 💡", "نورت يا {name}!",
      "{name}، أنت جزء مهم من فريق OVE", "تعبك مقدّر يا {name}، شكرًا لك", "يا هلا {name}، كل شيء جاهز لك", "أبشر يا {name}، كل شيء تمام",
      "{name}، فريقنا أحلى بوجودك", "السلام عليكم يا {name}", "هلا بـ {name}، وش أخبارك؟ 😄", "الله يوفقك يا {name} اليوم",
    ],
  },
  en: {
    morning: ["Good morning, {name} ☕", "Rise and shine, {name}!", "{name}, your coffee is waiting ☕", "A fresh start, {name} 🌤️", "Morning, {name}! Let's make today good", "Hello {name}, hope you slept well"],
    noon: ["Hey {name}, how's the day going? 👍", "Good afternoon, {name} ☀️", "{name}, don't forget lunch 🍽️", "Halfway there, {name}. Keep going!"],
    afternoon: ["Good afternoon, {name} 🌇", "Almost there, {name} 💪", "Tea time soon, {name}? ☕", "Thanks for your effort today, {name}"],
    evening: ["Good evening, {name} 🌙", "Hello {name}, evening shift energy! ✨", "{name}, welcome. A calm evening to you", "Evening, {name}! Coffee first? ☕", "Hi {name}, thanks for being here tonight"],
    night: ["Working late, {name}? Thank you 🌙", "Night owl mode, {name} 🦉", "Quiet night, strong team. Welcome {name}", "Hi {name}, stay sharp tonight ⭐"],
    friday: ["Blessed Friday, {name} 🤍", "Happy Friday, {name}! ☀️", "Friday vibes, {name}"],
    any: ["Welcome back, {name}!", "Hello {name} 👋", "Good to see you, {name}", "{name}, you're a big part of the OVE team", "Hi {name}, everything is ready for you", "Glad you're here, {name} 😄", "Thanks for all you do, {name}", "Let's go, {name} 💪"],
  },
  bn: {
    morning: ["শুভ সকাল, {name} ☕", "{name}, সকালটা সুন্দর হোক! 🌤️", "সুপ্রভাত {name}, আজকের দিনটা ভালো কাটুক", "{name}, কফি রেডি ☕ চলুন শুরু করি", "নতুন দিন, নতুন শুরু, {name} ✨"],
    noon: ["শুভ দুপুর, {name} ☀️", "{name}, খাবার খেয়েছেন তো? 🍽️", "কেমন চলছে দিন, {name}? 👍", "চালিয়ে যান {name}, আপনি দারুণ করছেন"],
    afternoon: ["শুভ অপরাহ্ন, {name} 🌇", "আর একটু, {name} 💪", "{name}, আপনার পরিশ্রমের জন্য ধন্যবাদ", "বিকেলটা সুন্দর কাটুক, {name}"],
    evening: ["শুভ সন্ধ্যা, {name} 🌙", "স্বাগতম {name}, সন্ধ্যাটা ভালো কাটুক ✨", "{name}, আজ সন্ধ্যায় আপনাকে পেয়ে ভালো লাগছে", "শুভ সন্ধ্যা {name}, চা-কফি হয়ে যাক ☕"],
    night: ["{name}, রাতেও কাজ করছেন, ধন্যবাদ 🌙", "রাতের দায়িত্ব আপনার হাতে, {name} 🦉", "শুভ রাত্রি {name}, সতর্ক থাকুন ⭐"],
    friday: ["জুমার শুভেচ্ছা, {name} 🤍", "জুমা মোবারক, {name} ☀️"],
    any: ["স্বাগতম, {name}!", "{name}, কেমন আছেন? 😊", "আপনাকে দেখে ভালো লাগলো, {name}", "{name}, আপনি OVE পরিবারের গুরুত্বপূর্ণ অংশ", "আপনার জন্য সব প্রস্তুত, {name}", "ধন্যবাদ, {name} 💪"],
  },
  ne: {
    morning: ["शुभ प्रभात, {name} ☕", "{name}, बिहानी राम्रो होस्! 🌤️", "नमस्ते {name}, आजको दिन राम्रो बितोस्", "{name}, कफी तयार छ ☕ सुरु गरौं", "नयाँ दिन, नयाँ सुरुवात, {name} ✨"],
    noon: ["शुभ दिउँसो, {name} ☀️", "{name}, खाना खानुभयो? 🍽️", "दिन कस्तो चल्दैछ, {name}? 👍", "जारी राख्नुहोस् {name}, तपाईं राम्रो गर्दै हुनुहुन्छ"],
    afternoon: ["शुभ अपराह्न, {name} 🌇", "अलि बाँकी छ, {name} 💪", "{name}, तपाईंको मेहनतका लागि धन्यवाद", "साँझ राम्रो बितोस्, {name}"],
    evening: ["शुभ साँझ, {name} 🌙", "स्वागत छ {name}, साँझ राम्रो होस् ✨", "{name}, आज साँझ तपाईंलाई भेटेर खुशी लाग्यो", "शुभ साँझ {name}, चिया-कफी हुन्छ? ☕"],
    night: ["{name}, राती पनि काम गर्दै हुनुहुन्छ, धन्यवाद 🌙", "रातको जिम्मा तपाईंको हातमा, {name} 🦉", "शुभ रात्री {name}, सतर्क रहनुहोस् ⭐"],
    friday: ["शुक्रबारको शुभकामना, {name} 🤍", "शुभ शुक्रबार, {name} ☀️"],
    any: ["स्वागत छ, {name}!", "{name}, तपाईं कस्तो हुनुहुन्छ? 😊", "तपाईंलाई देखेर खुशी लाग्यो, {name}", "{name}, तपाईं OVE परिवारको महत्त्वपूर्ण सदस्य हुनुहुन्छ", "तपाईंका लागि सबै तयार छ, {name}", "धन्यवाद, {name} 💪"],
  },
};

const KEY = "ove.greet.hist";
const mem: { h: string[] } = { h: [] };
function readHist(): string[] {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) || "null");
    if (Array.isArray(v)) return v.map(String);
  } catch {
    /* storage can be blocked */
  }
  return mem.h;
}
function writeHist(h: string[]) {
  mem.h = h;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(h));
  } catch {
    /* ignore */
  }
}

export function periodOf(hour: number): Period {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 15) return "noon";
  if (hour >= 15 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

/** A fresh hello for the current moment: time-of-day phrases mixed with general ones (and Friday ones on Friday). */
export function pickGreeting(lang: Lang, name: string, now = new Date()): string {
  const pool = POOLS[lang] || POOLS.en;
  const period = periodOf(now.getHours());
  const cand = [...pool[period], ...pool[period], ...pool.any, ...(now.getDay() === 5 ? [...pool.friday, ...pool.friday] : [])];
  const unique = [...new Set(cand)];
  const hist = readHist();
  // Skip what was shown lately; if everything was (small pool), skip at least the last few.
  const recent = new Set(hist.slice(0, Math.min(hist.length, Math.max(3, Math.floor(unique.length * 0.6)))));
  const fresh = unique.filter((p) => !recent.has(p));
  const from = fresh.length ? fresh : unique.filter((p) => p !== hist[0]);
  const text = from[Math.floor(Math.random() * from.length)] || unique[0] || "{name}";
  writeHist([text, ...hist.filter((x) => x !== text)].slice(0, 40));
  return text.replace("{name}", name);
}
