import { GradeId } from '../types/curriculum';
import { TabType } from '../components/Header';
import { GRADES_DATA } from '../data/curriculumData';
import type { TalaqahSubTab } from '../components/talaqah/TalaqahStudio';

export interface RouteState {
  tab: TabType;
  grade: GradeId;
  readingTrack?: 'all' | 'struggling' | 'short_text' | 'advanced';
  talaqaSection?: TalaqahSubTab;
}

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  keywords: string;
}

/**
 * Maps current URL (path, search query, or hash) to application state
 */
export function parseRouteFromLocation(): RouteState {
  if (typeof window === 'undefined') {
    return { tab: 'units', grade: 'grade1' };
  }

  // Check for SPA fallback redirect from 404.html or ?p= query param
  let effectivePathname = window.location.pathname.toLowerCase();
  const searchParams = new URLSearchParams(window.location.search);

  try {
    const spaRedirect = sessionStorage.getItem('lughati_spa_redirect');
    if (spaRedirect) {
      sessionStorage.removeItem('lughati_spa_redirect');
      const parsedUrl = new URL(spaRedirect, window.location.origin);
      if (parsedUrl.pathname && parsedUrl.pathname !== '/') {
        effectivePathname = parsedUrl.pathname.toLowerCase();
        window.history.replaceState(null, '', parsedUrl.pathname + parsedUrl.search + parsedUrl.hash);
      }
    } else if (searchParams.has('p')) {
      const p = searchParams.get('p');
      if (p) {
        const decoded = decodeURIComponent(p);
        const parsedUrl = new URL(decoded, window.location.origin);
        effectivePathname = parsedUrl.pathname.toLowerCase();
        window.history.replaceState(null, '', parsedUrl.pathname + parsedUrl.search + parsedUrl.hash);
      }
    }
  } catch (e) {}

  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();

  // 1. Check query parameters first (?tab=...&grade=...)
  const queryTab = searchParams.get('tab') as TabType | null;
  const queryGrade = searchParams.get('grade') as GradeId | null;
  const queryTrack = searchParams.get('track') as 'all' | 'struggling' | 'short_text' | 'advanced' | null;

  let tab: TabType = 'units';
  let grade: GradeId = 'grade1';
  let readingTrack: 'all' | 'struggling' | 'short_text' | 'advanced' = 'all';
  let talaqaSection: TalaqahSubTab | undefined = undefined;

  if (queryTab && isValidTab(queryTab)) {
    tab = queryTab;
  }
  if (queryGrade && GRADES_DATA[queryGrade]) {
    grade = queryGrade;
  }
  if (queryTrack) {
    readingTrack = queryTrack;
  }

  // 2. Parse path-based routes (e.g. /summaries, /units/intermediate1, /reading-path/struggling, /talaqa/*, /subscription)
  const segments = effectivePathname.split('/').filter(Boolean);

  if (segments.length > 0) {
    const first = segments[0];
    const second = segments[1];

    if (first === 'summaries' || first === 'summary') {
      tab = 'summaries';
      if (second && GRADES_DATA[second as GradeId]) {
        grade = second as GradeId;
      }
    } else if (first === 'talaqa' || first === 'talaqah' || first === 'fluency') {
      tab = 'talaqah';
      if (second === 'assessment') {
        talaqaSection = 'diagnostic';
      } else if (second === 'daily') {
        talaqaSection = 'daily';
      } else if (second === 'clinic') {
        talaqaSection = 'clinic';
      } else if (second === 'reading') {
        talaqaSection = 'coach';
      } else if (second === 'progress') {
        talaqaSection = 'report';
      } else if (second === 'tools') {
        talaqaSection = 'tools';
      } else if (second && GRADES_DATA[second as GradeId]) {
        grade = second as GradeId;
        talaqaSection = 'fluency';
      } else {
        talaqaSection = 'fluency';
      }
    } else if (first === 'subscription' || first === 'subscriptions' || first === 'pricing') {
      tab = 'subscription';
    } else if (first === 'reading-path' || first === 'reading_path' || first === 'reading') {
      tab = 'reading_path';
      if (second && ['all', 'struggling', 'short_text', 'advanced'].includes(second)) {
        readingTrack = second as any;
      }
    } else if (first === 'books') {
      tab = 'books';
      if (second && GRADES_DATA[second as GradeId]) grade = second as GradeId;
    } else if (first === 'foundation') {
      tab = 'foundation';
      grade = 'foundation';
    } else if (first === 'kg') {
      tab = 'kg';
      grade = second === 'kg2' ? 'kg2' : 'kg1';
    } else if (first === 'dictionary') {
      tab = 'dictionary';
      if (second && GRADES_DATA[second as GradeId]) grade = second as GradeId;
    } else if (first === 'quiz') {
      tab = 'quiz';
      if (second && GRADES_DATA[second as GradeId]) grade = second as GradeId;
    } else if (first === 'exams' || first === 'exam' || first === 'official-exams' || first === 'tests') {
      tab = 'exams';
      if (second && GRADES_DATA[second as GradeId]) grade = second as GradeId;
    } else if (first === 'spelling-champions' || first === 'spelling_champions' || first === 'spelling' || first === 'dictation' || first === 'imlaa') {
      tab = 'spelling_champions';
    } else if (first === 'games' || first === 'learning-games' || first === 'learning_games' || first === 'educational-games') {
      tab = 'learning_games';
    } else if (first === 'grade1-workbook' || first === 'grade1_workbook' || first === 'workbook-grade1' || first === 'first-grade-exercises') {
      tab = 'grade1_workbook';
      grade = 'grade1';
    } else if (first === 'ai') {
      tab = 'ai';
    } else if (first === 'non-native' || first === 'non_native' || first === 'cefr') {
      tab = 'non_native';
    } else if (first === 'teacher-space' || first === 'teacher_space' || first === 'teacher') {
      tab = 'teacher_space';
    } else if (first === 'parent-dashboard' || first === 'parent_dashboard' || first === 'parent') {
      tab = 'parent_dashboard';
    } else if (first === 'admin-dashboard' || first === 'admin_dashboard' || first === 'admin') {
      tab = 'admin_dashboard';
    } else if (first === 'whiteboard') {
      tab = 'whiteboard';
    } else if (first === 'support-plans' || first === 'support_plans') {
      tab = 'support_plans';
      grade = 'grade1';
    } else if (first === 'worksheets') {
      tab = 'worksheets';
      if (second && GRADES_DATA[second as GradeId]) grade = second as GradeId;
    } else if (first === 'achievements') {
      tab = 'achievements';
    } else if (first === 'units' || first === 'grade') {
      tab = 'units';
      if (second && GRADES_DATA[second as GradeId]) {
        grade = second as GradeId;
      }
    } else if (GRADES_DATA[first as GradeId]) {
      tab = 'units';
      grade = first as GradeId;
    }
  } else if (hash) {
    if (isValidTab(hash as TabType)) {
      tab = hash as TabType;
    }
  }

  return { tab, grade, readingTrack, talaqaSection };
}

