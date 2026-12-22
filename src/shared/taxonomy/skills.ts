import type { Dialect, LegacyTalentCategory } from '../enums/index';

// =============================================================================
// ON-SET structured skills taxonomy (Phase 2; reviewed in production round 2).
// -----------------------------------------------------------------------------
// PRODUCTION ROUND 3: this static list is no longer what the app shows. The
// taxonomy is admin-managed database data (GET /v1/taxonomy/skills, read
// through src/store/skill-taxonomy.ts); SKILL_GROUPS now only generates the
// frozen revision-0 SKILL_TAXONOMY_SEED in ./skill-taxonomy.ts, the bundled
// first-launch/offline fallback. Never edit it to change the live taxonomy.
// SKILL_LEVELS (the level ladders) stays the static source of truth.
//
// Phase 2 transcribed it from the ON-SET design reference
// (.planning/onset-analysis/dc-source.jsx: SKILL_EN, L_LANG, L_PRO, SKILLS).
// The ARABIC value is the canonical stored value in TalentProfile.skills /
// skillsDetailed and Role.requiredSkills / preferredSkills — NEVER change an
// existing value; English is display-only and may be reworded. Values already
// stored that are not in this taxonomy are the "legacy bucket": they stay
// valid free text and render as-is (skillLabelFromIndex falls back to the
// stored string).
//
// Production round 2 (decision 13): a Performance group leads; "Speech &
// languages" became "Voice & languages" and lost its dialect subgroups to the
// dialects field (decision 12); common missing items were added (Egyptian
// dances, sports, combat, instruments, vehicles, trades). Items are ordered
// most-asked first within a group — order is display-only.
//
// Flags:
//   warn    — safety-sensitive skill; UI shows a warning tooltip
//   kidHide — hidden for kid-talent accounts (whole group or single item)
//   kidOnly — shown ONLY for kid-talent accounts (school group)
// =============================================================================

/**
 * Round 4 set 3 (B2, SET3-CONTRACT §2.2): BACKGROUND (professional
 * background) and LICENCE (driving) join LANG and PRO. UX phase B3a adds
 * STUNT (stunt qualification) and ACCENT (accent performance).
 */
export type SkillLevelScale = 'LANG' | 'PRO' | 'BACKGROUND' | 'LICENCE' | 'STUNT' | 'ACCENT';

/**
 * Level ladders. Index order is the canonical proficiency order
 * (lowest → highest); the STORED value for a chosen level is the Arabic
 * string at that index.
 *
 * Round 4 set 3: the live labels travel in the taxonomy's `levelScales`
 * (src/lib/skill-levels.ts reads them). These ladders are the bundled
 * fallback for a server that does not send them. The BACKGROUND and LICENCE
 * Arabic values are the ones the backend's import sets ("Agreed changes",
 * no diacritics) — permanent, like LANG/PRO.
 */
export const SKILL_LEVELS: Record<
  SkillLevelScale,
  { ar: readonly string[]; en: readonly string[] }
> = {
  LANG: {
    ar: ['مبتدئ', 'متوسط', 'بطلاقة'],
    en: ['Beginner', 'Intermediate', 'Fluent'],
  },
  PRO: {
    ar: ['هوبي', 'متقدم', 'احترافي'],
    en: ['Hobby', 'Advanced', 'Professional'],
  },
  BACKGROUND: {
    ar: ['على دراية', 'اشتغلت فيه', 'مؤهل'],
    en: ['Familiar', 'Worked in it', 'Qualified'],
  },
  LICENCE: {
    ar: ['بتعلم', 'معايا رخصة', 'محترف'],
    en: ['Learner', 'Licensed', 'Professional'],
  },
  // UX phase B3a: new scales, so no server before B3a has a section on them.
  // The stored values are the ones B3a's import sets.
  STUNT: {
    ar: ['من غير تأهيل', 'تحت التدريب', 'معتمد'],
    en: ['None', 'Training', 'Qualified'],
  },
  ACCENT: {
    ar: ['بتمرن', 'جاهز للأداء'],
    en: ['In training', 'Performance-ready'],
  },
};

