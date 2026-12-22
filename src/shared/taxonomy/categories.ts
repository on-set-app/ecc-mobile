import type { TalentCategory } from '../enums/index';
import type { SkillGroupIcon } from './skill-taxonomy';

// =============================================================================
// ON-SET category metadata (Phase 2; round 4 set 3 B1).
// -----------------------------------------------------------------------------
// Display metadata for the canonical categories, in the nine's order
// (PICKABLE_TALENT_CATEGORIES, SET3-CONTRACT §1.1), then MODEL. Which of them
// a picker offers, and in what order, is TALENT_CATEGORY_CHOICES in
// src/lib/talent-types.ts (the design's 5 by default).
//
// The tile art is either `iconPath`, a 24x24 stroke SVG path from the ON-SET
// design's category art, or
// `symbol`, a name from the design system's icon allow-list
// (SKILL_GROUP_ICON_OPTIONS: an SF Symbol on iOS, its Material mapping on
// Android) for the round-4 types the design has no art for.
// =============================================================================

export interface CategoryMeta {
  value: TalentCategory;
  /** The design's stroke path; exactly one of iconPath / symbol is set. */
  iconPath?: string;
  /** A SKILL_GROUP_ICON_OPTIONS name. */
  symbol?: SkillGroupIcon;
  label: { ar: string; en: string };
  blurb: { ar: string; en: string };
}

/** The design's camera, shared by MODEL and Fashion/Editorial. */
const CAMERA_PATH =
  'M14.5 4h-5L7.9 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.9zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';

export const CATEGORY_META: readonly CategoryMeta[] = [
  {
    value: 'ACTOR',
    iconPath:
      'M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    label: { ar: 'ممثل', en: 'Actor' },
    blurb: {
      ar: 'دراما وسينما ومسرح واسكتشات',
      en: 'Drama, cinema, theatre, sketches',
    },
  },
  {
    value: 'COMMERCIAL_TALENT',
    iconPath: 'm3 11 18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6',
    label: { ar: 'وجه إعلاني', en: 'Commercial Talent' },
    blurb: { ar: 'إعلانات للتلفزيون والإنترنت', en: 'TV and online commercials' },
  },
  {
    value: 'FASHION_MODEL',
    iconPath: CAMERA_PATH,
    label: { ar: 'عرض أزياء / تصوير تحريري', en: 'Fashion / editorial modeling' },
    blurb: { ar: 'عروض أزياء وكتالوجات وجلسات تصوير', en: 'Runway, lookbooks, editorial shoots' },
  },
  {
    value: 'BEAUTY_MODEL',
    symbol: 'sparkles',
    label: { ar: 'عرض منتجات التجميل', en: 'Beauty modeling' },
    blurb: { ar: 'مكياج وعناية بالبشرة والشعر', en: 'Makeup, skincare and hair' },
  },
  {
    value: 'FITNESS_MODEL',
    symbol: 'dumbbell',
    label: { ar: 'عرض أزياء رياضية / لياقة', en: 'Fitness / sports modeling' },
    blurb: { ar: 'ملابس رياضية وتصوير رياضي', en: 'Sportswear and active shoots' },
  },
  {
    value: 'PARTS_MODEL',
    symbol: 'paintbrush',
    label: { ar: 'عرض أجزاء الجسم', en: 'Parts modeling' },
    blurb: { ar: 'لقطات قريبة لليدين والقدمين والشعر', en: 'Hands, feet, hair close-ups' },
  },
  {
    value: 'CONTENT_CREATOR',
    iconPath:
      'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
    label: { ar: 'صانع محتوى', en: 'Content Creator' },
    blurb: {
      ar: 'محتوى لمواقع التواصل بالتحدث أمام الكاميرا',
      en: 'Social content — talks to camera',
    },
  },
  {
    // The design's microphone, back with the type (round 4 set 3).
    value: 'VOICE_OVER',
    iconPath:
      'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
    label: { ar: 'مؤدي صوتي', en: 'Voice Talent' },
    blurb: { ar: 'تعليق صوتي ودبلجة', en: 'Voice-over and dubbing' },
  },
  {
    value: 'EXTRA',
    iconPath:
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    label: { ar: 'مجاميع', en: 'Extra / Background' },
    blurb: { ar: 'ظهور في الخلفية ومشاهد المجاميع', en: 'Background and crowd scenes' },
  },
  {
    // §1.1's "any modeling type": the design's Model, one of the 5 the app
    // offers (src/lib/talent-types.ts); the kind is a detail on the profile.
    value: 'MODEL',
    iconPath: CAMERA_PATH,
    label: { ar: 'عارض أزياء', en: 'Model' },
    blurb: { ar: 'أزياء وتصوير منتجات وكتالوجات', en: 'Fashion, products, catalogue' },
  },
];

const META_BY_VALUE: ReadonlyMap<TalentCategory, CategoryMeta> = new Map(
  CATEGORY_META.map((meta) => [meta.value, meta]),
);

export function categoryMeta(value: TalentCategory): CategoryMeta | undefined {
  return META_BY_VALUE.get(value);
}

/**
 * Display label; falls back to the wire value for a value this build does
 * not know (a server ahead of it, SET3-CONTRACT §1.4).
 */
export function categoryLabel(
  value: TalentCategory | string,
  lang: 'ar' | 'en',
): string {
  return META_BY_VALUE.get(value as TalentCategory)?.label[lang] ?? value;
}