function isValidTab(tab: string): tab is TabType {
  const validTabs: TabType[] = [
    'home',
    'units',
    'summaries',
    'books',
    'foundation',
    'kg',
    'quiz',
    'exams',
    'ai',
    'worksheets',
    'achievements',
    'dictionary',
    'support_plans',
    'whiteboard',
    'reading_path',
    'talaqah',
    'subscription',
    'spelling_champions',
    'grade1_workbook',
    'learning_games',
    'songs',
    'non_native',
    'teacher_space',
    'parent_dashboard',
    'admin_dashboard'
  ];
  return validTabs.includes(tab as TabType);
}

/**
 * Constructs the canonical dedicated URL path for a given tab and grade
 */
function getBaseUrlForRoute(
  tab: TabType,
  grade?: GradeId,
  readingTrack?: string,
  talaqaSection?: TalaqahSubTab
): string {
  switch (tab) {
    case 'home':
      return grade ? `/?tab=home&grade=${grade}` : '/';
    case 'learning_games':
      return '/games';
    case 'grade1_workbook':
      return '/grade1-workbook';
    case 'summaries':
      return grade && grade.startsWith('intermediate') ? `/summaries/${grade}` : '/summaries';
    case 'reading_path':
      return readingTrack && readingTrack !== 'all' ? `/reading-path/${readingTrack}` : '/reading-path';
    case 'talaqah':
      if (talaqaSection === 'diagnostic') return '/talaqa/assessment';
      if (talaqaSection === 'daily') return '/talaqa/daily';
      if (talaqaSection === 'clinic') return '/talaqa/clinic';
      if (talaqaSection === 'coach') return '/talaqa/reading';
      if (talaqaSection === 'report') return '/talaqa/progress';
      if (talaqaSection === 'tools') return '/talaqa/tools';
      return '/talaqa';
    case 'subscription':
      return '/subscription';
    case 'support_plans':
      return '/support-plans';
    case 'foundation':
      return '/foundation';
    case 'kg':
      return grade === 'kg2' ? '/kg/kg2' : '/kg';
    case 'books':
      return grade ? `/books/${grade}` : '/books';
    case 'dictionary':
      return grade ? `/dictionary/${grade}` : '/dictionary';
    case 'quiz':
      return grade ? `/quiz/${grade}` : '/quiz';
    case 'exams':
      return grade ? `/exams/${grade}` : '/exams';
    case 'spelling_champions':
      return '/spelling-champions';
    case 'ai':
      return '/ai';
    case 'whiteboard':
      return '/whiteboard';
    case 'worksheets':
      return grade ? `/worksheets/${grade}` : '/worksheets';
    case 'achievements':
      return '/achievements';
    case 'songs':
      return '/songs';
    case 'non_native':
      return '/non-native';
    case 'teacher_space':
      return '/teacher-space';
    case 'parent_dashboard':
      return '/parent-dashboard';
    case 'admin_dashboard':
      return '/admin-dashboard';
    case 'units':
    default:
      return `/units/${grade || 'grade1'}`;
  }
}