export interface SkillItem {
  /** Canonical stored value (Arabic, exactly as in the design reference). */
  value: string;
  /** English display label. */
  en: string;
  warn?: true;
  kidHide?: true;
}

export interface SkillSubgroup {
  title?: { ar: string; en: string };
  /** When present, the UI offers a proficiency level from this scale. */
  levels?: SkillLevelScale;
  items: readonly SkillItem[];
}

export interface SkillGroup {
  id: string;
  icon: string;
  name: { ar: string; en: string };
  kidHide?: true;
  kidOnly?: true;
  subs: readonly SkillSubgroup[];
}

export const SKILL_GROUPS: readonly SkillGroup[] = [
  // Production round 2 (decision 13): performance skills a casting call asks
  // for that had no home in the design's groups.
  {
    id: 'perform',
    icon: '🎭',
    name: { ar: 'الأداء', en: 'Performance' },
    subs: [
      {
        levels: 'PRO',
        items: [
          { value: 'ارتجال', en: 'Improvisation' },
          { value: 'بكاء عند الطلب', en: 'Crying on cue' },
          { value: 'ستاند أب كوميدي', en: 'Stand-up comedy' },
          { value: 'قتال مسرحي', en: 'Stage combat', warn: true },
          { value: 'تقديم برامج', en: 'Presenting & hosting' },
          { value: 'موديلنج وعروض أزياء', en: 'Modelling & runway' },
          { value: 'ألعاب خفة', en: 'Magic tricks' },
          { value: 'جاجلينج', en: 'Juggling' },
          { value: 'تحريك عرائس', en: 'Puppetry' },
          { value: 'تقليد أصوات وشخصيات', en: 'Impressions' },
        ],
      },
    ],
  },
  {
    id: 'talk',
    icon: '🗣️',
    // Round 2: was 'الكلام واللغات' / 'Speech & languages'. The Egyptian and
    // Arabic dialect subgroups moved to the dialects field (decision 12;
    // LEGACY_DIALECT_SKILL_VALUES below).
    name: { ar: 'الصوت واللغات', en: 'Voice & languages' },
    subs: [
      {
        title: { ar: 'لغات أجنبية', en: 'Foreign languages' },
        levels: 'LANG',
        items: [
          { value: 'إنجليزي', en: 'English' },
          { value: 'فرنساوي', en: 'French' },
          { value: 'ألماني', en: 'German' },
          { value: 'إيطالي', en: 'Italian' },
          { value: 'إسباني', en: 'Spanish' },
          { value: 'تركي', en: 'Turkish' },
          { value: 'روسي', en: 'Russian' },
          { value: 'صيني', en: 'Chinese' },
        ],
      },
      {
        title: { ar: 'مهارات صوتية', en: 'Voice skills' },
        items: [
          { value: 'تعليق صوتي', en: 'Voice over' },
          { value: 'دبلجة', en: 'Dubbing' },
          { value: 'إنشاد', en: 'Religious chanting' },
          { value: 'غناء', en: 'Singing' },
          { value: 'راب', en: 'Rap' },
          { value: 'تلاوة قرآن', en: 'Quran recitation' },
        ],
      },
    ],
  },
  {
    id: 'move',
    icon: '💃',
    name: { ar: 'الحركة والرقص', en: 'Movement & dance' },
    subs: [
      {
        levels: 'PRO',
        items: [
          { value: 'رقص شرقي', en: 'Belly dance' },
          { value: 'هيب هوب', en: 'Hip hop' },
          { value: 'رقص شعبي وفلكلور', en: 'Folk dance' },
          { value: 'تنورة', en: 'Tanoura' },
          { value: 'تحطيب', en: 'Tahtib (stick dance)' },
          { value: 'رقص معاصر', en: 'Contemporary dance' },
          { value: 'دبكة', en: 'Dabke' },
          { value: 'باليه', en: 'Ballet' },
          { value: 'سالسا', en: 'Salsa' },
          { value: 'تانجو', en: 'Tango' },
          { value: 'جمباز', en: 'Gymnastics' },
          { value: 'أكروبات', en: 'Acrobatics', warn: true },
          { value: 'باركور', en: 'Parkour', warn: true },
          { value: 'مايم', en: 'Mime' },
        ],
      },
    ],
  },
  {
    id: 'sport',
    icon: '⚽',
    name: { ar: 'الرياضة', en: 'Sports' },
    subs: [
      {
        title: { ar: 'عامة', en: 'General' },
        levels: 'PRO',
        items: [
          { value: 'جيم', en: 'Gym & fitness' },
          { value: 'جري', en: 'Running' },
          { value: 'يوجا', en: 'Yoga' },
          { value: 'كورة قدم', en: 'Football' },
          { value: 'سلة', en: 'Basketball' },
          { value: 'كرة يد', en: 'Handball' },
          { value: 'كرة طايرة', en: 'Volleyball' },
          { value: 'تنس', en: 'Tennis' },
          { value: 'اسكواش', en: 'Squash' },
          { value: 'سكيت بورد', en: 'Skateboarding' },
          { value: 'باتيناج', en: 'Roller skating' },
        ],
      },
      {
        title: { ar: 'مياه', en: 'Water' },
        levels: 'PRO',
        items: [
          { value: 'سباحة', en: 'Swimming' },
          { value: 'غطس', en: 'Diving' },
          { value: 'سيرفينج', en: 'Surfing' },
          { value: 'جيت سكي', en: 'Jet ski' },
        ],
      },
      {
        title: { ar: 'قتالية', en: 'Combat' },
        levels: 'PRO',
        items: [
          { value: 'بوكس', en: 'Boxing' },
          { value: 'كيك بوكسينج', en: 'Kickboxing' },
          { value: 'كاراتيه', en: 'Karate' },
          { value: 'كونغ فو', en: 'Kung fu' },
          { value: 'تايكوندو', en: 'Taekwondo' },
          { value: 'جودو', en: 'Judo' },
          { value: 'مصارعة', en: 'Wrestling' },
          { value: 'مبارزة', en: 'Fencing' },
          { value: 'فنون قتالية مختلطة', en: 'MMA', warn: true },
        ],
      },
      {
        title: { ar: 'خاصة', en: 'Special' },
        levels: 'PRO',
        items: [
          { value: 'ركوب خيل', en: 'Horseback riding', warn: true },
          { value: 'تسلق', en: 'Climbing', warn: true },
          { value: 'Stunts', en: 'Stunts', warn: true, kidHide: true },
        ],
      },
    ],
  },
  {
    id: 'music',
    icon: '🎵',
    name: { ar: 'العزف والموسيقى', en: 'Music' },
    subs: [
      {
        levels: 'PRO',
        items: [
          { value: 'جيتار', en: 'Guitar' },
          { value: 'بيانو', en: 'Piano' },
          { value: 'أورج', en: 'Keyboard' },
          { value: 'عود', en: 'Oud' },
          { value: 'قانون', en: 'Qanun' },
          { value: 'كمان', en: 'Violin' },
          { value: 'طبلة', en: 'Tabla' },
          { value: 'درامز', en: 'Drums' },
          { value: 'ناي', en: 'Ney flute' },
          { value: 'أكورديون', en: 'Accordion' },
          { value: 'ساكسفون', en: 'Saxophone' },
          { value: 'ترومبيت', en: 'Trumpet' },
          { value: 'بيت بوكس', en: 'Beatbox' },
          { value: 'دي جي', en: 'DJ' },
        ],
      },
    ],
  },
  {
    id: 'drive',
    icon: '🚗',
    name: { ar: 'القيادة', en: 'Driving' },
    kidHide: true,
    subs: [
      {
        items: [
          { value: 'سيارة أوتوماتيك', en: 'Automatic car' },
          { value: 'سيارة مانيوال', en: 'Manual car' },
          { value: 'موتوسيكل', en: 'Motorcycle' },
          { value: 'دراجة', en: 'Bicycle' },
          { value: 'توك توك', en: 'Tuk-tuk' },
          { value: 'ميكروباص', en: 'Microbus', kidHide: true },
          { value: 'عربية نقل', en: 'Truck', kidHide: true },
          { value: 'مركب', en: 'Boat' },
          { value: 'معدات ثقيلة', en: 'Heavy machinery', warn: true, kidHide: true },
        ],
      },
    ],
  },
  {
    id: 'work',
    icon: '🔧',
    name: { ar: 'مهارات عملية ومهنية', en: 'Practical & professional' },
    subs: [
      {
        items: [
          { value: 'طبخ', en: 'Cooking' },
          { value: 'باريستا', en: 'Barista' },
          { value: 'حلاقة', en: 'Barbering' },
          { value: 'مكياج', en: 'Make-up' },
          { value: 'خياطة', en: 'Sewing' },
          { value: 'نجارة', en: 'Carpentry' },
          { value: 'ميكانيكا', en: 'Mechanics' },
          { value: 'كهرباء', en: 'Electrical work' },
          { value: 'تمريض', en: 'Nursing' },
          { value: 'تدريب رياضي', en: 'Personal training' },
          { value: 'رسم', en: 'Drawing & painting' },
          { value: 'خط عربي', en: 'Arabic calligraphy' },
          { value: 'تصوير', en: 'Photography' },
          { value: 'لغة إشارة', en: 'Sign language' },
          { value: 'التعامل مع حيوانات', en: 'Animal handling' },
          { value: 'طيران درون', en: 'Drone piloting', warn: true, kidHide: true },
        ],
      },
    ],
  },
  {
    id: 'school',
    icon: '🎒',
    name: { ar: 'مهارات عمرية ومدرسية', en: 'School & age skills' },
    kidOnly: true,
    subs: [
      {
        items: [
          { value: 'إلقاء شعر', en: 'Poetry recital' },
          { value: 'تمثيل مسرح مدرسي', en: 'School theatre' },
          { value: 'حفظ قرآن', en: 'Quran memorisation' },
          { value: 'لغة أجنبية من المدرسة', en: 'School foreign language' },
        ],
      },
    ],
  },
];