export function getUrlForRoute(
  tab: TabType,
  grade?: GradeId,
  readingTrack?: string,
  talaqaSection?: TalaqahSubTab
): string {
  const path = getBaseUrlForRoute(tab, grade, readingTrack, talaqaSection);
  if (tab === 'talaqah' || tab === 'subscription') {
    return path;
  }
  if (!grade || path.includes('grade=')) return path;
  return `${path}${path.includes('?') ? '&' : '?'}grade=${grade}`;
}

/**
 * Computes descriptive, SEO-rich metadata tailored for search engines and social share cards
 */
export function getSeoMetadata(state: RouteState): SeoMetadata {
  const origin = typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost') 
    ? window.location.origin 
    : 'https://www.arabicksa.com';
  const path = getUrlForRoute(state.tab, state.grade, state.readingTrack, state.talaqaSection);
  const canonicalUrl = `${origin}${path}`;
  const gradeData = GRADES_DATA[state.grade] || GRADES_DATA.grade1;

  switch (state.tab) {
    case 'spelling_champions':
      return {
        title: 'أبطال الإملاء التفاعلي - المنهاج السعودي | منصة لغتي',
        description: 'تطبيق الإملاء التفاعلي الشامل لجميع المستويات: الفئة الضعيفة (الدعم والتأسيس)، الفئة المتوسطة (المنهاج المعياري)، والفئة المتميزة (فرسان التحدي) مع التصحيح الذكي والمساعد الصوتي.',
        canonicalUrl,
        ogTitle: 'أبطال الإملاء التفاعلي — المنهاج السعودي المعتمد',
        ogDescription: 'إملاء منظور واختباري، مقارنة فورية وتصحيح ذكي للأخطاء الإملائية مع لوحة الحركات المساعدة والمؤقت الزمني وشهادات التميز.',
        keywords: 'أبطال الإملاء, إملاء تفاعلي, إملاء منظور, إملاء اختباري, علاج ضعف الإملاء, لغتي الجميلة, المنهاج السعودي'
      };

    case 'summaries':
      return {
        title: 'مذكرات المتوسطة - لغتي الخالدة | منصة لغتي التعليمية',
        description: 'مذكرات شاملة لقواعد النحو والإملاء والأساليب لصفوف القسم المتوسط (م١، م٢، م٣) مع نماذج الاختبارات المركزية وجداول الفروق.',
        canonicalUrl,
        ogTitle: 'مذكرات المتوسطة — لغتي الخالدة بالقسم المتوسط',
        ogDescription: 'شرح مبسط، قواعد أقوى الحركات، الفاعل ونائب الفاعل، المبتدأ والخبر، والهمزات مع تدريبات تفاعلية لصفوف المرحلة المتوسطة.',
        keywords: 'مذكرات المتوسطة, لغتي الخالدة, القسم المتوسط, الأول متوسط, الثاني متوسط, الثالث متوسط, اختبارات مركزية'
      };

    case 'reading_path': {
      let trackText = 'جميع المستويات';
      if (state.readingTrack === 'struggling') trackText = 'مسار المتعثرين (قراءة الجمل)';
      else if (state.readingTrack === 'short_text') trackText = 'مسار النصوص القصيرة';
      else if (state.readingTrack === 'advanced') trackText = 'مسار النصوص الطويلة للمتميزين';

      return {
        title: `الانطلاق في القراءة - ${trackText} | منصة لغتي التعليمية`,
        description: 'مسار متدرج في الطلاقة وفهم المقروء من قراءة الجمل البسيطة للمتعثرين إلى النصوص الطويلة للمتميزين مع مؤقت القراءة والتسجيل الصوتي.',
        canonicalUrl,
        ogTitle: `مسار الانطلاق في القراءة - ${trackText}`,
        ogDescription: 'تدريب يومي متدرج في القراءة السليمة بالحركات مع أسئلة فهم المقروء الفورية لجميع طلاب التعليم العام.',
        keywords: 'الانطلاق في القراءة, طلاقة القراءة, علاج التعثر القرائي, نصوص لغتي, فهم المقروء'
      };
    }

    case 'talaqah':
      return {
        title: `برنامج «طلاقة» لتنمية الطلاقة القرائية - ${gradeData.name} | Arabicksa`,
        description: 'من الحرف إلى الكلمة، ومن الكلمة إلى النص — برنامج طلاقة المرتبط بالمنهاج السعودي: ١٦ محطة تدرج، اختبار تشخيصي بـ ٩ محاور، عيادة القراءة الذكية، وتقرير ولي الأمر.',
        canonicalUrl,
        ogTitle: `برنامج «طلاقة» — من الحرف إلى الكلمة، ومن الكلمة إلى النص`,
        ogDescription: 'تنمية الطلاقة القرائية في لغتي وفق التدرج البيداغوجي السعودي (ArabiaEasy Prof SAID).',
        keywords: 'طلاقة, برنامج طلاقة, الطلاقة القرائية, لغتي الصف الأول, المنهاج السعودي, عيادة القراءة'
      };

    case 'subscription':
      return {
        title: 'الاشتراكات وخطط «طلاقة» - تجربة مجانية ٧ أيام | Arabicksa',
        description: 'النسخة المجانية للمحتوى الأساسي والاختبار التشخيصي، والنسخة المميزة ٥ ريالات شهرياً أو ٤٩ ريالاً سنوياً مع تجربة مجانية ٧ أيام.',
        canonicalUrl,
        ogTitle: 'خطط الاشتراك في منصة Arabicksa وبرنامج طلاقة',
        ogDescription: 'اشتراك شهري ٥ ريالات أو سنوي ٤٩ ريالاً بالريال السعودي مع تجربة مجانية ٧ أيام.',
        keywords: 'اشتراك طلاقة, Arabicksa, ArabiaEasy Prof SAID'
      };

    case 'learning_games':
      return {
        title: 'ألعاب التأسيس القرائي 🎮 | رحلة تعلم تفاعلية للأطفال',
        description: 'ألعاب تعليمية متدرجة لتأسيس اللغة العربية للأطفال: عالم الحروف، عالم الحركات، عالم المدود والمقاطع، عالم الكلمات والإملاء، وعالم القراءة والطلاقة مع نظام مهمتي اليوم والتعلم التكيفي.',
        canonicalUrl,
        ogTitle: 'ألعاب التأسيس - رحلة تعلم تفاعلية ومتدرجة للأطفال 🎮',
        ogDescription: 'رحلة ألعاب تعليمية ممتعة في ٥ مسارات متدرجة بدون تشتيت، مع مهمتي اليوم والتغذية الراجعة المشجعة بدون إحباط.',
        keywords: 'ألعاب تعليمية للأطفال, تأسيس لغتي, عالم الحروف, عالم الحركات, عالم المدود, إملاء للأطفال, طلاقة القراءة'
      };

    case 'grade1_workbook':
      return {
        title: 'كراسة التمارين الكتابية للسنة الأولى ابتدائي | منصة لغتي التعليمية',
        description: 'كراسة التمارين الكتابية التفاعلية للسنة الأولى ابتدائي، تدريبات دمج المقاطع، تقطيع الكلمات، ترتيب الجمل وتلوين الحروف مع النطق الصوتي والطباعة A4.',
        canonicalUrl,
        ogTitle: 'كراسة التمارين الكتابية - الصف الأول الابتدائي (عيسى باعوش)',
        ogDescription: 'أنشطة كتابية تفاعلية شاملة لجميع حروف الهجاء من الدال إلى الياء مع التقييم الفوري والاستماع الصوتي.',
        keywords: 'كراسة التمارين الكتابية, تمارين الصف الأول, دمج المقاطع, تقطيع الكلمات, ترتيب الجمل, لغتي أول ابتدائي'
      };

    case 'support_plans':
      return {
        title: 'خطط الدعم وعلاج الفاقد التعليمي - الصف الأول الابتدائي | منصة لغتي',
        description: 'مذكرات علاج الفاقد التعليمي، كراسات الحروف، تدريبات المقطع الساكن، الكلمات البصرية ومجلد Google Drive الشامل لمقرر لغتي.',
        canonicalUrl,
        ogTitle: 'خطط الدعم وعلاج الفاقد التعليمي للصف الأول الابتدائي',
        ogDescription: 'حقائب علاجية متكاملة وتحميل مباشر لمذكرات الحروف وتدريبات القراءة من مجلد Google Drive المعتمد.',
        keywords: 'خطط دعم الصف الأول, علاج الفاقد التعليمي, كراسة الحروف, المقطع الساكن, لغتي أول ابتدائي'
      };

    case 'foundation':
      return {
        title: 'معمل التأسيس والحروف الهجائية الـ 28 | منصة لغتي التعليمية',
        description: 'تعلم مخارج وأصوات الحركات القصيرة والطويلة، اللام الشمسية والقمرية، والتنوين بنطق صوتي فصيح وتفاعلي للأطفال.',
        canonicalUrl,
        ogTitle: 'معمل التأسيس الصوتي والمرئي للحروف العربية',
        ogDescription: 'معمل تفاعلي شامل للحروف الهجائية وأصواتها القصيرة والمدود والظواهر الصوتية والإملائية.',
        keywords: 'تأسيس لغتي, الحروف الهجائية, الحركات القصيرة, المدود, اللام الشمسية والقمرية'
      };

    case 'kg':
      return {
        title: 'روضة لغتي للأطفال (KG1 - KG2) - تأسيس مرح وممتع | منصة لغتي',
        description: 'منهاج رياض الأطفال لغتي التفاعلي مع أصوات الحيوانات، تلوين الحروف، الألعاب التعليمية والمفردات المصورة.',
        canonicalUrl,
        ogTitle: 'روضة لغتي التعليمية لمرحلة رياض الأطفال',
        ogDescription: 'أنشطة وألعاب صوتية تفاعلية ممتعة لبناء الحصيلة اللغوية والتهيئة للقراءة والكتابة.',
        keywords: 'روضة لغتي, رياض الأطفال, kg1, kg2, تعليم الحروف للأطفال'
      };

    case 'books':
      return {
        title: `كُتُب لُغَتِي المدرسية الرسمية - ${gradeData.name} | منصة لغتي`,
        description: `تصفح وتحميل كُتُب مقرر لغتي الجميلة المعتمدة من وزارة التعليم السعودية لجميع الفصول الدراسية بجودة عالية.`,
        canonicalUrl,
        ogTitle: `كُتُب مقرر لغتي المدرسية - ${gradeData.name}`,
        ogDescription: `الكتاب المدرسي الإلكتروني التفاعلي لمقرر لغتي مع فهرس الوحدات والدروس لعام 1447-1448هـ.`,
        keywords: `كتب لغتي, كتاب لغتي ${gradeData.name}, تحميل كتب لغتي, مناهج السعودية`
      };

    case 'dictionary':
      return {
        title: `القاموس اللغوي الصوتي والمرئي - ${gradeData.name} | منصة لغتي`,
        description: `قاموس صوتي ومرئي بمخارج الحروف ونطق بطيء (0.5x) ومفردات وصور معتمدة لمنهاج لغتي.`,
        canonicalUrl,
        ogTitle: `القاموس الصوتي والمرئي التفاعلي - ${gradeData.name}`,
        ogDescription: `مفردات مصورة مع نطق بطيء وتدريبات على إتقان مخارج الحروف والظواهر الصوتية.`,
        keywords: `قاموس لغتي, نطق بطيء, مخارج الحروف, مفردات لغتي, قاموس عربي للأطفال`
      };

    case 'quiz':
      return {
        title: `بنك التمارين والاختبارات التفاعلية - ${gradeData.name} | منصة لغتي`,
        description: `اختبر معلوماتك في مهارات لغتي النحوية والإملائية والقراءة بنظام النجوم والتقييم الفوري لجميع الصفوف.`,
        canonicalUrl,
        ogTitle: `بنك الاختبارات التفاعلية لمقرر لغتي - ${gradeData.name}`,
        ogDescription: `أسئلة فهم مقروء، إعراب، ظواهر إملائية، وتدريبات ذكية مع التغذية الراجعة الفورية.`,
        keywords: `اختبارات لغتي, بنك أسئلة لغتي, تمارين تفاعلية, اختبار مركزي لغتي`
      };

    case 'exams':
      return {
        title: `بنك الاختبارات والتقييمات المعتمدة - جميع المراحل والمواد | منصة لغتي`,
        description: `نماذج اختبارات فترية، نصفية، نهائية، وتشخيصية معتمدة لجميع المواد (لغتي، الدراسات الإسلامية، الرياضيات، العلوم) متوافقة مع معايير وزارة التعليم ١٤٤٨هـ مع الحل التفاعلي والطباعة.`,
        canonicalUrl,
        ogTitle: `بنك الاختبارات والتقييمات الرسمية المعتمدة ١٤٤٨هـ 🇸🇦`,
        ogDescription: `اختبارات رسمية مطابقة لمواصفات وزارة التعليم بالمملكة العربية السعودية لجميع الصفوف والفصول والمواد.`,
        keywords: `اختبارات الوزارة, نماذج اختبارات, اختبار منتصف الفصل, اختبار نهائي, اختبار لغتي, دراسات اسلامية, رياضيات, علوم`
      };

    case 'ai':
      return {
        title: 'المعلم الذكي AI Arabic Tutor والمُعرب الفوري | منصة Arabicksa',
        description: 'مدرس عربي ذكي مستوحى من Perfect Talk: الاستماع والترديد، المحادثة بالفصحى، القراءة الجهرية، تحليل الكلمات إلى مقاطع، الإملاء، والاختبار التشخيصي.',
        canonicalUrl,
        ogTitle: 'المعلم الذكي AI Arabic Tutor — Arabicksa',
        ogDescription: 'أداة ذكية متطورة لإتقان القراءة والإملاء والنطق الفصيح وخطط الدعم الفردية.',
        keywords: 'المعلم الذكي, تعليم العربية بالذكاء الاصطناعي, Arabicksa, ArabiaEasy Prof SAID'
      };

    case 'non_native':
      return {
        title: 'تعليم العربية للناطقين بغيرها (A0 - A1 - A2) | Arabicksa',
        description: 'منهج متدرج لتعليم العربية للناطقين بغيرها وفق مستويات A0 وA1 وA2 مع الدعم الفرنسي والنطق التعليمي الفصيح.',
        canonicalUrl,
        ogTitle: 'العربية للناطقين بغيرها A0–A2 مع الدعم الفرنسي | Arabicksa',
        ogDescription: 'حوارات تفاعلية ونطق فصيح وترجمة فرنسية تعليمية.',
        keywords: 'العربية للناطقين بغيرها, A0, A1, A2, apprendre arabe, Arabicksa'
      };

    case 'teacher_space':
      return {
        title: 'فضاء المعلم - أوراق العمل والاختبارات وخطط الدعم | Arabicksa',
        description: 'مساحة عمل متكاملة للمعلم: مولد أوراق العمل، الاختبارات، خطط الدعم الفردية، السبورة التفاعلية، واستوديو ElevenLabs.',
        canonicalUrl,
        ogTitle: 'فضاء المعلم — ArabiaEasy Prof SAID',
        ogDescription: 'جميع أدوات التدريس والتقويم وخطط الدعم في مكان واحد.',
        keywords: 'فضاء المعلم, أوراق عمل لغتي, اختبارات لغتي, خطط الدعم'
      };

    case 'parent_dashboard':
      return {
        title: 'لوحة تحكم ولي الأمر - متابعة تقدم المتعلم | Arabicksa',
        description: 'تابع مدة التعلم اليومية، الحروف والكلمات المتقنة، صعوبات القراءة، نتائج الإملاء، والتطور الأسبوعي لطفلك.',
        canonicalUrl,
        ogTitle: 'لوحة تحكم ولي الأمر — Arabicksa',
        ogDescription: 'تقارير حقيقية لتقدم الطفل مع موافقة ولي الأمر وحذف البيانات.',
        keywords: 'لوحة تحكم ولي الأمر, متابعة القراءة, نتائج الإملاء'
      };

    case 'admin_dashboard':
      return {
        title: 'لوحة إدارة المنصة | Arabicksa',
        description: 'إدارة المستخدمين والاشتراكات والأسعار واستهلاك Gemini AI وتفعيل الميزات.',
        canonicalUrl,
        ogTitle: 'لوحة إدارة منصة Arabicksa',
        ogDescription: 'الإدارة المركزية ومراقبة تكاليف الذكاء الاصطناعي.',
        keywords: 'إدارة المنصة, Arabicksa'
      };

    case 'whiteboard':
      return {
        title: 'السبورة التفاعلية لتعليم الخط والكتابة والرسم | منصة لغتي',
        description: 'لوحة تفاعلية حرة بأقلام ملونة وممحاة وأدوات تحسين الخط العربي وتوضيح الحروف على السطر.',
        canonicalUrl,
        ogTitle: 'السبورة التفاعلية لمنهاج لغتي',
        ogDescription: 'سبورة ذكية لممارسة كتابة الحروف والكلمات ورسم خطي النسخ والرقعة للمعلمين والطلاب.',
        keywords: 'سبورة تفاعلية, سبورة لغتي, كتابة الحروف, خط النسخ, خط الرقعة'
      };

    case 'worksheets':
      return {
        title: `أوراق عمل ونماذج تحسين الخط - ${gradeData.name} | منصة لغتي`,
        description: `أوراق عمل تفاعلية وجاهزة للطباعة فوراً لمقرر لغتي تشمل قياس المهارات والتدريبات الإملائية.`,
        canonicalUrl,
        ogTitle: `أوراق عمل مقرر لغتي - ${gradeData.name}`,
        ogDescription: `نماذج أوراق عمل منوعة ومطابقة للمهارات الأساسية مع إمكانية التعبئة والطباعة المباشرة.`,
        keywords: `أوراق عمل لغتي, تدريبات لغتي, تحسين الخط, أنشطة لغتي`
      };

    case 'achievements':
      return {
        title: 'لوحة الإنجازات وشهادات التفوق المعتمدة | منصة لغتي التعليمية',
        description: 'تابع رصيد النجوم والتمارين المنجزة واستخرج شهادة تفوق باسم الطالب بصيغة طباعة فورية.',
        canonicalUrl,
        ogTitle: 'لوحة إنجازات الطالب وشهادات التفوق',
        ogDescription: 'سجل تقدم الطالب في مهارات القراءة والاختبارات مع شهادات تقديرية مخصصة للأبطال.',
        keywords: 'شهادات تفوق لغتي, إنجازات الطالب, نجوم التميز'
      };

    case 'units':
    default:
      return {
        title: `منهاج ${gradeData.name} - مقرر لُغَتِي | المنهاج السعودي المعتمد`,
        description: `${gradeData.description.slice(0, 150)}...`,
        canonicalUrl,
        ogTitle: `منهاج ${gradeData.name} - مقرر لغتي الشامل`,
        ogDescription: `${gradeData.subtitle} — وحدات دراسية، نصوص قراءة واستماع، ظواهر إملائية ونحوية.`,
        keywords: `لغتي ${gradeData.name}, دروس لغتي, نصوص الاستماع, المنهاج السعودي 1447`
      };
  }
}

/**
 * Updates DOM head tags for dynamic SEO
 */
export function applySeoMetadataToDom(seo: SeoMetadata): void {
  if (typeof document === 'undefined') return;

  // 1. Page Title
  document.title = seo.title;

  // 2. Meta description
  updateMetaTag('name', 'description', seo.description);
  updateMetaTag('name', 'keywords', seo.keywords);

  // 3. OpenGraph tags
  updateMetaTag('property', 'og:title', seo.ogTitle);
  updateMetaTag('property', 'og:description', seo.ogDescription);
  updateMetaTag('property', 'og:url', seo.canonicalUrl);

  // 4. Twitter tags
  updateMetaTag('name', 'twitter:title', seo.ogTitle);
  updateMetaTag('name', 'twitter:description', seo.ogDescription);

  // 5. Canonical Link
  let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', seo.canonicalUrl);
}

function updateMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}