/** Flat canonical (Arabic) value list across every group/subgroup. */
export const ALL_SKILL_VALUES: readonly string[] = SKILL_GROUPS.flatMap(
  (group) => group.subs.flatMap((sub) => sub.items.map((item) => item.value)),
);

// Production round 3: the label and metadata lookups (skillLabel, skillMeta,
// isKnownSkill) are gone — labels, scales and flags are admin-managed now.
// Read them from the taxonomy store (src/store/skill-taxonomy.ts) through
// buildSkillIndex / skillLabelFromIndex in ./skill-taxonomy.

/**
 * Skill tag appended by the Phase 2 migration to preserve a talent's
 * pre-ON-SET category identity when their category is remapped
 * (locked decision 2026-08-02). 'غناء' is a canonical taxonomy item;
 * 'رقص' and 'تقديم' live in the legacy bucket by design. VOICE_OVER has no
 * tag: it was retired in production round 3 and is a category again since
 * round 4 set 3, so it is no longer legacy.
 */
export const LEGACY_CATEGORY_SKILL_TAGS = {
  DANCER: 'رقص',
  SINGER: 'غناء',
  PRESENTER: 'تقديم',
  PROMOTER: 'تقديم',
} as const satisfies Record<LegacyTalentCategory, string>;

/**
 * Production round 2 (decision 12): the dialect "skills" the talk group used
 * to list, and the Dialect each became. Migration
 * 20261124121100_dialect_skills_to_dialects moved stored picks (talent skills
 * and skillsDetailed, role required/preferred skills) into the dialects arrays
 * with exactly this map. A role already holding the 5-dialect maximum kept
 * the values that did not fit as skill text, so clients may still meet one.
 */
export const LEGACY_DIALECT_SKILL_VALUES = {
  صعيدي: 'SAIDI',
  إسكندراني: 'ALEXANDRIAN',
  بورسعيدي: 'CANAL',
  نوبي: 'NUBIAN',
  بدوي: 'BEDOUIN',
  خليجي: 'KHALEEJI',
  شامي: 'LEVANTINE',
  مغربي: 'MAGHREBI',
  'عربي فصحى سليم': 'MSA',
} as const satisfies Record<string, Dialect>;
